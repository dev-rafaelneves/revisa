import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, Save } from 'lucide-react';
import { addMonthsSafe, formatIsoDate } from '../../domain/dateUtils';
import { computeNextMilestoneKm } from '../../domain/defaultPlanTemplate';
import type {
  MaintenanceCategory,
  MaintenanceItem,
  MaintenanceKind,
  MaintenancePriority,
} from '../../domain/types';
import {
  createMaintenanceItem,
  updateMaintenanceItem,
} from '../../services/firestoreRepo';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

const CATEGORY_OPTIONS: Array<{ value: MaintenanceCategory; label: string }> = [
  { value: 'motor', label: 'Motor' },
  { value: 'freios', label: 'Freios' },
  { value: 'pneus', label: 'Pneus' },
  { value: 'fluidos', label: 'Fluidos' },
  { value: 'eletrica', label: 'Elétrica' },
  { value: 'suspensao', label: 'Suspensão' },
  { value: 'ar', label: 'Ar-condicionado' },
  { value: 'documento', label: 'Documento' },
  { value: 'outros', label: 'Outros' },
];

const PRIORITY_OPTIONS: Array<{ value: MaintenancePriority; label: string }> = [
  { value: 'critical', label: 'Crítica' },
  { value: 'recommended', label: 'Recomendada' },
  { value: 'optional', label: 'Opcional' },
];

interface MaintenanceItemFormModalProps {
  open: boolean;
  onClose: () => void;
  uid: string;
  vehicleId: string;
  currentOdometerKm: number;
  editingItem: MaintenanceItem | null;
  onSaved: () => Promise<void>;
}

export function MaintenanceItemFormModal({
  open,
  onClose,
  uid,
  vehicleId,
  currentOdometerKm,
  editingItem,
  onSaved,
}: MaintenanceItemFormModalProps) {
  const isEditing = Boolean(editingItem);

  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<MaintenanceKind>('preventive');
  const [category, setCategory] = useState<MaintenanceCategory>('motor');
  const [priority, setPriority] = useState<MaintenancePriority>('recommended');
  const [intervalKm, setIntervalKm] = useState('10000');
  const [intervalMonths, setIntervalMonths] = useState('12');
  const [nextDueKm, setNextDueKm] = useState('');
  const [nextDueDate, setNextDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isShaking, setIsShaking] = useState(false);

  function triggerShake() {
    setIsShaking(false);
    if (
      typeof window !== 'undefined' &&
      typeof window.requestAnimationFrame === 'function'
    ) {
      window.requestAnimationFrame(() => setIsShaking(true));
    } else {
      setIsShaking(true);
    }
  }

  useEffect(() => {
    if (!open) return;
    setError(null);
    setIsShaking(false);
    if (editingItem) {
      setTitle(editingItem.title);
      setKind(editingItem.kind);
      setCategory(editingItem.category);
      setPriority(editingItem.priority);
      setIntervalKm(
        editingItem.intervalKm !== undefined
          ? String(editingItem.intervalKm)
          : '',
      );
      setIntervalMonths(
        editingItem.intervalMonths !== undefined
          ? String(editingItem.intervalMonths)
          : '',
      );
      setNextDueKm(
        editingItem.nextDueKm !== undefined
          ? String(editingItem.nextDueKm)
          : '',
      );
      setNextDueDate(editingItem.nextDueDate ?? '');
      setNotes(editingItem.notes ?? '');
    } else {
      setTitle('');
      setKind('preventive');
      setCategory('motor');
      setPriority('recommended');
      setIntervalKm('10000');
      setIntervalMonths('12');
      setNextDueKm(String(computeNextMilestoneKm(currentOdometerKm, 10000)));
      setNextDueDate(addMonthsSafe(formatIsoDate(new Date()), 12));
      setNotes('');
    }
  }, [open, editingItem, currentOdometerKm]);

  function handleKindChange(nextKind: MaintenanceKind) {
    setKind(nextKind);
    if (nextKind === 'document') {
      setCategory('documento');
      if (!isEditing) {
        setIntervalKm('');
        setNextDueKm('');
      }
    } else if (category === 'documento') {
      setCategory('motor');
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Informe o nome da revisão ou documento.');
      triggerShake();
      return;
    }

    const parsedIntervalKm =
      intervalKm.trim() !== '' && Number(intervalKm) > 0
        ? Math.round(Number(intervalKm))
        : undefined;
    const parsedIntervalMonths =
      intervalMonths.trim() !== '' && Number(intervalMonths) > 0
        ? Math.round(Number(intervalMonths))
        : undefined;
    const parsedNextKm =
      nextDueKm.trim() !== '' && Number(nextDueKm) >= 0
        ? Math.round(Number(nextDueKm))
        : undefined;
    const parsedNextDate = nextDueDate.trim() || undefined;

    if (parsedNextKm === undefined && !parsedNextDate) {
      setError(
        'Defina pelo menos uma próxima quilometragem ou uma próxima data de vencimento.',
      );
      triggerShake();
      return;
    }

    setSaving(true);
    try {
      if (editingItem) {
        await updateMaintenanceItem(uid, editingItem.id, {
          title: title.trim(),
          kind,
          category,
          priority,
          intervalKm: parsedIntervalKm,
          intervalMonths: parsedIntervalMonths,
          nextDueKm: parsedNextKm,
          nextDueDate: parsedNextDate,
          notes: notes.trim() || undefined,
        });
      } else {
        await createMaintenanceItem(uid, {
          vehicleId,
          title: title.trim(),
          kind,
          category,
          priority,
          intervalKm: parsedIntervalKm,
          intervalMonths: parsedIntervalMonths,
          nextDueKm: parsedNextKm,
          nextDueDate: parsedNextDate,
          notes: notes.trim() || undefined,
          source: 'manual',
          isActive: true,
        });
      }

      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao salvar item de revisão.',
      );
      triggerShake();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Editar item do plano' : 'Novo item de manutenção'}
      subtitle="Personalize prazos por quilometragem, data ou ambos."
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="maintenance-item-form"
            variant="primary"
            size="sm"
            disabled={saving}
            leftIcon={
              saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )
            }
          >
            {saving
              ? 'Salvando...'
              : isEditing
                ? 'Salvar alterações'
                : 'Adicionar ao plano'}
          </Button>
        </div>
      }
    >
      <form
        id="maintenance-item-form"
        onSubmit={(e) => void handleSubmit(e)}
        onAnimationEnd={() => setIsShaking(false)}
        className={`space-y-4 ${isShaking ? 'revisa-shake' : ''}`}
        noValidate
      >
        {error ? (
          <div
            role="alert"
            className="revisa-alert-reveal rounded-xl border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] p-3 text-xs font-medium text-[var(--status-overdue-text)] flex items-start gap-2"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="space-y-1">
          <label
            htmlFor="item-title"
            className="block text-xs font-semibold text-ink-secondary"
          >
            Nome do item *
          </label>
          <input
            id="item-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex: Troca de palhetas do limpador"
            className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm text-ink focus:outline-none focus:border-brand"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="item-kind"
              className="block text-xs font-semibold text-ink-secondary"
            >
              Tipo
            </label>
            <select
              id="item-kind"
              value={kind}
              onChange={(e) =>
                handleKindChange(e.target.value as MaintenanceKind)
              }
              className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-2.5 text-sm text-ink focus:outline-none focus:border-brand"
            >
              <option value="preventive">Revisão preventiva</option>
              <option value="document">Documento</option>
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="item-category"
              className="block text-xs font-semibold text-ink-secondary"
            >
              Categoria
            </label>
            <select
              id="item-category"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as MaintenanceCategory)
              }
              className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-2.5 text-sm text-ink focus:outline-none focus:border-brand"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="item-priority"
              className="block text-xs font-semibold text-ink-secondary"
            >
              Prioridade
            </label>
            <select
              id="item-priority"
              value={priority}
              onChange={(e) =>
                setPriority(e.target.value as MaintenancePriority)
              }
              className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-2.5 text-sm text-ink focus:outline-none focus:border-brand"
            >
              {PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="item-interval-km"
              className="block text-xs font-semibold text-ink-secondary"
            >
              Intervalo (km)
            </label>
            <input
              id="item-interval-km"
              type="number"
              min={0}
              value={intervalKm}
              onChange={(e) => setIntervalKm(e.target.value)}
              placeholder="Ex: 10000"
              className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
            />
          </div>
          <div className="space-y-1">
            <label
              htmlFor="item-interval-months"
              className="block text-xs font-semibold text-ink-secondary"
            >
              Intervalo (meses)
            </label>
            <input
              id="item-interval-months"
              type="number"
              min={0}
              value={intervalMonths}
              onChange={(e) => setIntervalMonths(e.target.value)}
              placeholder="Ex: 12"
              className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="item-next-km"
              className="block text-xs font-semibold text-ink-secondary"
            >
              Próxima km prevista
            </label>
            <input
              id="item-next-km"
              type="number"
              min={0}
              value={nextDueKm}
              onChange={(e) => setNextDueKm(e.target.value)}
              placeholder="Ex: 50000"
              className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
            />
          </div>
          <div className="space-y-1">
            <label
              htmlFor="item-next-date"
              className="block text-xs font-semibold text-ink-secondary"
            >
              Próxima data prevista
            </label>
            <input
              id="item-next-date"
              type="date"
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
              className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="item-notes"
            className="block text-xs font-semibold text-ink-secondary"
          >
            Observações (opcional)
          </label>
          <textarea
            id="item-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Especificação recomendada no manual, peças, dicas..."
            className="w-full rounded-xl border border-line bg-surface-subtle p-3 text-sm text-ink focus:outline-none focus:border-brand resize-none"
          />
        </div>
      </form>
    </Modal>
  );
}
