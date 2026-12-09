import type { MaintenanceItem, MaintenancePriority } from './types';
import { addMonthsSafe, diffCalendarDays, formatIsoDate } from './dateUtils';

export type MaintenanceStatus = 'overdue' | 'upcoming' | 'ok';
export type TriggerReason = 'km' | 'date' | 'both' | 'none';

export const DEFAULT_ALERT_LEAD_KM = 1000;
export const DEFAULT_ALERT_LEAD_DAYS = 30;

export interface MaintenanceEvaluationContext {
  projectedKm: number;
  referenceDate?: Date | string;
  alertLeadKm?: number;
  alertLeadDays?: number;
}

export interface EvaluatedMaintenanceItem {
  item: MaintenanceItem;
  status: MaintenanceStatus;
  triggerReason: TriggerReason;
  kmStatus: MaintenanceStatus | null;
  dateStatus: MaintenanceStatus | null;
  remainingKm: number | null;
  remainingDays: number | null;
  kmProgressPercent: number | null;
  dateProgressPercent: number | null;
  urgencyScore: number;
}

export interface MaintenancePlanSummary {
  total: number;
  overdue: number;
  upcoming: number;
  ok: number;
  documentsOverdue: number;
  documentsUpcoming: number;
  healthStatus: MaintenanceStatus;
}

export interface EvaluatedMaintenancePlan {
  items: EvaluatedMaintenanceItem[];
  summary: MaintenancePlanSummary;
}

export interface CompletionInput {
  doneKm: number;
  doneDate: Date | string;
  overrideNextDueKm?: number;
  overrideNextDueDate?: string;
}

const STATUS_RANK: Record<MaintenanceStatus, number> = {
  ok: 1,
  upcoming: 2,
  overdue: 3,
};

const PRIORITY_BONUS: Record<MaintenancePriority, number> = {
  critical: 0.25,
  recommended: 0.1,
  optional: 0,
};

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function evaluateKmAxis(
  remainingKm: number,
  leadKm: number,
): MaintenanceStatus {
  if (remainingKm <= 0) return 'overdue';
  if (remainingKm <= leadKm) return 'upcoming';
  return 'ok';
}

function evaluateDateAxis(
  remainingDays: number,
  leadDays: number,
): MaintenanceStatus {
  if (remainingDays < 0) return 'overdue';
  if (remainingDays <= leadDays) return 'upcoming';
  return 'ok';
}

function computeKmProgress(
  item: MaintenanceItem,
  projectedKm: number,
): number | null {
  if (item.nextDueKm === undefined) return null;
  const startKm =
    item.lastDoneKm !== undefined
      ? item.lastDoneKm
      : item.intervalKm && item.intervalKm > 0
        ? Math.max(0, item.nextDueKm - item.intervalKm)
        : 0;
  const span = item.nextDueKm - startKm;
  if (span <= 0) {
    return projectedKm >= item.nextDueKm ? 100 : 0;
  }
  return clampPercent(((projectedKm - startKm) / span) * 100);
}

function computeDateProgress(
  item: MaintenanceItem,
  todayIso: string,
): number | null {
  if (!item.nextDueDate) return null;
  let dueIso: string;
  try {
    dueIso = formatIsoDate(item.nextDueDate);
  } catch {
    return null;
  }

  let startIso: string | null = null;
  if (item.lastDoneDate) {
    try {
      startIso = formatIsoDate(item.lastDoneDate);
    } catch {
      startIso = null;
    }
  } else if (item.intervalMonths && item.intervalMonths > 0) {
    startIso = addMonthsSafe(dueIso, -item.intervalMonths);
  }

  if (!startIso) {
    return diffCalendarDays(todayIso, dueIso) <= 0 ? 100 : 0;
  }

  const totalDays = diffCalendarDays(startIso, dueIso);
  if (totalDays <= 0) {
    return diffCalendarDays(todayIso, dueIso) <= 0 ? 100 : 0;
  }
  const elapsedDays = diffCalendarDays(startIso, todayIso);
  return clampPercent((elapsedDays / totalDays) * 100);
}

function computeAxisUrgency(
  remaining: number | null,
  lead: number,
): number | null {
  if (remaining === null) return null;
  const safeLead = Math.max(1, lead);
  // Quanto menor (ou mais negativo) o restante, maior a urgência
  return 1 - remaining / safeLead;
}

/**
 * Classifica um item de manutenção ou documento pela regra
 * "km ou data, o que vier primeiro" em Atrasado / Próximo / Em dia.
 */
export function evaluateMaintenanceItem(
  item: MaintenanceItem,
  context: MaintenanceEvaluationContext,
): EvaluatedMaintenanceItem {
  const todayIso = formatIsoDate(context.referenceDate ?? new Date());
  const leadKm = Math.max(0, context.alertLeadKm ?? DEFAULT_ALERT_LEAD_KM);
  const leadDays = Math.max(
    0,
    context.alertLeadDays ?? DEFAULT_ALERT_LEAD_DAYS,
  );
  const projectedKm = Math.max(0, Math.round(context.projectedKm));

  const remainingKm =
    typeof item.nextDueKm === 'number' && Number.isFinite(item.nextDueKm)
      ? Math.round(item.nextDueKm) - projectedKm
      : null;

  let remainingDays: number | null = null;
  if (item.nextDueDate) {
    try {
      remainingDays = diffCalendarDays(todayIso, item.nextDueDate);
    } catch {
      remainingDays = null;
    }
  }

  const kmStatus =
    remainingKm !== null ? evaluateKmAxis(remainingKm, leadKm) : null;
  const dateStatus =
    remainingDays !== null ? evaluateDateAxis(remainingDays, leadDays) : null;

  let status: MaintenanceStatus = 'ok';
  let triggerReason: TriggerReason = 'none';

  if (kmStatus && dateStatus) {
    const kmRank = STATUS_RANK[kmStatus];
    const dateRank = STATUS_RANK[dateStatus];
    if (kmRank > dateRank) {
      status = kmStatus;
      triggerReason = 'km';
    } else if (dateRank > kmRank) {
      status = dateStatus;
      triggerReason = 'date';
    } else {
      status = kmStatus;
      triggerReason = 'both';
    }
  } else if (kmStatus) {
    status = kmStatus;
    triggerReason = 'km';
  } else if (dateStatus) {
    status = dateStatus;
    triggerReason = 'date';
  }

  const kmUrgency = computeAxisUrgency(remainingKm, leadKm);
  const dateUrgency = computeAxisUrgency(remainingDays, leadDays);
  const maxAxisUrgency =
    kmUrgency !== null && dateUrgency !== null
      ? Math.max(kmUrgency, dateUrgency)
      : (kmUrgency ?? dateUrgency ?? -1000);

  const urgencyScore =
    STATUS_RANK[status] * 1000 +
    maxAxisUrgency * 10 +
    PRIORITY_BONUS[item.priority];

  return {
    item,
    status,
    triggerReason,
    kmStatus,
    dateStatus,
    remainingKm,
    remainingDays,
    kmProgressPercent: computeKmProgress(item, projectedKm),
    dateProgressPercent: computeDateProgress(item, todayIso),
    urgencyScore,
  };
}

/**
 * Avalia todo o plano ativo, ordena do mais urgente para o menos urgente e
 * retorna o resumo consolidado do semáforo.
 */
export function evaluateMaintenancePlan(
  items: ReadonlyArray<MaintenanceItem>,
  context: MaintenanceEvaluationContext,
): EvaluatedMaintenancePlan {
  const evaluated = items
    .filter((item) => item.isActive)
    .map((item) => evaluateMaintenanceItem(item, context))
    .sort((a, b) => {
      if (b.urgencyScore !== a.urgencyScore) {
        return b.urgencyScore - a.urgencyScore;
      }
      return a.item.title.localeCompare(b.item.title, 'pt-BR');
    });

  let overdue = 0;
  let upcoming = 0;
  let ok = 0;
  let documentsOverdue = 0;
  let documentsUpcoming = 0;

  for (const entry of evaluated) {
    if (entry.status === 'overdue') {
      overdue += 1;
      if (entry.item.kind === 'document') documentsOverdue += 1;
    } else if (entry.status === 'upcoming') {
      upcoming += 1;
      if (entry.item.kind === 'document') documentsUpcoming += 1;
    } else {
      ok += 1;
    }
  }

  const healthStatus: MaintenanceStatus =
    overdue > 0 ? 'overdue' : upcoming > 0 ? 'upcoming' : 'ok';

  return {
    items: evaluated,
    summary: {
      total: evaluated.length,
      overdue,
      upcoming,
      ok,
      documentsOverdue,
      documentsUpcoming,
      healthStatus,
    },
  };
}

/**
 * Recalcula automaticamente a próxima quilometragem e/ou próxima data de um
 * item após o usuário registrar a conclusão da revisão ou renovação de documento.
 */
export function recalculateItemAfterCompletion(
  item: MaintenanceItem,
  completion: CompletionInput,
): Pick<
  MaintenanceItem,
  'lastDoneKm' | 'lastDoneDate' | 'nextDueKm' | 'nextDueDate'
> {
  const doneKm = Math.max(0, Math.round(completion.doneKm));
  const doneDate = formatIsoDate(completion.doneDate);

  let nextDueKm = item.nextDueKm;
  if (completion.overrideNextDueKm !== undefined) {
    nextDueKm = Math.max(0, Math.round(completion.overrideNextDueKm));
  } else if (item.intervalKm !== undefined && item.intervalKm > 0) {
    nextDueKm = doneKm + Math.round(item.intervalKm);
  }

  let nextDueDate = item.nextDueDate;
  if (completion.overrideNextDueDate !== undefined) {
    nextDueDate = formatIsoDate(completion.overrideNextDueDate);
  } else if (item.intervalMonths !== undefined && item.intervalMonths > 0) {
    nextDueDate = addMonthsSafe(doneDate, Math.round(item.intervalMonths));
  }

  return {
    lastDoneKm: item.kind === 'document' && !item.intervalKm ? undefined : doneKm,
    lastDoneDate: doneDate,
    nextDueKm,
    nextDueDate,
  };
}
