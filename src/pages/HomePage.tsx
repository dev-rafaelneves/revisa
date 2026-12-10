import { useMemo, useState, type CSSProperties } from 'react';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AlertsCenterCard } from '../components/dashboard/AlertsCenterCard';
import { MonthlyFinanceSnapshotCard } from '../components/dashboard/MonthlyFinanceSnapshotCard';
import { QuickOdometerModal } from '../components/dashboard/QuickOdometerModal';
import { VehicleCockpitHero } from '../components/dashboard/VehicleCockpitHero';
import { ExpenseFormModal } from '../components/expenses/ExpenseFormModal';
import { CompleteMaintenanceModal } from '../components/maintenance/CompleteMaintenanceModal';
import { MaintenanceItemFormModal } from '../components/maintenance/MaintenanceItemFormModal';
import { SectionHeader } from '../components/ui/SectionHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useVehicle } from '../context/VehicleContext';
import {
  calculateFuelConsumptionSeries,
  summarizeExpensesByPeriod,
} from '../domain/financeEngine';
import { evaluateMaintenancePlan } from '../domain/maintenanceEngine';
import { projectCurrentOdometer } from '../domain/odometerEngine';
import type { ExpenseCategory, MaintenanceItem } from '../domain/types';

export function HomePage() {
  const { user } = useAuth();
  const {
    activeVehicle,
    maintenanceItems,
    expenses,
    odometerReadings,
    settings,
    refresh,
  } = useVehicle();

  // Estados dos modais rápidos de 1 toque
  const [odometerModalOpen, setOdometerModalOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expenseInitialCategory, setExpenseInitialCategory] =
    useState<ExpenseCategory>('combustivel');
  const [newMaintenanceOpen, setNewMaintenanceOpen] = useState(false);
  const [completingItem, setCompletingItem] =
    useState<MaintenanceItem | null>(null);

  const odometer = useMemo(() => {
    if (!activeVehicle) return null;
    return projectCurrentOdometer(activeVehicle, odometerReadings);
  }, [activeVehicle, odometerReadings]);

  const evaluatedPlan = useMemo(() => {
    if (!activeVehicle || !odometer) return null;
    return evaluateMaintenancePlan(maintenanceItems, {
      projectedKm: odometer.projectedKm,
      alertLeadKm: settings.alertLeadKm,
      alertLeadDays: settings.alertLeadDays,
    });
  }, [
    activeVehicle,
    odometer,
    maintenanceItems,
    settings.alertLeadKm,
    settings.alertLeadDays,
  ]);

  const monthlySummary = useMemo(
    () => summarizeExpensesByPeriod(expenses, odometerReadings, 'mensal'),
    [expenses, odometerReadings],
  );

  const overallFuel = useMemo(
    () => calculateFuelConsumptionSeries(expenses),
    [expenses],
  );

  const summary = evaluatedPlan?.summary ?? {
    total: 0,
    overdue: 0,
    upcoming: 0,
    ok: 0,
    documentsOverdue: 0,
    documentsUpcoming: 0,
    healthStatus: 'ok' as const,
  };

  function openQuickFuel() {
    setExpenseInitialCategory('combustivel');
    setExpenseModalOpen(true);
  }

  function openQuickExpense() {
    setExpenseInitialCategory('manutencao');
    setExpenseModalOpen(true);
  }

  const semaphoreTiles = [
    {
      to: '/revisoes?filtro=overdue',
      label: 'Atrasados',
      value: summary.overdue,
      hint: 'Ação imediata',
      accentBar: 'bg-[var(--status-overdue-dot)]',
      valueColor: 'text-[var(--status-overdue-text)]',
      hoverBorder: 'hover:border-[var(--status-overdue-border)]',
    },
    {
      to: '/revisoes?filtro=upcoming',
      label: 'Próximos',
      value: summary.upcoming,
      hint: `≤ ${settings.alertLeadDays}d / ${settings.alertLeadKm.toLocaleString('pt-BR')} km`,
      accentBar: 'bg-[var(--status-upcoming-dot)]',
      valueColor: 'text-[var(--status-upcoming-text)]',
      hoverBorder: 'hover:border-[var(--status-upcoming-border)]',
    },
    {
      to: '/revisoes?filtro=ok',
      label: 'Em dia',
      value: summary.ok,
      hint: 'Tudo regular',
      accentBar: 'bg-[var(--status-ok-dot)]',
      valueColor: 'text-[var(--status-ok-text)]',
      hoverBorder: 'hover:border-[var(--status-ok-border)]',
    },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Painel Principal"
        title="Saúde do seu veículo"
        subtitle="Veja em segundos o que precisa de atenção, sua quilometragem e seus gastos do mês."
        action={
          <StatusBadge
            tone={summary.healthStatus}
            label={
              summary.healthStatus === 'overdue'
                ? `${summary.overdue} atrasado(s)`
                : summary.healthStatus === 'upcoming'
                  ? `${summary.upcoming} próximo(s)`
                  : 'Tudo em dia'
            }
          />
        }
      />

      {/* 1 & 2. Hero Cluster Obsidiana + Mostrador SVG + Odômetro 1 toque + Atalhos */}
      <VehicleCockpitHero
        vehicle={activeVehicle}
        odometer={odometer}
        summary={summary}
        onOpenOdometer={() => setOdometerModalOpen(true)}
        onQuickFuel={openQuickFuel}
        onQuickExpense={openQuickExpense}
        onQuickMaintenance={() => setNewMaintenanceOpen(true)}
      />

      {/* 3. Semáforo de saúde preventiva (clicável para filtrar Revisões) */}
      <section
        aria-label="Resumo do semáforo de manutenção"
        className="space-y-3 revisa-enter-delay-1"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-mono-tech text-[10.5px] font-medium uppercase tracking-[0.16em] text-ink-muted">
            Semáforo Preventivo
          </h2>
          <span className="font-mono-tech text-[10px] text-ink-muted">
            {summary.total} {summary.total === 1 ? 'item monitorado' : 'itens monitorados'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {semaphoreTiles.map((tile, index) => {
            const isOverdueAlert = tile.label === 'Atrasados' && tile.value > 0;
            return (
              <Link
                key={tile.label}
                to={tile.to}
                style={{ '--item-index': index } as CSSProperties}
                className={`revisa-checklist-pop group relative overflow-hidden revisa-card rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-2 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] ${tile.hoverBorder} focus-visible:outline-2 focus-visible:outline-brand`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 top-0 h-[2px] group-hover:h-[3px] transition-all duration-200 ${tile.accentBar} opacity-85 group-hover:opacity-100`}
                />
                <div className="flex items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-medium uppercase tracking-[0.12em] text-ink-muted truncate">
                    {isOverdueAlert ? (
                      <span
                        aria-hidden="true"
                        className="relative flex h-1.5 w-1.5 shrink-0"
                      >
                        <span className="absolute inline-flex h-full w-full rounded-full bg-[var(--status-overdue-dot)] opacity-75 animate-ping" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[var(--status-overdue-dot)]" />
                      </span>
                    ) : null}
                    <span className="truncate">{tile.label}</span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="h-3.5 w-3.5 text-ink-muted opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 shrink-0 hidden sm:block"
                  />
                </div>
                <div
                  className={`font-display text-2xl sm:text-[28px] font-bold tracking-tight tabular-nums leading-none ${tile.valueColor}`}
                >
                  {tile.value}
                </div>
                <span className="font-mono-tech text-[10px] text-ink-secondary truncate">
                  {tile.hint}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 4 & 5. Central de Alertas + Resumo Financeiro do Mês */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start revisa-enter-delay-2">
        <div className="lg:col-span-7">
          <AlertsCenterCard
            items={evaluatedPlan?.items ?? []}
            summary={summary}
            projectedKm={odometer?.projectedKm ?? 0}
            kmPerDay={odometer?.kmPerDay ?? 0}
            onQuickComplete={(entry) => setCompletingItem(entry.item)}
          />
        </div>
        <div className="lg:col-span-5">
          <MonthlyFinanceSnapshotCard
            monthlySummary={monthlySummary}
            overallFuel={overallFuel}
            recentExpenses={expenses}
          />
        </div>
      </div>

      {/* Modais rápidos integrados direto na Home */}
      {user?.uid && activeVehicle && odometer ? (
        <>
          <QuickOdometerModal
            open={odometerModalOpen}
            onClose={() => setOdometerModalOpen(false)}
            uid={user.uid}
            vehicle={activeVehicle}
            projection={odometer}
            onUpdated={refresh}
          />

          <ExpenseFormModal
            open={expenseModalOpen}
            onClose={() => setExpenseModalOpen(false)}
            uid={user.uid}
            vehicle={activeVehicle}
            settings={settings}
            existingExpenses={expenses}
            editingExpense={null}
            initialCategory={expenseInitialCategory}
            onSaved={refresh}
          />

          <MaintenanceItemFormModal
            open={newMaintenanceOpen}
            onClose={() => setNewMaintenanceOpen(false)}
            uid={user.uid}
            vehicleId={activeVehicle.id}
            currentOdometerKm={activeVehicle.currentOdometerKm}
            editingItem={null}
            onSaved={refresh}
          />

          <CompleteMaintenanceModal
            open={Boolean(completingItem)}
            onClose={() => setCompletingItem(null)}
            uid={user.uid}
            vehicle={activeVehicle}
            settings={settings}
            item={completingItem}
            suggestedOdometerKm={odometer.projectedKm}
            onCompleted={refresh}
          />
        </>
      ) : null}
    </div>
  );
}
