import type { CSSProperties } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ChevronRight,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type {
  EvaluatedMaintenanceItem,
  MaintenancePlanSummary,
} from '../../domain/maintenanceEngine';
import { estimateDateForTargetKm } from '../../domain/odometerEngine';
import { formatDatePtBr } from '../expenses/expenseMeta';
import { Button } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { StatusBadge } from '../ui/StatusBadge';

interface AlertsCenterCardProps {
  items: EvaluatedMaintenanceItem[];
  summary: MaintenancePlanSummary;
  projectedKm: number;
  kmPerDay: number;
  onQuickComplete: (evaluated: EvaluatedMaintenanceItem) => void;
}

function buildAlertReasonText(
  entry: EvaluatedMaintenanceItem,
  projectedKm: number,
  kmPerDay: number,
): string {
  const parts: string[] = [];

  if (entry.remainingKm !== null) {
    if (entry.remainingKm <= 0) {
      const abs = Math.abs(entry.remainingKm);
      parts.push(
        abs === 0
          ? 'Atingiu a quilometragem prevista'
          : `Passou ${abs.toLocaleString('pt-BR')} km do prazo`,
      );
    } else if (entry.kmStatus === 'upcoming') {
      const eta =
        entry.item.nextDueKm !== undefined
          ? estimateDateForTargetKm(projectedKm, entry.item.nextDueKm, kmPerDay)
          : null;
      parts.push(
        `Faltam ${entry.remainingKm.toLocaleString('pt-BR')} km${eta ? ` (~${formatDatePtBr(eta)})` : ''}`,
      );
    }
  }

  if (entry.remainingDays !== null) {
    if (entry.remainingDays < 0) {
      const abs = Math.abs(entry.remainingDays);
      parts.push(`Venceu há ${abs} ${abs === 1 ? 'dia' : 'dias'}`);
    } else if (entry.remainingDays === 0) {
      parts.push('Vence hoje');
    } else if (entry.dateStatus === 'upcoming') {
      parts.push(
        `Faltam ${entry.remainingDays} ${entry.remainingDays === 1 ? 'dia' : 'dias'} (${formatDatePtBr(entry.item.nextDueDate ?? '')})`,
      );
    }
  }

  return parts.join(' • ') || 'Atenção preventiva recomendada';
}

export function AlertsCenterCard({
  items,
  summary,
  projectedKm,
  kmPerDay,
  onQuickComplete,
}: AlertsCenterCardProps) {
  const alertItems = items.filter(
    (entry) => entry.status === 'overdue' || entry.status === 'upcoming',
  );
  const visibleAlerts = alertItems.slice(0, 5);

  return (
    <Card elevated className="space-y-4">
      <CardHeader
        eyebrow="Telemetria de Revisões"
        title="Central de alertas antecipados"
        subtitle={
          alertItems.length > 0
            ? `${alertItems.length} ${alertItems.length === 1 ? 'item precisa' : 'itens precisam'} da sua atenção`
            : 'Nenhuma revisão atrasada ou próxima do prazo'
        }
        icon={
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
              summary.overdue > 0
                ? 'border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] text-[var(--status-overdue-text)]'
                : summary.upcoming > 0
                  ? 'border-[var(--status-upcoming-border)] bg-[var(--status-upcoming-bg)] text-[var(--status-upcoming-text)]'
                  : 'border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] text-[var(--status-ok-text)]'
            }`}
          >
            {summary.overdue > 0 ? (
              <AlertTriangle className="h-4 w-4" />
            ) : summary.upcoming > 0 ? (
              <BellRing className="h-4 w-4" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
          </div>
        }
        action={
          <Link
            to="/revisoes"
            className="group inline-flex items-center gap-1 rounded-lg border border-line bg-surface-subtle px-2.5 py-1.5 font-mono-tech text-[10.5px] font-medium text-ink-secondary hover:text-ink hover:border-line-strong active:scale-95 transition-all duration-150"
          >
            <span>Ver plano</span>
            <ChevronRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        }
      />

      {/* Banner resumido de prioridade */}
      {summary.overdue > 0 ? (
        <div
          role="status"
          className="rounded-xl border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3.5 py-3 text-xs font-medium text-[var(--status-overdue-text)] flex items-center justify-between gap-2"
        >
          <span>
            Você tem <strong>{summary.overdue}</strong>{' '}
            {summary.overdue === 1 ? 'item atrasado' : 'itens atrasados'} —
            priorize o agendamento para evitar desgaste maior.
          </span>
        </div>
      ) : summary.upcoming > 0 ? (
        <div
          role="status"
          className="rounded-xl border border-[var(--status-upcoming-border)] bg-[var(--status-upcoming-bg)] px-3.5 py-3 text-xs font-medium text-[var(--status-upcoming-text)]"
        >
          <strong>{summary.upcoming}</strong>{' '}
          {summary.upcoming === 1
            ? 'item está se aproximando'
            : 'itens estão se aproximando'}{' '}
          do prazo. Bom momento para pesquisar orçamento com calma.
        </div>
      ) : (
        <div
          role="status"
          className="rounded-xl border border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] px-3.5 py-3 text-xs font-medium text-[var(--status-ok-text)] flex items-center gap-2.5"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            Tudo em dia com o seu veículo! Avisaremos com antecedência quando
            alguma revisão ou documento se aproximar.
          </span>
        </div>
      )}

      {/* Lista de alertas acionáveis */}
      {visibleAlerts.length > 0 ? (
        <div className="divide-y divide-line rounded-xl border border-line bg-surface-subtle/35 overflow-hidden">
          {visibleAlerts.map((entry, index) => (
            <div
              key={entry.item.id}
              style={{ '--item-index': index } as CSSProperties}
              className="revisa-checklist-pop p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-subtle/75 transition-colors duration-150"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm font-semibold text-ink truncate">
                    {entry.item.title}
                  </span>
                  <StatusBadge tone={entry.status} />
                </div>
                <div className="flex items-center gap-1.5 font-mono-tech text-[11px] text-ink-secondary">
                  <Clock className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                  <span>
                    {buildAlertReasonText(entry, projectedKm, kmPerDay)}
                  </span>
                </div>
              </div>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => onQuickComplete(entry)}
                leftIcon={<CheckCircle2 className="h-3.5 w-3.5 text-brand" />}
              >
                {entry.item.kind === 'document' ? 'Renovar' : 'Concluir'}
              </Button>
            </div>
          ))}
        </div>
      ) : null}

      {alertItems.length > visibleAlerts.length ? (
        <div className="pt-1">
          <Link
            to="/revisoes?filtro=overdue"
            className="font-mono-tech text-[11px] font-medium text-brand hover:underline"
          >
            Ver todos os {alertItems.length} alertas no plano de revisões →
          </Link>
        </div>
      ) : null}
    </Card>
  );
}
