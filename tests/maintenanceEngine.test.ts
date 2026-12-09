import { describe, expect, it } from 'vitest';
import type { MaintenanceItem } from '../src/domain/types';
import {
  evaluateMaintenanceItem,
  evaluateMaintenancePlan,
  recalculateItemAfterCompletion,
} from '../src/domain/maintenanceEngine';

function makeItem(overrides: Partial<MaintenanceItem> = {}): MaintenanceItem {
  return {
    id: 'item-1',
    vehicleId: 'veh-1',
    title: 'Troca de óleo',
    category: 'motor',
    kind: 'preventive',
    intervalKm: 10000,
    intervalMonths: 12,
    lastDoneKm: 40000,
    lastDoneDate: '2026-01-01',
    nextDueKm: 50000,
    nextDueDate: '2027-01-01',
    priority: 'critical',
    source: 'ai_fipe',
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('maintenanceEngine — regra "km ou data, o que vier primeiro"', () => {
  it('classifica Atrasado por km mesmo quando a data ainda está em dia', () => {
    const res = evaluateMaintenanceItem(makeItem(), {
      projectedKm: 50200,
      referenceDate: '2026-06-01',
    });

    expect(res.status).toBe('overdue');
    expect(res.triggerReason).toBe('km');
    expect(res.kmStatus).toBe('overdue');
    expect(res.dateStatus).toBe('ok');
    expect(res.remainingKm).toBe(-200);
    expect(res.kmProgressPercent).toBe(100);
  });

  it('classifica Atrasado por data mesmo quando a quilometragem ainda está folgada', () => {
    const res = evaluateMaintenanceItem(makeItem({ nextDueDate: '2026-12-07' }), {
      projectedKm: 42000,
      referenceDate: '2026-12-08',
    });

    expect(res.status).toBe('overdue');
    expect(res.triggerReason).toBe('date');
    expect(res.remainingDays).toBe(-1);
    expect(res.kmStatus).toBe('ok');
    expect(res.dateStatus).toBe('overdue');
  });

  it('respeita limites exatos de antecedência (km e dias) e vencimento hoje', () => {
    const item = makeItem({ nextDueKm: 50000, nextDueDate: '2027-06-01' });

    // Exatamente 1000 km faltando => Próximo
    expect(
      evaluateMaintenanceItem(item, {
        projectedKm: 49000,
        referenceDate: '2026-12-08',
      }).status,
    ).toBe('upcoming');

    // 1001 km faltando => Em dia
    expect(
      evaluateMaintenanceItem(item, {
        projectedKm: 48999,
        referenceDate: '2026-12-08',
      }).status,
    ).toBe('ok');

    // Exatamente 0 km faltando => Atrasado (atingiu a quilometragem da revisão)
    expect(
      evaluateMaintenanceItem(item, {
        projectedKm: 50000,
        referenceDate: '2026-12-08',
      }).status,
    ).toBe('overdue');

    // Vencendo exatamente hoje (remainingDays === 0) => Próximo (urgente hoje)
    const dueToday = evaluateMaintenanceItem(
      makeItem({ nextDueKm: undefined, nextDueDate: '2026-12-08' }),
      { projectedKm: 45000, referenceDate: '2026-12-08' },
    );
    expect(dueToday.status).toBe('upcoming');
    expect(dueToday.remainingDays).toBe(0);

    // 30 dias exatos => Próximo; 31 dias => Em dia
    expect(
      evaluateMaintenanceItem(
        makeItem({ nextDueKm: undefined, nextDueDate: '2027-01-07' }),
        { projectedKm: 45000, referenceDate: '2026-12-08', alertLeadDays: 30 },
      ).status,
    ).toBe('upcoming');

    expect(
      evaluateMaintenanceItem(
        makeItem({ nextDueKm: undefined, nextDueDate: '2027-01-08' }),
        { projectedKm: 45000, referenceDate: '2026-12-08', alertLeadDays: 30 },
      ).status,
    ).toBe('ok');
  });

  it('combina gatilho "both" quando ambos os eixos atingem a mesma severidade', () => {
    const res = evaluateMaintenanceItem(
      makeItem({ nextDueKm: 50500, nextDueDate: '2026-12-20' }),
      { projectedKm: 50000, referenceDate: '2026-12-08' },
    );
    expect(res.status).toBe('upcoming');
    expect(res.triggerReason).toBe('both');
  });

  it('ordena plano completo por severidade/urgência e ignora itens inativos', () => {
    const items: MaintenanceItem[] = [
      makeItem({
        id: 'ok-far',
        title: 'Velas',
        nextDueKm: 70000,
        nextDueDate: '2028-01-01',
      }),
      makeItem({
        id: 'upcoming-doc',
        title: 'IPVA',
        kind: 'document',
        category: 'documento',
        nextDueKm: undefined,
        nextDueDate: '2026-12-20',
      }),
      makeItem({
        id: 'overdue-severe',
        title: 'Pastilhas de freio',
        nextDueKm: 48000,
        nextDueDate: '2027-05-01',
      }),
      makeItem({
        id: 'overdue-doc',
        title: 'Licenciamento',
        kind: 'document',
        category: 'documento',
        nextDueKm: undefined,
        nextDueDate: '2026-11-30',
      }),
      makeItem({
        id: 'inactive-item',
        title: 'Item arquivado',
        isActive: false,
        nextDueKm: 1000,
      }),
    ];

    const plan = evaluateMaintenancePlan(items, {
      projectedKm: 50000,
      referenceDate: '2026-12-08',
    });

    expect(plan.summary).toEqual({
      total: 4,
      overdue: 2,
      upcoming: 1,
      ok: 1,
      documentsOverdue: 1,
      documentsUpcoming: 1,
      healthStatus: 'overdue',
    });
    expect(plan.items[0].status).toBe('overdue');
    expect(plan.items[1].status).toBe('overdue');
    expect(plan.items[2].item.id).toBe('upcoming-doc');
    expect(plan.items[3].item.id).toBe('ok-far');
  });

  it('recalcula próxima km e próxima data ao concluir revisão ou documento', () => {
    const oil = makeItem({ intervalKm: 10000, intervalMonths: 12 });
    const nextOil = recalculateItemAfterCompletion(oil, {
      doneKm: 50420,
      doneDate: '2026-12-08',
    });
    expect(nextOil).toEqual({
      lastDoneKm: 50420,
      lastDoneDate: '2026-12-08',
      nextDueKm: 60420,
      nextDueDate: '2027-12-08',
    });

    // Documento anual sem km (Seguro/IPVA) com fim de mês bissexto
    const docItem = makeItem({
      kind: 'document',
      category: 'documento',
      intervalKm: undefined,
      intervalMonths: 12,
      nextDueKm: undefined,
      nextDueDate: '2024-02-29',
    });
    const nextDoc = recalculateItemAfterCompletion(docItem, {
      doneKm: 50420,
      doneDate: '2024-02-29',
    });
    expect(nextDoc).toEqual({
      lastDoneKm: undefined,
      lastDoneDate: '2024-02-29',
      nextDueKm: undefined,
      nextDueDate: '2025-02-28',
    });

    // Respeita override explícito de próxima data
    const customDoc = recalculateItemAfterCompletion(docItem, {
      doneKm: 50420,
      doneDate: '2026-12-08',
      overrideNextDueDate: '2027-03-15',
    });
    expect(customDoc.nextDueDate).toBe('2027-03-15');
  });
});
