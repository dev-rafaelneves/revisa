import type { CSSProperties } from 'react';
import {
  Calendar,
  CheckCircle2,
  FileText,
  Gauge,
  Pencil,
  Trash2,
  Wrench,
} from 'lucide-react';
import type {
  EvaluatedMaintenanceItem,
  MaintenanceStatus,
} from '../../domain/maintenanceEngine';
import type { MaintenanceCategory, MaintenanceSource } from '../../domain/types';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { StatusBadge } from '../ui/StatusBadge';

const CATEGORY_LABELS: Record<MaintenanceCategory, string> = {
  motor: 'Motor',
  freios: 'Freios',
  pneus: 'Pneus',
  eletrica: 'Elétrica',
  fluidos: 'Fluidos',
  suspensao: 'Suspensão',
  ar: 'Ar-condicionado',
  documento: 'Documento',
  outros: 'Outros',
};

const SOURCE_LABELS: Record<MaintenanceSource, string> = {
  ai_pdf: 'IA Manual PDF',
  ai_fipe: 'IA FIPE',
  manual: 'Manual',
  template: 'Curado',
};

const BAR_COLORS: Record<MaintenanceStatus, string> = {
  ok: 'bg-[var(--status-ok-dot)]',
  upcoming: 'bg-[var(--status-upcoming-dot)]',
  overdue: 'bg-[var(--status-overdue-dot)]',
};

const TEXT_TONES: Record<MaintenanceStatus, string> = {
  ok: 'text-[var(--status-ok-text)]',
  upcoming: 'text-[var(--status-upcoming-text)]',
  overdue: 'text-[var(--status-overdue-text)]',
};

function formatDatePtBr(iso?: string): string {
  if (!iso) return '—';
  const parts = iso.slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatRemainingKm(remainingKm: number): string {
  if (remainingKm <= 0) {
    const abs = Math.abs(remainingKm);
    return abs === 0
      ? 'Atingiu a km prevista'
      : `Atrasado há ${abs.toLocaleString('pt-BR')} km`;
  }
  return `Faltam ${remainingKm.toLocaleString('pt-BR')} km`;
}

function formatRemainingDays(remainingDays: number): string {
  if (remainingDays < 0) {
    const abs = Math.abs(remainingDays);
    return `Atrasado há ${abs} ${abs === 1 ? 'dia' : 'dias'}`;
  }
  if (remainingDays === 0) return 'Vence hoje';
  return `Faltam ${remainingDays} ${remainingDays === 1 ? 'dia' : 'dias'}`;
}

interface MaintenanceItemCardProps {
  evaluated: EvaluatedMaintenanceItem;
  animationIndex?: number;
  onComplete: (evaluated: EvaluatedMaintenanceItem) => void;
  onEdit: (evaluated: EvaluatedMaintenanceItem) => void;
  onDelete: (evaluated: EvaluatedMaintenanceItem) => void;
}

export function MaintenanceItemCard({
  evaluated,
  animationIndex = 0,
  onComplete,
  onEdit,
  onDelete,
}: MaintenanceItemCardProps) {
  const {
    item,
    status,
    kmStatus,
    dateStatus,
    remainingKm,
    remainingDays,
    kmProgressPercent,
    dateProgressPercent,
  } = evaluated;

  const isDocument = item.kind === 'document';

  return (
    <div
      style={
        { '--item-index': Math.min(animationIndex, 8) } as CSSProperties
      }
      className="revisa-checklist-pop"
    >
      <Card
        elevated
        className="group/card relative overflow-hidden pl-5 sm:pl-6 space-y-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong"
      >
        {/* Filete lateral semáforo de instrumento */}
        <span
          aria-hidden="true"
          className={`absolute left-0 inset-y-0 w-[3.5px] group-hover/card:w-[4.5px] transition-all duration-200 ${BAR_COLORS[status]}`}
        />

      {/* Cabeçalho do item */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line ${
              isDocument
                ? 'bg-ai-soft text-ai'
                : 'bg-surface-subtle text-brand'
            }`}
          >
            {isDocument ? (
              <FileText className="h-4 w-4" />
            ) : (
              <Wrench className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-[15.5px] font-bold tracking-[-0.015em] text-ink leading-snug">
              {item.title}
            </h3>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono-tech text-[10px] text-ink-secondary">
              <span className="rounded-md bg-surface-subtle px-2 py-0.5 uppercase tracking-[0.06em] border border-line">
                {CATEGORY_LABELS[item.category]}
              </span>
              <span className="rounded-md bg-surface-subtle px-2 py-0.5 uppercase tracking-[0.06em] border border-line">
                {SOURCE_LABELS[item.source]}
              </span>
              {item.intervalKm || item.intervalMonths ? (
                <span className="text-ink-muted">
                  A cada{' '}
                  {item.intervalKm
                    ? `${item.intervalKm.toLocaleString('pt-BR')} km`
                    : null}
                  {item.intervalKm && item.intervalMonths ? ' ou ' : null}
                  {item.intervalMonths ? `${item.intervalMonths} meses` : null}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <StatusBadge tone={status} className="shrink-0" />
      </div>

      {/* Barras de progresso duplas calibradas: Quilometragem + Data */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {item.nextDueKm !== undefined && remainingKm !== null ? (
          <div className="rounded-xl border border-line bg-surface-subtle/55 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 font-mono-tech text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                <Gauge className="h-3.5 w-3.5 text-ink-muted" />
                Próx.: {item.nextDueKm.toLocaleString('pt-BR')} km
              </span>
              <span className={`font-semibold ${TEXT_TONES[kmStatus ?? 'ok']}`}>
                {formatRemainingKm(remainingKm)}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`Progresso de quilometragem de ${item.title}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={kmProgressPercent ?? 0}
              className="h-1.5 w-full rounded-full bg-line overflow-hidden"
            >
              <div
                className={`revisa-bar-fill h-full rounded-full transition-all duration-500 ease-out ${BAR_COLORS[kmStatus ?? 'ok']}`}
                style={{ width: `${Math.max(4, kmProgressPercent ?? 0)}%` }}
              />
            </div>
          </div>
        ) : null}

        {item.nextDueDate && remainingDays !== null ? (
          <div className="rounded-xl border border-line bg-surface-subtle/55 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 font-mono-tech text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                <Calendar className="h-3.5 w-3.5 text-ink-muted" />
                Prazo: {formatDatePtBr(item.nextDueDate)}
              </span>
              <span
                className={`font-semibold ${TEXT_TONES[dateStatus ?? 'ok']}`}
              >
                {formatRemainingDays(remainingDays)}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`Progresso de prazo de ${item.title}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={dateProgressPercent ?? 0}
              className="h-1.5 w-full rounded-full bg-line overflow-hidden"
            >
              <div
                className={`revisa-bar-fill h-full rounded-full transition-all duration-500 ease-out ${BAR_COLORS[dateStatus ?? 'ok']}`}
                style={{ width: `${Math.max(4, dateProgressPercent ?? 0)}%` }}
              />
            </div>
          </div>
        ) : null}
      </div>

      {/* Notas / Última execução */}
      {item.notes || item.lastDoneDate ? (
        <div className="space-y-1 text-xs text-ink-secondary">
          {item.notes ? <p className="leading-relaxed">{item.notes}</p> : null}
          {item.lastDoneDate ? (
            <p className="font-mono-tech text-[10.5px] text-ink-muted">
              Última conclusão: {formatDatePtBr(item.lastDoneDate)}
              {item.lastDoneKm !== undefined
                ? ` aos ${item.lastDoneKm.toLocaleString('pt-BR')} km`
                : ''}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Ações do cartão */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-line">
        <Button
          variant="primary"
          size="sm"
          onClick={() => onComplete(evaluated)}
          leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
        >
          {isDocument ? 'Registrar renovação' : 'Concluir revisão'}
        </Button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onEdit(evaluated)}
            aria-label={`Editar ${item.title}`}
            className="group/edit inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface-subtle/60 text-ink-secondary hover:text-ink hover:border-line-strong active:scale-90 transition-all duration-150 cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5 transition-transform duration-200 group-hover/edit:-rotate-12" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(evaluated)}
            aria-label={`Excluir ${item.title}`}
            className="group/del inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface-subtle/60 text-ink-secondary hover:text-[var(--status-overdue-text)] hover:border-[var(--status-overdue-border)] hover:bg-[var(--status-overdue-bg)] active:scale-90 transition-all duration-150 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5 transition-transform duration-200 group-hover/del:scale-110" />
          </button>
        </div>
      </div>
    </Card>
    </div>
  );
}
