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
  onComplete: (evaluated: EvaluatedMaintenanceItem) => void;
  onEdit: (evaluated: EvaluatedMaintenanceItem) => void;
  onDelete: (evaluated: EvaluatedMaintenanceItem) => void;
}

export function MaintenanceItemCard({
  evaluated,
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
    <Card className="space-y-3.5">
      {/* Cabeçalho do item */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isDocument
                ? 'bg-ai-soft text-ai'
                : 'bg-brand-soft text-brand'
            }`}
          >
            {isDocument ? (
              <FileText className="h-4 w-4" />
            ) : (
              <Wrench className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold tracking-tight text-ink leading-snug">
              {item.title}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-secondary">
              <span className="rounded-md bg-surface-subtle px-1.5 py-0.5 font-medium border border-line/70">
                {CATEGORY_LABELS[item.category]}
              </span>
              <span className="rounded-md bg-surface-subtle px-1.5 py-0.5 font-medium border border-line/70">
                {SOURCE_LABELS[item.source]}
              </span>
              {item.intervalKm || item.intervalMonths ? (
                <span className="tabular-nums text-ink-muted">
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

      {/* Barras de progresso duplas: Quilometragem + Data */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {item.nextDueKm !== undefined && remainingKm !== null ? (
          <div className="rounded-xl border border-line bg-surface-subtle/70 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary tabular-nums">
                <Gauge className="h-3.5 w-3.5 text-ink-muted" />
                Próx.: {item.nextDueKm.toLocaleString('pt-BR')} km
              </span>
              <span
                className={`font-semibold tabular-nums ${TEXT_TONES[kmStatus ?? 'ok']}`}
              >
                {formatRemainingKm(remainingKm)}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={`Progresso de quilometragem de ${item.title}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={kmProgressPercent ?? 0}
              className="h-2 w-full rounded-full bg-line/70 overflow-hidden"
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${BAR_COLORS[kmStatus ?? 'ok']}`}
                style={{ width: `${Math.max(4, kmProgressPercent ?? 0)}%` }}
              />
            </div>
          </div>
        ) : null}

        {item.nextDueDate && remainingDays !== null ? (
          <div className="rounded-xl border border-line bg-surface-subtle/70 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary tabular-nums">
                <Calendar className="h-3.5 w-3.5 text-ink-muted" />
                Prazo: {formatDatePtBr(item.nextDueDate)}
              </span>
              <span
                className={`font-semibold tabular-nums ${TEXT_TONES[dateStatus ?? 'ok']}`}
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
              className="h-2 w-full rounded-full bg-line/70 overflow-hidden"
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${BAR_COLORS[dateStatus ?? 'ok']}`}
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
            <p className="text-[11px] text-ink-muted tabular-nums">
              Última conclusão: {formatDatePtBr(item.lastDoneDate)}
              {item.lastDoneKm !== undefined
                ? ` aos ${item.lastDoneKm.toLocaleString('pt-BR')} km`
                : ''}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Ações do cartão */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line">
        <Button
          variant="primary"
          size="sm"
          onClick={() => onComplete(evaluated)}
          leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
        >
          {isDocument ? 'Registrar renovação' : 'Concluir revisão'}
        </Button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onEdit(evaluated)}
            aria-label={`Editar ${item.title}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(evaluated)}
            aria-label={`Excluir ${item.title}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:text-[var(--status-overdue-text)] hover:bg-[var(--status-overdue-bg)] transition-colors cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </Card>
  );
}
