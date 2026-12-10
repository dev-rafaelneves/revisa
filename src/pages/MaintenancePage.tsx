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
  X,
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
  const telemetryStripRef = useRef<HTMLElement | null>(null);

  function handleTelemetryMouseMove(event: MouseEvent<HTMLElement>) {
    const el = telemetryStripRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    el.style.setProperty('--my', `${event.clientY - rect.top}px`);
  }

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

  const summary = evaluatedPlan?.summary ?? {
    total: 0,
    overdue: 0,
    upcoming: 0,
    ok: 0,
    documentsOverdue: 0,
    documentsUpcoming: 0,
    healthStatus: 'ok' as const,
  };

  const totalForBar = Math.max(1, summary.total);
  const overduePct = (summary.overdue / totalForBar) * 100;
  const upcomingPct = (summary.upcoming / totalForBar) * 100;
  const okPct = (summary.ok / totalForBar) * 100;

  const filters: Array<{ key: FilterKey; label: string; count: number }> = [
    { key: 'all', label: 'Todos', count: summary.total },
    { key: 'overdue', label: 'Atrasados', count: summary.overdue },
    { key: 'upcoming', label: 'Próximos', count: summary.upcoming },
    { key: 'ok', label: 'Em dia', count: summary.ok },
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

      {/* Faixa Cockpit Obsidiana de Telemetria do Plano */}
      {odometer ? (
        <section
          ref={telemetryStripRef}
          onMouseMove={handleTelemetryMouseMove}
          aria-label="Telemetria do plano preventivo"
          className="revisa-spotlight-card relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[var(--cockpit-bg)] text-slate-100 p-4 sm:p-5 space-y-4 shadow-[0_20px_48px_-22px_rgba(9,11,14,0.55)] revisa-enter"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 revisa-hairline-grid opacity-65"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 revisa-cockpit-glow"
          />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.1] bg-white/[0.05] text-emerald-400">
                <Gauge className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-slate-400">
                  Base de cálculo
                </div>
                <div className="font-mono-tech text-sm sm:text-base font-semibold text-white">
                  {odometer.projectedKm.toLocaleString('pt-BR')} km
                  {odometer.isProjected ? (
                    <span className="ml-2 text-[11px] font-medium text-emerald-400">
                      (projetado • real{' '}
                      {odometer.realKm.toLocaleString('pt-BR')} km)
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.09] bg-white/[0.04] px-3 py-1.5 font-mono-tech text-[10.5px] text-slate-300">
              Antecedência: {settings.alertLeadDays}d ou{' '}
              {settings.alertLeadKm.toLocaleString('pt-BR')} km
            </div>
          </div>

          {/* Barra segmentada de saúde do plano */}
          <div className="relative z-10 space-y-2">
            <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden flex gap-0.5">
              {summary.overdue > 0 ? (
                <div
                  className="revisa-bar-fill h-full bg-rose-500 transition-all duration-500"
                  style={{ width: `${overduePct}%` }}
                />
              ) : null}
              {summary.upcoming > 0 ? (
                <div
                  className="revisa-bar-fill h-full bg-amber-400 transition-all duration-500"
                  style={{ width: `${upcomingPct}%` }}
                />
              ) : null}
              {summary.ok > 0 ? (
                <div
                  className="revisa-bar-fill h-full bg-emerald-400 transition-all duration-500"
                  style={{ width: `${okPct}%` }}
                />
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[10px] uppercase tracking-[0.12em]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 text-rose-300">
                  <span className="relative flex h-1.5 w-1.5">
                    {summary.overdue > 0 ? (
                      <span className="absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75 animate-ping" />
                    ) : null}
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-rose-400" />
                  </span>
                  {summary.overdue} atrasado(s)
                </span>
                <span className="inline-flex items-center gap-1.5 text-amber-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                  {summary.upcoming} próximo(s)
                </span>
                <span className="inline-flex items-center gap-1.5 text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {summary.ok} em dia
                </span>
              </div>
              <span className="text-slate-400">
                {documentsCount} doc(s) • {summary.total} total
              </span>
            </div>
          </div>
        </section>
      ) : null}

      {pageError ? (
        <div
          role="alert"
          className="revisa-alert-reveal rounded-xl border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] p-3.5 text-xs font-medium text-[var(--status-overdue-text)] flex items-start gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{pageError}</span>
        </div>
      ) : null}

      {/* Filtros + busca */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 revisa-enter-delay-1">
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
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all duration-150 active:scale-95 cursor-pointer ${
                  active
                    ? 'border-line-strong bg-action text-action-ink shadow-xs'
                    : 'border-line bg-surface text-ink-secondary hover:text-ink hover:border-line-strong'
                }`}
              >
                <span>{f.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 font-mono-tech text-[10px] tabular-nums transition-colors duration-150 ${
                    active
                      ? 'bg-white/15 dark:bg-black/15'
                      : 'bg-surface-subtle text-ink-muted'
                  }`}
                >
                  {f.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64 group">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted group-focus-within:text-brand group-focus-within:scale-110 transition-all duration-200" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar revisão ou documento..."
            aria-label="Buscar revisão ou documento"
            className="w-full h-10 rounded-xl border border-line bg-surface pl-9 pr-8 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 transition-all duration-200"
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

      {/* Lista de revisões avaliadas */}
      {filteredItems.length > 0 ? (
        <div key={filter} className="space-y-3.5">
          {filteredItems.map((evaluated, index) => (
            <MaintenanceItemCard
              key={evaluated.item.id}
              evaluated={evaluated}
              animationIndex={index}
              onComplete={(entry) => setCompletingItem(entry.item)}
              onEdit={handleOpenEdit}
              onDelete={(entry) => setDeletingItem(entry.item)}
            />
          ))}
        </div>
      ) : (
        <Card elevated className="revisa-alert-reveal py-12 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-surface-subtle text-ink-muted">
            {filter === 'documents' ? (
              <FileText className="h-5 w-5" />
            ) : (
              <Wrench className="h-5 w-5" />
            )}
          </div>
          <div className="space-y-1">
            <h3 className="font-display text-sm font-bold text-ink">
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

      {/* Histórico recente de revisões concluídas — Linha do Tempo Técnica */}
      <Card elevated className="revisa-enter-delay-2">
        <CardHeader
          eyebrow="Diário de Bordo"
          title="Histórico de revisões concluídas"
          subtitle={
            maintenanceLogs.length > 0
              ? `${maintenanceLogs.length} registro(s) salvo(s) no histórico do veículo`
              : 'Ao concluir uma revisão, o histórico completo e as NFs aparecem aqui'
          }
          icon={
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface-subtle text-brand">
              <History className="h-4 w-4" />
            </div>
          }
        />

        {maintenanceLogs.length > 0 ? (
          <div className="mt-5 ml-2.5 border-l border-line pl-5 space-y-4">
            {maintenanceLogs.slice(0, 10).map((log, index) => (
              <div
                key={log.id}
                style={
                  { '--item-index': Math.min(index, 8) } as CSSProperties
                }
                className="revisa-checklist-pop group relative rounded-xl border border-line bg-surface-subtle/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all duration-200 hover:border-line-strong hover:bg-surface-subtle/70"
              >
                <span
                  aria-hidden="true"
                  className="absolute -left-[25px] top-4 h-2.5 w-2.5 rounded-full bg-brand ring-4 ring-[var(--bg-surface)] transition-all duration-200 group-hover:scale-125 group-hover:shadow-[0_0_10px_rgba(16,185,129,0.55)]"
                />
                <div className="space-y-0.5 min-w-0">
                  <div className="font-display text-sm font-semibold text-ink">
                    {log.itemTitle}
                  </div>
                  <div className="font-mono-tech text-[11px] text-ink-secondary">
                    {formatDatePtBr(log.date)} •{' '}
                    {log.odometerKm.toLocaleString('pt-BR')} km
                    {log.workshop ? ` • ${log.workshop}` : ''}
                  </div>
                  {log.notes ? (
                    <p className="text-xs text-ink-muted pt-0.5">{log.notes}</p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {log.cost !== undefined && log.cost > 0 ? (
                    <span className="rounded-lg border border-line bg-surface px-2.5 py-1 font-mono-tech text-xs font-semibold text-ink tabular-nums">
                      {formatCurrencyBrl(log.cost)}
                    </span>
                  ) : null}
                  {log.attachments.map((att) => (
                    <a
                      key={att.driveFileId}
                      href={att.webViewLink}
                      target="_blank"
                      rel="noreferrer"
                      className="group/nf inline-flex items-center gap-1 rounded-lg border border-brand/30 bg-brand-soft px-2.5 py-1 font-mono-tech text-[11px] font-semibold text-brand-soft-text hover:opacity-90 active:scale-95 transition-all"
                    >
                      <Paperclip className="h-3 w-3" />
                      <span>NF</span>
                      <ExternalLink className="h-3 w-3 transition-transform duration-200 group-hover/nf:translate-x-0.5 group-hover/nf:-translate-y-0.5" />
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
