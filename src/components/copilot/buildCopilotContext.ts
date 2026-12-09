import { formatCurrencyBrl, formatDatePtBr } from '../expenses/expenseMeta';
import type { EvaluatedMaintenancePlan } from '../../domain/maintenanceEngine';
import type { OdometerProjection } from '../../domain/odometerEngine';
import type { Expense, MaintenanceLog, Vehicle } from '../../domain/types';
import type { CopilotContextSummary } from '../../services/geminiService';

export function buildCopilotContext(params: {
  vehicle: Vehicle;
  odometer: OdometerProjection;
  plan: EvaluatedMaintenancePlan;
  maintenanceLogs: MaintenanceLog[];
  expenses: Expense[];
}): CopilotContextSummary {
  const { vehicle, odometer, plan, maintenanceLogs, expenses } = params;

  const overdueItems = plan.items
    .filter((entry) => entry.status === 'overdue')
    .slice(0, 6)
    .map((entry) => {
      const reasons: string[] = [];
      if (entry.remainingKm !== null && entry.remainingKm <= 0) {
        reasons.push(
          `atrasado há ${Math.abs(entry.remainingKm).toLocaleString('pt-BR')} km`,
        );
      }
      if (entry.remainingDays !== null && entry.remainingDays < 0) {
        reasons.push(`venceu há ${Math.abs(entry.remainingDays)} dias`);
      }
      return reasons.length > 0
        ? `${entry.item.title} (${reasons.join(', ')})`
        : entry.item.title;
    });

  const upcomingItems = plan.items
    .filter((entry) => entry.status === 'upcoming')
    .slice(0, 6)
    .map((entry) => {
      const reasons: string[] = [];
      if (entry.remainingKm !== null && entry.kmStatus === 'upcoming') {
        reasons.push(
          `faltam ${entry.remainingKm.toLocaleString('pt-BR')} km`,
        );
      }
      if (entry.remainingDays !== null && entry.dateStatus === 'upcoming') {
        reasons.push(`faltam ${entry.remainingDays} dias`);
      }
      return reasons.length > 0
        ? `${entry.item.title} (${reasons.join(', ')})`
        : entry.item.title;
    });

  const recentServiceEntries = maintenanceLogs.slice(0, 4).map((log) => {
    const costPart =
      log.cost !== undefined && log.cost > 0
        ? `, ${formatCurrencyBrl(log.cost)}`
        : '';
    return `${formatDatePtBr(log.date)}: ${log.itemTitle} (${log.odometerKm.toLocaleString('pt-BR')} km${costPart})`;
  });

  const recentExpenseEntries = expenses.slice(0, 4).map((exp) => {
    const kmPart = exp.fuelDetails?.computedKmPerLiter
      ? ` — ${exp.fuelDetails.computedKmPerLiter.toFixed(2)} km/L`
      : '';
    return `${formatDatePtBr(exp.date)}: ${exp.description || exp.category} (${formatCurrencyBrl(exp.amount)}${kmPart})`;
  });

  const vehicleLabel = [
    vehicle.brand,
    vehicle.model,
    vehicle.transmission ? `(${vehicle.transmission})` : null,
  ]
    .filter(Boolean)
    .join(' ');

  return {
    vehicleLabel,
    year: vehicle.year,
    fuelType: vehicle.fuelType,
    realOdometerKm: odometer.realKm,
    projectedOdometerKm: odometer.projectedKm,
    overdueItems,
    upcomingItems,
    recentServices: [...recentServiceEntries, ...recentExpenseEntries],
  };
}

export function buildSuggestedPrompts(
  vehicle: Vehicle,
  plan: EvaluatedMaintenancePlan,
): string[] {
  const firstOverdue = plan.items.find((e) => e.status === 'overdue');
  const firstUpcoming = plan.items.find((e) => e.status === 'upcoming');

  const suggestions: string[] = [];

  if (firstOverdue) {
    suggestions.push(
      `Quais os riscos de atrasar "${firstOverdue.item.title}" no meu ${vehicle.model}?`,
    );
  } else if (firstUpcoming) {
    suggestions.push(
      `O que devo conferir ao fazer "${firstUpcoming.item.title}"?`,
    );
  }

  suggestions.push(
    'Acendeu uma luz amarela no painel — posso continuar dirigindo?',
    'O que avaliar neste orçamento da oficina antes de aprovar?',
    `Qual a calibragem de pneus e o óleo indicado para o ${vehicle.brand} ${vehicle.model} ${vehicle.year}?`,
  );

  return suggestions.slice(0, 4);
}
