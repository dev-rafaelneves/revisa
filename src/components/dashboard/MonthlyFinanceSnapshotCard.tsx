import type { CSSProperties } from 'react';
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
    <Card elevated className="space-y-4">
      <CardHeader
        eyebrow="Custos & Eficiência"
        title="Gastos do mês & consumo"
        subtitle={`${monthlySummary.expenseCount} ${monthlySummary.expenseCount === 1 ? 'lançamento' : 'lançamentos'} neste mês`}
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface-subtle text-brand">
            <Wallet className="h-4 w-4" />
          </div>
        }
        action={
          <Link
            to="/gastos"
            className="group inline-flex items-center gap-1 rounded-lg border border-line bg-surface-subtle px-2.5 py-1.5 font-mono-tech text-[10.5px] font-medium text-ink-secondary hover:text-ink hover:border-line-strong active:scale-95 transition-all duration-150"
          >
            <span>Detalhes</span>
            <ChevronRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        }
      />

      {/* Métricas do mês lado a lado */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5 space-y-1 transition-all duration-200 hover:border-line-strong hover:bg-surface-subtle">
          <div className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            Total neste mês
          </div>
          <div className="font-display text-lg sm:text-xl font-bold tabular-nums text-ink">
            {formatCurrencyBrl(monthlySummary.totalAmount)}
          </div>
          <div className="font-mono-tech text-[10.5px] text-ink-secondary">
            {monthlySummary.costPerKm !== null
              ? `${formatCurrencyBrl(monthlySummary.costPerKm)}/km`
              : 'Todas as categorias'}
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5 space-y-1 transition-all duration-200 hover:border-line-strong hover:bg-surface-subtle">
          <div className="flex items-center justify-between font-mono-tech text-[10px] uppercase tracking-[0.12em] text-ink-muted">
            <span>Último consumo</span>
            <Fuel className="h-3.5 w-3.5 text-brand" />
          </div>
          <div className="font-display text-lg sm:text-xl font-bold tabular-nums text-[var(--status-ok-text)]">
            {latestKmPerLiter !== null
              ? `${latestKmPerLiter.toLocaleString('pt-BR', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })} km/L`
              : '— km/L'}
          </div>
          <div className="font-mono-tech text-[10.5px] text-ink-secondary">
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
          <div className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.14em] text-ink-muted">
            Gastos recentes
          </div>
          <div className="divide-y divide-line rounded-xl border border-line bg-surface-subtle/35 overflow-hidden">
            {recentExpenses.slice(0, 3).map((exp, index) => {
              const meta = getExpenseCategoryMeta(exp.category);
              return (
                <div
                  key={exp.id}
                  style={{ '--item-index': index } as CSSProperties}
                  className="revisa-checklist-pop px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-surface-subtle/75 transition-colors duration-150"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: meta.color }}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-ink truncate">
                        {exp.description || meta.label}
                      </div>
                      <div className="font-mono-tech text-[10.5px] text-ink-muted">
                        {formatDatePtBr(exp.date)} • {meta.shortLabel}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono-tech font-semibold text-ink shrink-0">
                    {formatCurrencyBrl(exp.amount)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-line-strong p-3.5 text-xs text-ink-secondary flex items-center gap-2.5">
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
