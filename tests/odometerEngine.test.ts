import { describe, expect, it } from 'vitest';
import {
  addMonthsSafe,
  diffCalendarDays,
  formatIsoDate,
  formatYearMonthLabel,
} from '../src/domain/dateUtils';
import {
  DEFAULT_MONTHLY_KM,
  calculateWeightedMonthlyKm,
  estimateDateForTargetKm,
  normalizeOdometerPoints,
  projectCurrentOdometer,
} from '../src/domain/odometerEngine';

describe('dateUtils — cálculos de calendário seguros contra fuso horário', () => {
  it('soma meses respeitando fim do mês e anos bissextos', () => {
    expect(addMonthsSafe('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsSafe('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonthsSafe('2026-08-31', 1)).toBe('2026-09-30');
    expect(addMonthsSafe('2026-12-15', 12)).toBe('2027-12-15');
  });

  it('calcula diferença de dias e formata rótulos mensais em pt-BR', () => {
    expect(diffCalendarDays('2026-12-01', '2026-12-08')).toBe(7);
    expect(diffCalendarDays('2026-12-10', '2026-12-08')).toBe(-2);
    expect(formatIsoDate('2026-12-08T23:55:00Z')).toBe('2026-12-08');
    expect(formatYearMonthLabel('2026-12')).toBe('dez/26');
  });

  it('rejeita datas inexistentes de calendário', () => {
    expect(() => formatIsoDate('2026-02-30')).toThrow();
  });
});

describe('odometerEngine — média ponderada km/mês e projeção atual', () => {
  it('usa fallback quando há menos de 2 leituras ou intervalo inferior a 7 dias', () => {
    const empty = calculateWeightedMonthlyKm([], 1200, '2026-12-08');
    expect(empty.source).toBe('fallback');
    expect(empty.monthlyKm).toBe(1200);

    const shortSpan = calculateWeightedMonthlyKm(
      [
        { date: '2026-12-02', odometerKm: 50000 },
        { date: '2026-12-07', odometerKm: 50300 },
      ],
      1350,
      '2026-12-08',
    );
    expect(shortSpan.source).toBe('fallback');
    expect(shortSpan.monthlyKm).toBe(1350);

    const invalidFallback = calculateWeightedMonthlyKm([], -50, '2026-12-08');
    expect(invalidFallback.monthlyKm).toBe(DEFAULT_MONTHLY_KM);
  });

  it('calcula ritmo constante com precisão e prioriza segmentos mais recentes na média ponderada', () => {
    // 50 km/dia constantes => ~1522 km/mês
    const steady = calculateWeightedMonthlyKm(
      [
        { date: '2026-10-01', odometerKm: 40000 },
        { date: '2026-11-01', odometerKm: 41550 }, // 31 dias * 50
        { date: '2026-12-01', odometerKm: 43050 }, // 30 dias * 50
      ],
      1000,
      '2026-12-08',
    );
    expect(steady.source).toBe('calculated');
    expect(steady.sampleSegments).toBe(2);
    expect(steady.kmPerDay).toBeCloseTo(50, 2);
    expect(steady.monthlyKm).toBe(1522);

    // Uso leve há 4 meses (20 km/dia) e intenso no último mês (80 km/dia)
    // Média simples seria ~50 km/dia; média ponderada por recência deve puxar para cima (> 55 km/dia)
    const accelerating = calculateWeightedMonthlyKm(
      [
        { date: '2026-07-08', odometerKm: 30000 },
        { date: '2026-08-08', odometerKm: 30620 }, // 31d * 20
        { date: '2026-11-08', odometerKm: 32460 }, // 92d * 20
        { date: '2026-12-08', odometerKm: 34860 }, // 30d * 80
      ],
      1000,
      '2026-12-08',
    );
    expect(accelerating.source).toBe('calculated');
    expect(accelerating.kmPerDay).toBeGreaterThan(36);
  });

  it('mantém maior leitura no mesmo dia e ignora retrocessos ou picos anômalos', () => {
    const normalized = normalizeOdometerPoints([
      { date: '2026-11-01', odometerKm: 41000 },
      { date: '2026-11-01', odometerKm: 41120 },
      { date: '2026-11-02', odometerKm: -100 },
    ]);
    expect(normalized).toEqual([{ date: '2026-11-01', odometerKm: 41120 }]);

    const noisy = calculateWeightedMonthlyKm(
      [
        { date: '2026-10-01', odometerKm: 40000 },
        { date: '2026-10-05', odometerKm: 39500 }, // retrocesso ignorado
        { date: '2026-10-06', odometerKm: 90000 }, // pico absurdo (erro de digitação) ignorado
        { date: '2026-11-01', odometerKm: 40930 }, // 31 dias depois de 01/10 => 30 km/dia
      ],
      1000,
      '2026-11-05',
    );
    expect(noisy.source).toBe('calculated');
    expect(noisy.kmPerDay).toBeCloseTo(30, 1);
  });

  it('projeta odômetro atual e sinaliza isProjected somente a partir de 3 dias sem atualizar', () => {
    const vehicle = {
      currentOdometerKm: 50000,
      lastOdometerDate: '2026-12-06',
      estimatedMonthlyKm: 1500,
    };

    // 2 dias depois => não ativa selo de projeção
    const recent = projectCurrentOdometer(vehicle, [], '2026-12-08');
    expect(recent.daysSinceLastReading).toBe(2);
    expect(recent.isProjected).toBe(false);
    expect(recent.projectedKm).toBeGreaterThanOrEqual(50000);

    // 15 dias depois => projeta corretamente e ativa isProjected
    const stale = projectCurrentOdometer(
      {
        currentOdometerKm: 50000,
        lastOdometerDate: '2026-11-23',
        estimatedMonthlyKm: 1500,
      },
      [
        { date: '2026-10-23', odometerKm: 48450 },
        { date: '2026-11-23', odometerKm: 50000 }, // 50 km/dia exatos
      ],
      '2026-12-08',
    );
    expect(stale.daysSinceLastReading).toBe(15);
    expect(stale.isProjected).toBe(true);
    expect(stale.rateSource).toBe('calculated');
    expect(stale.projectedKm).toBe(50750);
  });

  it('estima data futura para atingir uma quilometragem alvo', () => {
    expect(estimateDateForTargetKm(49500, 50000, 50, '2026-12-08')).toBe(
      '2026-12-18',
    );
    expect(estimateDateForTargetKm(50000, 50000, 50, '2026-12-08')).toBeNull();
    expect(estimateDateForTargetKm(49500, 50000, 0, '2026-12-08')).toBeNull();
  });
});
