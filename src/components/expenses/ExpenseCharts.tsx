import { BarChart3, PieChart as PieChartIcon } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CategoryBreakdownItem,
  MonthlyExpenseBucket,
} from '../../domain/financeEngine';
import { Card, CardHeader } from '../ui/Card';
import { formatCurrencyBrl, getExpenseCategoryMeta } from './expenseMeta';

interface ExpenseChartsProps {
  monthlySeries: MonthlyExpenseBucket[];
  byCategory: CategoryBreakdownItem[];
}

function formatAxisCurrency(value: number): string {
  if (value >= 1000) {
    return `R$ ${(value / 1000).toFixed(1)}k`;
  }
  return `R$ ${value}`;
}

export function ExpenseCharts({
  monthlySeries,
  byCategory,
}: ExpenseChartsProps) {
  const hasAnyMonthlyData = monthlySeries.some((m) => m.total > 0);
  const hasCategoryData = byCategory.length > 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 revisa-enter-delay-1">
      {/* Evolução Mensal (Barras empilhadas) */}
      <Card elevated className="lg:col-span-3 flex flex-col">
        <CardHeader
          eyebrow="Fluxo Mensal"
          title="Evolução mensal"
          subtitle="Combustível, manutenção e demais despesas no período"
          icon={
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface-subtle text-brand">
              <BarChart3 className="h-4 w-4" />
            </div>
          }
        />

        {/* Legenda técnica compacta */}
        <div className="mt-3 flex flex-wrap items-center gap-4 font-mono-tech text-[10px] uppercase tracking-[0.12em] text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-emerald-500" />
            Combustível
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-blue-500" />
            Manutenção
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-xs bg-amber-500" />
            Outros/Fixos
          </span>
        </div>

        {hasAnyMonthlyData ? (
          <div className="mt-3 h-60 w-full min-w-0">
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={0}
              initialDimension={{ width: 480, height: 240 }}
            >
              <BarChart
                data={monthlySeries}
                margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="var(--border-line)"
                />
                <XAxis
                  dataKey="label"
                  tick={{
                    fill: 'var(--text-secondary)',
                    fontSize: 11,
                    fontFamily: 'var(--font-mono)',
                  }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatAxisCurrency}
                  tick={{
                    fill: 'var(--text-secondary)',
                    fontSize: 10.5,
                    fontFamily: 'var(--font-mono)',
                  }}
                  axisLine={false}
                  tickLine={false}
                  width={62}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    formatCurrencyBrl(Number(value) || 0),
                    String(name),
                  ]}
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--text-primary)',
                  }}
                />
                <Bar
                  dataKey="fuel"
                  name="Combustível"
                  stackId="a"
                  fill="#10B981"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="maintenance"
                  name="Manutenção"
                  stackId="a"
                  fill="#3B82F6"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="other"
                  name="Outros/Fixos"
                  stackId="a"
                  fill="#F59E0B"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="mt-4 h-48 flex items-center justify-center rounded-xl border border-dashed border-line-strong text-xs text-ink-muted">
            Sem despesas lançadas nesta janela para gerar o gráfico.
          </div>
        )}
      </Card>

      {/* Distribuição por Categoria (Donut + Legenda) */}
      <Card elevated className="lg:col-span-2 flex flex-col">
        <CardHeader
          eyebrow="Composição"
          title="Por categoria"
          subtitle="Participação de cada tipo de gasto"
          icon={
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-ai-soft text-ai">
              <PieChartIcon className="h-4 w-4" />
            </div>
          }
        />

        {hasCategoryData ? (
          <div className="mt-3 space-y-3">
            <div className="h-40 w-full min-w-0">
              <ResponsiveContainer
                width="100%"
                height="100%"
                minWidth={0}
                initialDimension={{ width: 280, height: 160 }}
              >
                <PieChart>
                  <Pie
                    data={byCategory.map((item) => ({
                      ...item,
                      name: getExpenseCategoryMeta(item.category).label,
                      color: getExpenseCategoryMeta(item.category).color,
                    }))}
                    dataKey="total"
                    nameKey="name"
                    innerRadius={44}
                    outerRadius={68}
                    paddingAngle={2.5}
                    stroke="none"
                  >
                    {byCategory.map((item) => (
                      <Cell
                        key={item.category}
                        fill={getExpenseCategoryMeta(item.category).color}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      formatCurrencyBrl(Number(value) || 0),
                      String(name),
                    ]}
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-strong)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      fontFamily: 'var(--font-mono)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="divide-y divide-line rounded-xl border border-line bg-surface-subtle/40 px-3">
              {byCategory.slice(0, 5).map((item) => {
                const meta = getExpenseCategoryMeta(item.category);
                return (
                  <div
                    key={item.category}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: meta.color }}
                      />
                      <span className="truncate text-ink-secondary font-medium">
                        {meta.label}
                      </span>
                    </div>
                    <div className="shrink-0 font-mono-tech text-[11px] font-semibold text-ink">
                      {formatCurrencyBrl(item.total)}{' '}
                      <span className="font-normal text-ink-muted">
                        ({item.percentage.toFixed(0)}%)
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mt-4 h-48 flex items-center justify-center rounded-xl border border-dashed border-line-strong text-xs text-ink-muted">
            Lance um gasto ou abastecimento para ver a divisão por categoria.
          </div>
        )}
      </Card>
    </div>
  );
}
