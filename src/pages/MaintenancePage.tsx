import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  FileText,
  Gauge,
  History,
  Loader2,
  Paperclip,
  Plus,
  Search,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { CompleteMaintenanceModal } from '../components/maintenance/CompleteMaintenanceModal';
import { MaintenanceItemCard } from '../components/maintenance/MaintenanceItemCard';
import { MaintenanceItemFormModal } from '../components/maintenance/MaintenanceItemFormModal';
import { ManualPdfImportModal } from '../components/maintenance/ManualPdfImportModal';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { SectionHeader } from '../components/ui/SectionHeader';
import { useAuth } from '../context/AuthContext';
import { useVehicle } from '../context/VehicleContext';
import {
  evaluateMaintenancePlan,
  type EvaluatedMaintenanceItem,
} from '../domain/maintenanceEngine';
import { projectCurrentOdometer } from '../domain/odometerEngine';
import type { MaintenanceItem } from '../domain/types';
import { deleteMaintenanceItem } from '../services/firestoreRepo';

type FilterKey = 'all' | 'overdue' | 'upcoming' | 'ok' | 'documents';

function formatCurrencyBrl(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function formatDatePtBr(iso: string): string {
  const parts = iso.slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function MaintenancePage() {
  const { user } = useAuth();
  const {
    activeVehicle,
    maintenanceItems,
    maintenanceLogs,
    odometerReadings,
    settings,
    refresh,
  } = useVehicle();

  const [searchParams, setSearchParams] = useSearchParams();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const param = searchParams.get('filtro');
    if (
      param === 'overdue' ||
      param === 'upcoming' ||
      param === 'ok' ||
      param === 'documents' ||
      param === 'all'
    ) {
      setFilter(param);
      const next = new URLSearchParams(searchParams);
      next.delete('filtro');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Estados dos modais
  const [completingItem, setCompletingItem] =
    useState<MaintenanceItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MaintenanceItem | null>(null);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [deletingItem, setDeletingItem] = useState<MaintenanceItem | null>(
    null,
  );
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);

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

  const allEvaluated = useMemo(
    () => evaluatedPlan?.items ?? [],
    [evaluatedPlan],
  );
  const documentsCount = useMemo(
    () => allEvaluated.filter((e) => e.item.kind === 'document').length,
    [allEvaluated],
  );

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allEvaluated.filter((entry) => {
      if (filter === 'overdue' && entry.status !== 'overdue') return false;
      if (filter === 'upcoming' && entry.status !== 'upcoming') return false;
      if (filter === 'ok' && entry.status !== 'ok') return false;
      if (filter === 'documents' && entry.item.kind !== 'document') {
        return false;
      }
      if (q) {
        const hay =
          `${entry.item.title} ${entry.item.notes ?? ''} ${entry.item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allEvaluated, filter, searchTerm]);

  const filters: Array<{ key: FilterKey; label: string; count: number }> = [
    { key: 'all', label: 'Todos', count: evaluatedPlan?.summary.total ?? 0 },
    {
      key: 'overdue',
      label: 'Atrasados',
      count: evaluatedPlan?.summary.overdue ?? 0,
    },
    {
      key: 'upcoming',
      label: 'Próximos',
      count: evaluatedPlan?.summary.upcoming ?? 0,
    },
    { key: 'ok', label: 'Em dia', count: evaluatedPlan?.summary.ok ?? 0 },
    { key: 'documents', label: 'Documentos', count: documentsCount },
  ];

  function handleOpenCreate() {
    setEditingItem(null);
    setFormOpen(true);
  }

  function handleOpenEdit(evaluated: EvaluatedMaintenanceItem) {
    setEditingItem(evaluated.item);
    setFormOpen(true);
  }

  async function handleConfirmDelete() {
    if (!user?.uid || !deletingItem) return;
    setDeletingBusy(true);
    setPageError(null);
    try {
      await deleteMaintenanceItem(user.uid, deletingItem.id);
      setDeletingItem(null);
      await refresh();
    } catch (err) {
      setPageError(
        err instanceof Error ? err.message : 'Erro ao excluir item.',
      );
    } finally {
      setDeletingBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Plano Preventivo"
        title="Revisões e documentos"
        subtitle={
          activeVehicle
            ? `${activeVehicle.brand} ${activeVehicle.model} (${activeVehicle.year}) • Regra: km ou data, o que vier primeiro.`
            : 'Cronograma personalizado baseado no manual do veículo.'
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ai"
              size="sm"
              onClick={() => setPdfModalOpen(true)}
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
            >
              PDF do Manual (IA)
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleOpenCreate}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              Novo item
            </Button>
          </div>
        }
      />

      {/* Faixa de odômetro referência */}
      {odometer ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-ink-secondary">
            <Gauge className="h-4 w-4 text-brand shrink-0" />
            <span>
              Base de cálculo:{' '}
              <strong className="text-ink tabular-nums">
                {odometer.projectedKm.toLocaleString('pt-BR')} km
              </strong>
              {odometer.isProjected ? (
                <span className="text-brand font-medium">
                  {' '}
                  (projetado • real {odometer.realKm.toLocaleString('pt-BR')}{' '}
                  km)
                </span>
              ) : null}
            </span>
          </div>
          <span className="text-ink-muted tabular-nums">
            Antecedência: {settings.alertLeadDays} dias ou{' '}
            {settings.alertLeadKm.toLocaleString('pt-BR')} km
          </span>
        </div>
      ) : null}

      {pageError ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] p-3.5 text-xs font-medium text-[var(--status-overdue-text)] flex items-start gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{pageError}</span>
        </div>
      ) : null}

      {/* Filtros + busca */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filtrar revisões"
          className="flex flex-wrap gap-1.5"
        >
          {filters.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f.key)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-brand bg-brand-soft text-brand-soft-text'
                    : 'border-line bg-surface text-ink-secondary hover:text-ink'
                }`}
              >
                <span>{f.label}</span>
                <span className="rounded-full bg-surface/80 px-1.5 py-0.5 text-[10px] tabular-nums">
                  {f.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar revisão ou documento..."
            aria-label="Buscar revisão ou documento"
            className="w-full h-9 rounded-xl border border-line bg-surface pl-9 pr-3 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-brand"
          />
        </div>
      </div>

      {/* Lista de revisões avaliadas */}
      {filteredItems.length > 0 ? (
        <div className="space-y-3">
          {filteredItems.map((evaluated) => (
            <MaintenanceItemCard
              key={evaluated.item.id}
              evaluated={evaluated}
              onComplete={(entry) => setCompletingItem(entry.item)}
              onEdit={handleOpenEdit}
              onDelete={(entry) => setDeletingItem(entry.item)}
            />
          ))}
        </div>
      ) : (
        <Card className="py-10 text-center space-y-3">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-subtle text-ink-muted">
            {filter === 'documents' ? (
              <FileText className="h-5 w-5" />
            ) : (
              <Wrench className="h-5 w-5" />
            )}
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-ink">
              Nenhum item encontrado neste filtro
            </h3>
            <p className="text-xs text-ink-secondary max-w-sm mx-auto">
              Ajuste o filtro ou adicione um novo item manual ou via PDF do
              manual do veículo.
            </p>
          </div>
          {filter !== 'all' || searchTerm ? (
            <div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setFilter('all');
                  setSearchTerm('');
                }}
              >
                Limpar filtros
              </Button>
            </div>
          ) : null}
        </Card>
      )}

      {/* Histórico recente de revisões concluídas */}
      <Card>
        <CardHeader
          title="Histórico de revisões concluídas"
          subtitle={
            maintenanceLogs.length > 0
              ? `${maintenanceLogs.length} registro(s) salvo(s) no histórico do veículo`
              : 'Ao concluir uma revisão, o histórico completo e as NFs aparecem aqui'
          }
          icon={
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface-subtle text-ink-secondary">
              <History className="h-4 w-4" />
            </div>
          }
        />

        {maintenanceLogs.length > 0 ? (
          <div className="mt-4 divide-y divide-line">
            {maintenanceLogs.slice(0, 10).map((log) => (
              <div
                key={log.id}
                className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-sm font-semibold text-ink">
                    {log.itemTitle}
                  </div>
                  <div className="text-xs text-ink-secondary tabular-nums">
                    {formatDatePtBr(log.date)} •{' '}
                    {log.odometerKm.toLocaleString('pt-BR')} km
                    {log.workshop ? ` • ${log.workshop}` : ''}
                  </div>
                  {log.notes ? (
                    <p className="text-xs text-ink-muted">{log.notes}</p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {log.cost !== undefined && log.cost > 0 ? (
                    <span className="rounded-lg border border-line bg-surface-subtle px-2.5 py-1 text-xs font-bold tabular-nums text-ink">
                      {formatCurrencyBrl(log.cost)}
                    </span>
                  ) : null}
                  {log.attachments.map((att) => (
                    <a
                      key={att.driveFileId}
                      href={att.webViewLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-line bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-soft-text hover:opacity-90"
                    >
                      <Paperclip className="h-3 w-3" />
                      <span>NF</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </Card>

      {/* Modais interativos */}
      {user?.uid && activeVehicle ? (
        <>
          <CompleteMaintenanceModal
            open={Boolean(completingItem)}
            onClose={() => setCompletingItem(null)}
            uid={user.uid}
            vehicle={activeVehicle}
            settings={settings}
            item={completingItem}
            suggestedOdometerKm={
              odometer?.projectedKm ?? activeVehicle.currentOdometerKm
            }
            onCompleted={refresh}
          />

          <MaintenanceItemFormModal
            open={formOpen}
            onClose={() => {
              setFormOpen(false);
              setEditingItem(null);
            }}
            uid={user.uid}
            vehicleId={activeVehicle.id}
            currentOdometerKm={activeVehicle.currentOdometerKm}
            editingItem={editingItem}
            onSaved={refresh}
          />

          <ManualPdfImportModal
            open={pdfModalOpen}
            onClose={() => setPdfModalOpen(false)}
            uid={user.uid}
            vehicle={activeVehicle}
            settings={settings}
            existingItems={maintenanceItems}
            onImported={refresh}
          />

          <Modal
            open={Boolean(deletingItem)}
            onClose={() => setDeletingItem(null)}
            title="Excluir item do plano?"
            subtitle={deletingItem?.title}
            maxWidthClass="max-w-sm"
            footer={
              <div className="flex items-center justify-end gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDeletingItem(null)}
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
              Este item será removido do seu cronograma de revisões. O histórico
              de conclusões anteriores permanecerá preservado.
            </p>
          </Modal>
        </>
      ) : null}
    </div>
  );
}
