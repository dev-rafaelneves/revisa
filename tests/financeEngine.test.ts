import { describe, expect, it } from 'vitest';
import type { Expense } from '../src/domain/types';
import {
  calculateFuelConsumptionSeries,
  computeNewFuelEntryKmPerLiter,
  summarizeAllPeriods,
  summarizeExpensesByPeriod,
} from '../src/domain/financeEngine';

function makeExpense(overrides: Partial<Expense> = {}): Expense {
  return {
    id: `exp-${Math.random().toString(36).slice(2, 8)}`,
    vehicleId: 'veh-1',
    date: '2026-12-05',
    category: 'combustivel',
    amount: 240,
    attachments: [],
    createdAt: '2026-12-05T12:00:00Z',
    updatedAt: '2026-12-05T12:00:00Z',
    ...overrides,
  };
}

describe('financeEngine — cálculo real de km/L (incluindo abastecimentos parciais)', () => {
  it('acumula abastecimentos parciais intermediários até o próximo tanque cheio', () => {
    const expenses: Expense[] = [
      // Parcial antes do primeiro tanque cheio: não pode contaminar o ciclo
      makeExpense({
        id: 'pre-partial',
        date: '2026-10-01',
        odometerKm: 9800,
        fuelDetails: {
          liters: 15,
          pricePerLiter: 6,
          fuelType: 'gasolina',
          fullTank: false,
        },
      }),
      // Baseline (primeiro tanque cheio)
      makeExpense({
        id: 'full-1',
        date: '2026-10-10',
        odometerKm: 10000,
        fuelDetails: {
          liters: 40,
          pricePerLiter: 6,
          fuelType: 'gasolina',
          fullTank: true,
        },
      }),
      // Abastecimento parcial intermediário #1 (+18L)
      makeExpense({
        id: 'partial-1',
        date: '2026-10-20',
        odometerKm: 10220,
        fuelDetails: {
          liters: 18,
          pricePerLiter: 6,
          fuelType: 'gasolina',
          fullTank: false,
        },
      }),
      // Tanque cheio #2 (+22L => total 40L para 500 km => 12.50 km/L)
      makeExpense({
        id: 'full-2',
        date: '2026-11-01',
        odometerKm: 10500,
        fuelDetails: {
          liters: 22,
          pricePerLiter: 6,
          fuelType: 'gasolina',
          fullTank: true,
        },
      }),
      // Tanque cheio #3 (+30L para 300 km => 10.00 km/L)
      makeExpense({
        id: 'full-3',
        date: '2026-11-15',
        odometerKm: 10800,
        fuelDetails: {
          liters: 30,
          pricePerLiter: 6,
          fuelType: 'gasolina',
          fullTank: true,
        },
      }),
    ];

    const series = calculateFuelConsumptionSeries(expenses);
    const byId = new Map(series.entries.map((e) => [e.expenseId, e]));

    expect(byId.get('pre-partial')?.kmPerLiter).toBeNull();
    expect(byId.get('full-1')?.isBaseline).toBe(true);
    expect(byId.get('full-1')?.kmPerLiter).toBeNull();
    expect(byId.get('partial-1')?.isPartial).toBe(true);
    expect(byId.get('partial-1')?.kmPerLiter).toBeNull();

    expect(byId.get('full-2')?.distanceKm).toBe(500);
    expect(byId.get('full-2')?.totalLitersForSegment).toBe(40);
    expect(byId.get('full-2')?.kmPerLiter).toBe(12.5);

    expect(byId.get('full-3')?.kmPerLiter).toBe(10);

    // Média ponderada real: (500 + 300) / (40 + 30) = 800 / 70 = 11.43 km/L
    expect(series.averageKmPerLiter).toBe(11.43);
    expect(series.latestKmPerLiter).toBe(10);
    expect(series.bestKmPerLiter).toBe(12.5);
    expect(series.totalDistanceKm).toBe(800);
  });

  it('lida com odômetro fora de ordem sem gerar valores negativos ou NaN', () => {
    const expenses: Expense[] = [
      makeExpense({
        id: 'f1',
        date: '2026-11-01',
        odometerKm: 20000,
        fuelDetails: {
          liters: 40,
          pricePerLiter: 6,
          fuelType: 'flex',
          fullTank: true,
        },
      }),
      makeExpense({
        id: 'f2-invalid',
        date: '2026-11-10',
        odometerKm: 19900,
        fuelDetails: {
          liters: 30,
          pricePerLiter: 6,
          fuelType: 'flex',
          fullTank: true,
        },
      }),
    ];

    const series = calculateFuelConsumptionSeries(expenses);
    expect(series.averageKmPerLiter).toBeNull();
    expect(series.entries[1].kmPerLiter).toBeNull();
  });

  it('calcula preview de km/L para um novo abastecimento antes de salvar', () => {
    const existing: Expense[] = [
      makeExpense({
        id: 'f1',
        date: '2026-11-20',
        odometerKm: 30000,
        fuelDetails: {
          liters: 40,
          pricePerLiter: 6,
          fuelType: 'gasolina',
          fullTank: true,
        },
      }),
      makeExpense({
        id: 'p1',
        date: '2026-11-28',
        odometerKm: 30200,
        fuelDetails: {
          liters: 10,
          pricePerLiter: 6,
          fuelType: 'gasolina',
          fullTank: false,
        },
      }),
    ];

    const preview = computeNewFuelEntryKmPerLiter(existing, {
      date: '2026-12-08',
      odometerKm: 30480,
      liters: 30,
      fullTank: true,
    });
    // 480 km / (10 + 30) L = 12 km/L
    expect(preview).toBe(12);

    // Parcial retorna null
    expect(
      computeNewFuelEntryKmPerLiter(existing, {
        date: '2026-12-08',
        odometerKm: 30480,
        liters: 20,
        fullTank: false,
      }),
    ).toBeNull();
  });
});

describe('financeEngine — médias mensal/trimestral/semestral/anual e R$/km', () => {
  const sampleExpenses: Expense[] = [
    // Fora do ano (2025)
    makeExpense({
      id: 'old-2025',
      date: '2025-11-15',
      category: 'seguro',
      amount: 2000,
    }),
    // Janeiro 2026 (entra só no anual)
    makeExpense({
      id: 'ipva-jan',
      date: '2026-01-20',
      category: 'ipva',
      amount: 1800,
    }),
    // Agosto 2026 (entra no semestral e anual)
    makeExpense({
      id: 'rev-ago',
      date: '2026-08-10',
      category: 'manutencao',
      amount: 600,
      odometerKm: 44000,
    }),
    // Outubro 2026 (entra no trimestral, semestral e anual; baseline tanque cheio)
    makeExpense({
      id: 'fuel-out',
      date: '2026-10-15',
      category: 'combustivel',
      amount: 300,
      odometerKm: 46000,
      fuelDetails: {
        liters: 50,
        pricePerLiter: 6,
        fuelType: 'gasolina',
        fullTank: true,
      },
    }),
    // Dezembro 2026 (entra em todos os 4 períodos; fecha tanque cheio)
    makeExpense({
      id: 'fuel-dez',
      date: '2026-12-05',
      category: 'combustivel',
      amount: 300,
      odometerKm: 46600,
      fuelDetails: {
        liters: 50,
        pricePerLiter: 6,
        fuelType: 'gasolina',
        fullTank: true,
      },
    }),
  ];

  it('gera janelas exatas para todos os 4 períodos com soma dos buckets igual ao total', () => {
    const all = summarizeAllPeriods(sampleExpenses, [], '2026-12-08');

    expect(all.mensal.months).toBe(1);
    expect(all.mensal.startDate).toBe('2026-12-01');
    expect(all.mensal.totalAmount).toBe(300);
    expect(all.mensal.monthlyAverage).toBe(300);
    expect(all.mensal.monthlySeries).toHaveLength(1);
    // Mesmo no mensal, o baseline de outubro permite calcular 600 km / 50 L = 12 km/L!
    expect(all.mensal.fuel.averageKmPerLiter).toBe(12);

    expect(all.trimestral.months).toBe(3);
    expect(all.trimestral.startDate).toBe('2026-10-01');
    expect(all.trimestral.totalAmount).toBe(600);
    expect(all.trimestral.monthlyAverage).toBe(200);
    expect(all.trimestral.distanceKmInPeriod).toBe(600);
    expect(all.trimestral.costPerKm).toBe(1); // R$ 600 / 600 km = R$ 1,00/km

    expect(all.semestral.months).toBe(6);
    expect(all.semestral.startDate).toBe('2026-07-01');
    expect(all.semestral.totalAmount).toBe(1200);
    expect(all.semestral.monthlyAverage).toBe(200);

    expect(all.anual.months).toBe(12);
    expect(all.anual.startDate).toBe('2026-01-01');
    expect(all.anual.totalAmount).toBe(3000);
    expect(all.anual.monthlyAverage).toBe(250);
    expect(all.anual.byCategory[0]).toMatchObject({
      category: 'ipva',
      total: 1800,
      percentage: 60,
    });

    for (const summary of Object.values(all)) {
      const sumBuckets = summary.monthlySeries.reduce((s, b) => s + b.total, 0);
      expect(Math.round(sumBuckets * 100) / 100).toBe(summary.totalAmount);
    }
  });

  it('retorna costPerKm nulo quando não há pelo menos 2 leituras de odômetro no período', () => {
    const summary = summarizeExpensesByPeriod(
      [makeExpense({ date: '2026-12-03', amount: 150, odometerKm: 50000 })],
      [],
      'mensal',
      '2026-12-08',
    );
    expect(summary.distanceKmInPeriod).toBeNull();
    expect(summary.costPerKm).toBeNull();
  });
});
