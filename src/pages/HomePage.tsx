import { useMemo, useState } from 'react';
import {
  CarFront,
  Fuel,
  Gauge,
  Pencil,
  Receipt,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { AlertsCenterCard } from '../components/dashboard/AlertsCenterCard';
import { MonthlyFinanceSnapshotCard } from '../components/dashboard/MonthlyFinanceSnapshotCard';
import { QuickOdometerModal } from '../components/dashboard/QuickOdometerModal';
import { ExpenseFormModal } from '../components/expenses/ExpenseFormModal';
import { formatDatePtBr } from '../components/expenses/expenseMeta';
import { CompleteMaintenanceModal } from '../components/maintenance/CompleteMaintenanceModal';
import { MaintenanceItemFormModal } from '../components/maintenance/MaintenanceItemFormModal';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { SectionHeader } from '../components/ui/SectionHeader';
import { StatTile } from '../components/ui/StatTile';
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

      {/* 1. Card do Veículo + Odômetro em 1 toque */}
      <Card className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-brand/10 blur-2xl"
        />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <CarFront className="h-6 w-6" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold tracking-tight text-ink truncate">
                  {activeVehicle
                    ? activeVehicle.nickname ||
                      `${activeVehicle.brand} ${activeVehicle.model}`
                    : 'Nenhum veículo ativo'}
                </h2>
                {activeVehicle ? (
                  <StatusBadge
                    tone="info"
                    label={`${activeVehicle.year} • ${activeVehicle.fuelType.toUpperCase()}`}
                    showDot={false}
                  />
                ) : null}
              </div>
              <p className="text-sm text-ink-secondary">
                {activeVehicle
                  ? `${activeVehicle.brand} ${activeVehicle.model}${activeVehicle.plate ? ` • Placa ${activeVehicle.plate}` : ''}`
                  : 'Configure seu carro pelo onboarding.'}
              </p>
              {odometer ? (
                <p className="text-[11px] text-ink-muted tabular-nums">
                  Ritmo médio: ~
                  {odometer.estimatedMonthlyKm.toLocaleString('pt-BR')} km/mês •
                  Última leitura em {formatDatePtBr(odometer.lastReadingDate)}
                </p>
              ) : null}
            </div>
          </div>

          {/* Botão interativo de atualização do odômetro em 1 toque */}
          <button
            type="button"
            onClick={() => setOdometerModalOpen(true)}
            disabled={!activeVehicle}
            aria-label="Atualizar odômetro"
            className="group flex items-center justify-between sm:justify-start gap-3 rounded-2xl bg-surface-subtle hover:bg-brand-soft/60 px-4 py-3 border border-line hover:border-brand/50 transition-colors cursor-pointer shrink-0 text-left"
          >
            <div className="flex items-center gap-3">
              <Gauge className="h-5 w-5 text-brand shrink-0" />
              <div>
                <div className="text-[11px] font-medium text-ink-secondary">
                  Odômetro atual
                </div>
                <div className="text-lg font-bold tabular-nums text-ink leading-tight">
                  {odometer
                    ? `${odometer.realKm.toLocaleString('pt-BR')} km`
                    : '— km'}
                </div>
                {odometer?.isProjected ? (
                  <div className="text-[11px] font-semibold text-brand tabular-nums">
                    ~{odometer.projectedKm.toLocaleString('pt-BR')} km estimados
                  </div>
                ) : null}
              </div>
            </div>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-surface border border-line text-ink-secondary group-hover:text-brand transition-colors">
              <Pencil className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>

        {/* 2. Barra de Atalhos Rápidos (+ Abastecer, + Gasto, + Revisão, Copiloto) */}
        <div className="relative mt-4 pt-4 border-t border-line grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Button
            variant="primary"
            size="sm"
            fullWidth
            onClick={openQuickFuel}
            leftIcon={<Fuel className="h-3.5 w-3.5" />}
          >
            + Abastecer
          </Button>
          <Button
            variant="secondary"
            size="sm"
            fullWidth
            onClick={openQuickExpense}
            leftIcon={<Receipt className="h-3.5 w-3.5" />}
          >
            + Gasto
          </Button>
          <Button
            variant="secondary"
            size="sm"
            fullWidth
            onClick={() => setNewMaintenanceOpen(true)}
            leftIcon={<Wrench className="h-3.5 w-3.5" />}
          >
            + Revisão
          </Button>
          <Link to="/copiloto" className="block">
            <Button
              variant="ai"
              size="sm"
              fullWidth
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
            >
              Copiloto IA
            </Button>
          </Link>
        </div>
      </Card>

      {/* 3. Semáforo de saúde preventiva (clicável para filtrar Revisões) */}
      <section aria-label="Resumo do semáforo de manutenção" className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          Semáforo Preventivo
        </h2>
        <div className="grid grid-cols-3 gap-3">
          <Link
            to="/revisoes?filtro=overdue"
            className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-brand"
          >
            <StatTile
              label="Atrasados"
              value={String(summary.overdue)}
              hint="Ação imediata"
              tone="overdue"
            />
          </Link>
          <Link
            to="/revisoes?filtro=upcoming"
            className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-brand"
          >
            <StatTile
              label="Próximos"
              value={String(summary.upcoming)}
              hint={`≤ ${settings.alertLeadDays}d / ${settings.alertLeadKm.toLocaleString('pt-BR')} km`}
              tone="upcoming"
            />
          </Link>
          <Link
            to="/revisoes?filtro=ok"
            className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-brand"
          >
            <StatTile
              label="Em dia"
              value={String(summary.ok)}
              hint="Tudo regular"
              tone="ok"
            />
          </Link>
        </div>
      </section>

      {/* 4 & 5. Central de Alertas + Resumo Financeiro do Mês */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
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
