import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from 'react';
import {
  AlertCircle,
  ChevronDown,
  ExternalLink,
  Fuel,
  Gauge,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { ExpenseCharts } from '../components/expenses/ExpenseCharts';
import { ExpenseFormModal } from '../components/expenses/ExpenseFormModal';
import {
  EXPENSE_CATEGORIES,
  formatCurrencyBrl,
  formatDatePtBr,
  getExpenseCategoryMeta,
} from '../components/expenses/expenseMeta';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { SectionHeader } from '../components/ui/SectionHeader';
import { useAuth } from '../context/AuthContext';
import { useVehicle } from '../context/VehicleContext';
import {
  calculateFuelConsumptionSeries,
  summarizeExpensesByPeriod,
  type FinancePeriod,
} from '../domain/financeEngine';
import type { Expense, ExpenseCategory } from '../domain/types';
import { deleteExpense } from '../services/firestoreRepo';

const PERIODS: Array<{ key: FinancePeriod; label: string }> = [
  { key: 'mensal', label: 'Mensal' },
  { key: 'trimestral', label: 'Trimestral' },
  { key: 'semestral', label: 'Semestral' },
  { key: 'anual', label: 'Anual' },
];

export function ExpensesPage() {
  const { user } = useAuth();
  const { activeVehicle, expenses, odometerReadings, settings, refresh } =
    useVehicle();
  const [searchParams, setSearchParams] = useSearchParams();

  const [period, setPeriod] = useState<FinancePeriod>('mensal');
  const [categoryFilter, setCategoryFilter] = useState<ExpenseCategory | 'all'>(
    'all',
  );
  const [searchTerm, setSearchTerm] = useState('');
  const financePanelRef = useRef<HTMLElement | null>(null);

  const periodIndex = Math.max(
    0,
    PERIODS.findIndex((p) => p.key === period),
  );

  function handleFinancePanelMouseMove(event: MouseEvent<HTMLElement>) {
    const el = financePanelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    el.style.setProperty('--my', `${event.clientY - rect.top}px`);
  }

  const [formOpen, setFormOpen] = useState(false);
  const [formInitialCategory, setFormInitialCategory] =
    useState<ExpenseCategory>('combustivel');
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);

  // Permite abrir o modal direto via atalho da Home (?novo=combustivel ou ?novo=gasto)
  useEffect(() => {
    const trigger = searchParams.get('novo');
    if (trigger === 'combustivel' || trigger === 'gasto') {
      setEditingExpense(null);
      setFormInitialCategory(
        trigger === 'combustivel' ? 'combustivel' : 'manutencao',
      );
      setFormOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('novo');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const summary = useMemo(
    () => summarizeExpensesByPeriod(expenses, odometerReadings, period),
    [expenses, odometerReadings, period],
  );

  // Mapa de km/L real por ID de lançamento (considerando todo o histórico para baseline)
  const fuelEntryById = useMemo(() => {
    const full = calculateFuelConsumptionSeries(expenses);
    return new Map(full.entries.map((entry) => [entry.expenseId, entry]));
  }, [expenses]);

  const filteredExpenses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (exp.date < summary.startDate || exp.date > summary.endDate) {
        return false;
      }
      if (categoryFilter !== 'all' && exp.category !== categoryFilter) {
        return false;
      }
      if (q) {
        const meta = getExpenseCategoryMeta(exp.category);
        const hay =
          `${meta.label} ${exp.description ?? ''} ${exp.date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [expenses, summary.startDate, summary.endDate, categoryFilter, searchTerm]);

  function openNewFuel() {
    setEditingExpense(null);
    setFormInitialCategory('combustivel');
    setFormOpen(true);
  }

  function openNewExpense() {
    setEditingExpense(null);
    setFormInitialCategory('manutencao');
    setFormOpen(true);
  }

  function openEditExpense(expense: Expense) {
    setEditingExpense(expense);
    setFormInitialCategory(expense.category);
    setFormOpen(true);
  }

  async function handleConfirmDelete() {
    if (!user?.uid || !deletingExpense) return;
    setDeletingBusy(true);
    setPageError(null);
    try {
      await deleteExpense(user.uid, deletingExpense.id);
      setDeletingExpense(null);
      await refresh();
    } catch (err) {
      setPageError(
        err instanceof Error ? err.message : 'Erro ao excluir lançamento.',
      );
    } finally {
      setDeletingBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Financeiro do Veículo"
        title="Controle de gastos"
        subtitle={
          activeVehicle
            ? `${activeVehicle.brand} ${activeVehicle.model} (${activeVehicle.year}) • Médias, consumo km/L e comprovantes no Drive.`
            : 'Médias mensal, trimestral, semestral e anual, consumo em km/L e comprovantes.'
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={openNewFuel}
              leftIcon={<Fuel className="h-3.5 w-3.5" />}
            >
              Abastecer
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={openNewExpense}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              Novo gasto
            </Button>
          </div>
        }
      />

      {pageError ? (
        <div
          role="alert"
          className="revisa-alert-reveal rounded-xl border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] p-3.5 text-xs font-medium text-[var(--status-overdue-text)] flex items-start gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{pageError}</span>
        </div>
      ) : null}

      {/* Painel Cockpit Obsidiana Financeiro: Seletor de Período + 4 KPIs Calibrados */}
      <section
        ref={financePanelRef}
        onMouseMove={handleFinancePanelMouseMove}
        aria-label="Painel financeiro do período"
        className="revisa-spotlight-card relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[var(--cockpit-bg)] text-slate-100 p-5 sm:p-6 space-y-5 shadow-[0_24px_56px_-22px_rgba(9,11,14,0.55)] dark:shadow-[0_26px_64px_-22px_rgba(0,0,0,0.85)] revisa-enter"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 revisa-hairline-grid opacity-70"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 revisa-cockpit-glow"
        />

        {/* Barra superior: Seletor de período com thumb deslizante + Janela de datas */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Período de análise de gastos"
            className="relative inline-grid grid-cols-4 rounded-xl border border-white/[0.09] bg-white/[0.04] p-1 w-full sm:w-auto"
          >
            {/* Thumb branco de titânio deslizante */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-1"
            >
              <div
                data-testid="period-active-indicator"
                data-active-index={periodIndex}
                style={{ transform: `translateX(${periodIndex * 100}%)` }}
                className="h-full w-1/4 rounded-lg bg-white shadow-xs revisa-spring-glide"
              />
            </div>

            {PERIODS.map((item) => {
              const active = period === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPeriod(item.key)}
                  className={`relative z-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-200 active:scale-95 cursor-pointer ${
                    active
                      ? 'text-slate-950'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <span
            key={`window-${period}`}
            className="revisa-title-swap rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 font-mono-tech text-[10.5px] text-slate-300 tabular-nums"
          >
            Janela: {formatDatePtBr(summary.startDate)} até{' '}
            {formatDatePtBr(summary.endDate)}
          </span>
        </div>

        {/* Grade de 4 KPIs em Telemetria Escura */}
        <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] p-3.5 sm:p-4 space-y-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-all duration-200 hover:border-white/[0.16] hover:bg-white/[0.06]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-slate-400">
                Total ({period})
              </span>
              <Wallet className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <div
              key={`kpi-total-${period}`}
              className="revisa-title-swap font-display text-xl sm:text-2xl font-bold tabular-nums text-white leading-tight"
            >
              {formatCurrencyBrl(summary.totalAmount)}
            </div>
            <div className="font-mono-tech text-[10.5px] text-slate-400 tabular-nums">
              {summary.expenseCount}{' '}
              {summary.expenseCount === 1 ? 'lançamento' : 'lançamentos'}
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] p-3.5 sm:p-4 space-y-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-all duration-200 hover:border-white/[0.16] hover:bg-white/[0.06]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-slate-400">
                Média mensal
              </span>
              <TrendingUp className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <div
              key={`kpi-avg-${period}`}
              className="revisa-title-swap font-display text-xl sm:text-2xl font-bold tabular-nums text-white leading-tight"
            >
              {formatCurrencyBrl(summary.monthlyAverage)}
            </div>
            <div className="font-mono-tech text-[10.5px] text-slate-400 tabular-nums">
              Base {summary.months} {summary.months === 1 ? 'mês' : 'meses'}
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-white/[0.04] p-3.5 sm:p-4 space-y-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-all duration-200 hover:border-blue-400/35 hover:bg-white/[0.06]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-slate-400">
                Custo por km
              </span>
              <Gauge className="h-3.5 w-3.5 text-blue-400" />
            </div>
            <div
              key={`kpi-cpk-${period}`}
              className="revisa-title-swap font-display text-xl sm:text-2xl font-bold tabular-nums text-blue-300 leading-tight"
            >
              {summary.costPerKm !== null
                ? `${formatCurrencyBrl(summary.costPerKm)}/km`
                : '—'}
            </div>
            <div className="font-mono-tech text-[10.5px] text-slate-400 tabular-nums">
              {summary.distanceKmInPeriod !== null
                ? `${summary.distanceKmInPeriod.toLocaleString('pt-BR')} km no período`
                : 'Precisa ≥ 2 leituras no período'}
            </div>
          </div>

          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] p-3.5 sm:p-4 space-y-1.5 shadow-[inset_0_1px_0_rgba(16,185,129,0.12)] transition-all duration-200 hover:border-emerald-400/45 hover:bg-emerald-500/[0.11]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-emerald-300/80">
                Consumo médio
              </span>
              <Fuel className="h-3.5 w-3.5 text-emerald-400" />
            </div>
            <div
              key={`kpi-fuel-${period}`}
              className="revisa-title-swap font-display text-xl sm:text-2xl font-bold tabular-nums text-emerald-300 leading-tight"
            >
              {summary.fuel.averageKmPerLiter !== null
                ? `${summary.fuel.averageKmPerLiter.toLocaleString('pt-BR', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })} km/L`
                : '— km/L'}
            </div>
            <div className="font-mono-tech text-[10.5px] text-emerald-200/75 tabular-nums">
              {summary.fuel.latestKmPerLiter !== null
                ? `Último: ${summary.fuel.latestKmPerLiter.toLocaleString(
                    'pt-BR',
                    {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    },
                  )} km/L`
                : 'Abastecimentos tanque cheio'}
            </div>
          </div>
        </div>
      </section>

      {/* Gráficos Recharts com filtro rápido na legenda */}
      <ExpenseCharts
        monthlySeries={summary.monthlySeries}
        byCategory={summary.byCategory}
        activeCategory={categoryFilter}
        onSelectCategory={setCategoryFilter}
      />

      {/* Lista filtrável de lançamentos */}
      <Card elevated className="space-y-4 revisa-enter-delay-2">
        <CardHeader
          eyebrow="Extrato do Veículo"
          title={`Lançamentos do período (${filteredExpenses.length})`}
          subtitle="Clique no comprovante para abrir direto no Google Drive"
          icon={
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface-subtle text-brand">
              <Receipt className="h-4 w-4" />
            </div>
          }
        />

        {/* Filtros de categoria + busca */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative sm:w-56 group">
            <select
              aria-label="Filtrar por categoria"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as ExpenseCategory | 'all')
              }
              className="w-full h-10 appearance-none rounded-xl border border-line bg-surface-subtle/80 pl-3.5 pr-9 text-xs font-medium text-ink focus:outline-none focus:bg-surface focus:border-brand focus:ring-2 focus:ring-brand/15 transition-all duration-200"
            >
              <option value="all">Todas as categorias</option>
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-3 right-3 h-[2px] rounded-full origin-center scale-x-0 opacity-0 bg-brand transition-all duration-300 ease-out group-focus-within:scale-x-100 group-focus-within:opacity-100"
            />
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted group-focus-within:text-brand group-focus-within:translate-y-[-40%] transition-all duration-200"
            />
          </div>

          <div className="relative flex-1 group">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted group-focus-within:text-brand group-focus-within:scale-110 transition-all duration-200" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por descrição, posto ou data..."
              aria-label="Buscar lançamento"
              className="w-full h-10 rounded-xl border border-line bg-surface-subtle/80 pl-9 pr-8 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:bg-surface focus:border-brand focus:ring-2 focus:ring-brand/15 transition-all duration-200"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-3 right-3 h-[2px] rounded-full origin-center scale-x-0 opacity-0 bg-brand transition-all duration-300 ease-out group-focus-within:scale-x-100 group-focus-within:opacity-100"
            />
            {searchTerm ? (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Limpar busca"
                className="revisa-pill-pop absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-surface-subtle active:scale-90 transition-all cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>

        {filteredExpenses.length > 0 ? (
          <div
            key={`${period}-${categoryFilter}`}
            className="divide-y divide-line rounded-xl border border-line bg-surface-subtle/35 overflow-hidden"
          >
            {filteredExpenses.map((exp, index) => {
              const meta = getExpenseCategoryMeta(exp.category);
              const Icon = meta.icon;
              const fuelCalc = fuelEntryById.get(exp.id);
              const kmPerLiter =
                fuelCalc?.kmPerLiter ??
                exp.fuelDetails?.computedKmPerLiter ??
                null;

              return (
                <div
                  key={exp.id}
                  style={
                    { '--item-index': Math.min(index, 10) } as CSSProperties
                  }
                  className="revisa-checklist-pop p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-subtle/75 transition-colors duration-150"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                      style={{ backgroundColor: meta.color }}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-display text-sm font-semibold text-ink truncate">
                          {exp.description || meta.label}
                        </span>
                        <span className="rounded-md bg-surface px-2 py-0.5 font-mono-tech text-[10px] uppercase tracking-[0.06em] text-ink-secondary border border-line">
                          {meta.shortLabel}
                        </span>
                        {exp.fuelDetails ? (
                          <span className="rounded-md border border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] text-[var(--status-ok-text)] px-2 py-0.5 font-mono-tech text-[10px] font-semibold">
                            {exp.fuelDetails.liters.toLocaleString('pt-BR')} L
                            {kmPerLiter !== null
                              ? ` • ${kmPerLiter.toLocaleString('pt-BR', {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })} km/L`
                              : exp.fuelDetails.fullTank
                                ? ' • Tanque cheio'
                                : ' • Parcial'}
                          </span>
                        ) : null}
                      </div>

                      <div className="font-mono-tech text-[11px] text-ink-secondary">
                        {formatDatePtBr(exp.date)}
                        {exp.odometerKm !== undefined
                          ? ` • ${exp.odometerKm.toLocaleString('pt-BR')} km`
                          : ''}
                        {exp.fuelDetails?.pricePerLiter
                          ? ` • ${formatCurrencyBrl(exp.fuelDetails.pricePerLiter)}/L`
                          : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 shrink-0">
                    <div className="flex items-center gap-1.5">
                      {exp.attachments.map((att) => (
                        <a
                          key={att.driveFileId}
                          href={att.webViewLink}
                          target="_blank"
                          rel="noreferrer"
                          className="group/rec inline-flex items-center gap-1 rounded-lg border border-brand/30 bg-brand-soft px-2.5 py-1 font-mono-tech text-[10.5px] font-semibold text-brand-soft-text hover:opacity-90 active:scale-95 transition-all"
                        >
                          <Paperclip className="h-3 w-3" />
                          <span>Comprovante</span>
                          <ExternalLink className="h-3 w-3 transition-transform duration-200 group-hover/rec:translate-x-0.5 group-hover/rec:-translate-y-0.5" />
                        </a>
                      ))}
                    </div>

                    <span className="font-mono-tech text-sm font-bold text-ink tabular-nums">
                      {formatCurrencyBrl(exp.amount)}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditExpense(exp)}
                        aria-label={`Editar gasto ${exp.description || meta.label}`}
                        className="group/edit inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface-subtle/60 text-ink-secondary hover:text-ink hover:border-line-strong active:scale-90 transition-all duration-150 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5 transition-transform duration-200 group-hover/edit:-rotate-12" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingExpense(exp)}
                        aria-label={`Excluir gasto ${exp.description || meta.label}`}
                        className="group/del inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface-subtle/60 text-ink-secondary hover:text-[var(--status-overdue-text)] hover:border-[var(--status-overdue-border)] hover:bg-[var(--status-overdue-bg)] active:scale-90 transition-all duration-150 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5 transition-transform duration-200 group-hover/del:scale-110" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="revisa-alert-reveal py-10 text-center space-y-3 rounded-xl border border-dashed border-line-strong">
            <p className="text-xs text-ink-secondary">
              Nenhum lançamento encontrado para esta combinação de período e
              filtro.
            </p>
            <div className="flex justify-center gap-2">
              <Button variant="primary" size="sm" onClick={openNewFuel}>
                Registrar primeiro abastecimento
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Modais */}
      {user?.uid && activeVehicle ? (
        <>
          <ExpenseFormModal
            open={formOpen}
            onClose={() => {
              setFormOpen(false);
              setEditingExpense(null);
            }}
            uid={user.uid}
            vehicle={activeVehicle}
            settings={settings}
            existingExpenses={expenses}
            editingExpense={editingExpense}
            initialCategory={formInitialCategory}
            onSaved={refresh}
          />

          <Modal
            open={Boolean(deletingExpense)}
            onClose={() => setDeletingExpense(null)}
            title="Excluir lançamento?"
            subtitle={
              deletingExpense
                ? `${deletingExpense.description || getExpenseCategoryMeta(deletingExpense.category).label} • ${formatCurrencyBrl(deletingExpense.amount)}`
                : undefined
            }
            maxWidthClass="max-w-sm"
            footer={
              <div className="flex items-center justify-end gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDeletingExpense(null)}
                  disabled={deletingBusy}
                >
                  Cancelar
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={deletingBusy}
                  onClick={() => void handleConfirmDelete()}
                  leftIcon={
                    deletingBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : undefined
                  }
                >
                  {deletingBusy ? 'Excluindo...' : 'Excluir'}
                </Button>
              </div>
            }
          >
            <p className="text-sm text-ink-secondary">
              Este gasto será removido do histórico financeiro e as médias do
              período serão recalculadas.
            </p>
          </Modal>
        </>
      ) : null}
    </div>
  );
}
