import { ChevronRight, Fuel, Receipt, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import type {
  FuelConsumptionSummary,
  PeriodFinanceSummary,
} from '../../domain/financeEngine';
import type { Expense } from '../../domain/types';
import {
  formatCurrencyBrl,
  formatDatePtBr,
  getExpenseCategoryMeta,
} from '../expenses/expenseMeta';
import { Card, CardHeader } from '../ui/Card';

interface MonthlyFinanceSnapshotCardProps {
  monthlySummary: PeriodFinanceSummary;
  overallFuel: FuelConsumptionSummary;
  recentExpenses: Expense[];
}

export function MonthlyFinanceSnapshotCard({
  monthlySummary,
  overallFuel,
  recentExpenses,
}: MonthlyFinanceSnapshotCardProps) {
  const latestKmPerLiter =
    monthlySummary.fuel.latestKmPerLiter ?? overallFuel.latestKmPerLiter;
  const averageKmPerLiter =
    monthlySummary.fuel.averageKmPerLiter ?? overallFuel.averageKmPerLiter;

  return (
    <Card className="space-y-4">
      <CardHeader
        title="Gastos do mês & consumo"
        subtitle={`${monthlySummary.expenseCount} ${monthlySummary.expenseCount === 1 ? 'lançamento' : 'lançamentos'} neste mês`}
        icon={
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <Wallet className="h-4 w-4" />
          </div>
        }
        action={
          <Link
            to="/gastos"
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-brand hover:underline"
          >
            <span>Detalhes</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        }
      />

      {/* Métricas do mês lado a lado */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-line bg-surface-subtle/70 p-3 space-y-1">
          <div className="text-[11px] font-medium text-ink-secondary">
            Total neste mês
          </div>
          <div className="text-lg sm:text-xl font-bold tabular-nums text-ink">
            {formatCurrencyBrl(monthlySummary.totalAmount)}
          </div>
          <div className="text-[11px] text-ink-muted tabular-nums">
            {monthlySummary.costPerKm !== null
              ? `${formatCurrencyBrl(monthlySummary.costPerKm)}/km`
              : 'Todas as categorias'}
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface-subtle/70 p-3 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-medium text-ink-secondary">
            <span>Último consumo</span>
            <Fuel className="h-3.5 w-3.5 text-brand" />
          </div>
          <div className="text-lg sm:text-xl font-bold tabular-nums text-[var(--status-ok-text)]">
            {latestKmPerLiter !== null
              ? `${latestKmPerLiter.toLocaleString('pt-BR', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })} km/L`
              : '— km/L'}
          </div>
          <div className="text-[11px] text-ink-muted tabular-nums">
            {averageKmPerLiter !== null
              ? `Média: ${averageKmPerLiter.toLocaleString('pt-BR', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })} km/L`
              : 'Registre 2 tanques cheios'}
          </div>
        </div>
      </div>

      {/* Últimos lançamentos */}
      {recentExpenses.length > 0 ? (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Gastos recentes
          </div>
          <div className="divide-y divide-line">
            {recentExpenses.slice(0, 3).map((exp) => {
              const meta = getExpenseCategoryMeta(exp.category);
              return (
                <div
                  key={exp.id}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: meta.color }}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-ink truncate">
                        {exp.description || meta.label}
                      </div>
                      <div className="text-[11px] text-ink-muted tabular-nums">
                        {formatDatePtBr(exp.date)} • {meta.shortLabel}
                      </div>
                    </div>
                  </div>
                  <span className="font-bold tabular-nums text-ink shrink-0">
                    {formatCurrencyBrl(exp.amount)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-line p-3.5 text-xs text-ink-secondary flex items-center gap-2">
          <Receipt className="h-4 w-4 text-ink-muted shrink-0" />
          <span>
            Nenhum gasto registrado ainda. Use os atalhos acima para lançar um
            abastecimento ou despesa.
          </span>
        </div>
      )}
    </Card>
  );
}
