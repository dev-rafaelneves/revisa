import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Check, Gauge, Loader2, Sparkles } from 'lucide-react';
import { formatIsoDate } from '../../domain/dateUtils';
import type { OdometerProjection } from '../../domain/odometerEngine';
import type { Vehicle } from '../../domain/types';
import {
  addOdometerReading,
  updateVehicle,
} from '../../services/firestoreRepo';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';

interface QuickOdometerModalProps {
  open: boolean;
  onClose: () => void;
  uid: string;
  vehicle: Vehicle;
  projection: OdometerProjection;
  onUpdated: () => Promise<void>;
}

const INCREMENT_CHIPS = [100, 500, 1000];

export function QuickOdometerModal({
  open,
  onClose,
  uid,
  vehicle,
  projection,
  onUpdated,
}: QuickOdometerModalProps) {
  const [kmInput, setKmInput] = useState(String(projection.projectedKm));
  const [dateInput, setDateInput] = useState(() => formatIsoDate(new Date()));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kmFlash, setKmFlash] = useState(false);
  const [isShaking, setIsShaking] = useState(false);

  useEffect(() => {
    if (!open) return;
    setKmInput(
      String(
        projection.isProjected ? projection.projectedKm : projection.realKm,
      ),
    );
    setDateInput(formatIsoDate(new Date()));
    setError(null);
    setKmFlash(false);
    setIsShaking(false);
  }, [open, projection.isProjected, projection.projectedKm, projection.realKm]);

  function triggerKmFlash() {
    setKmFlash(false);
    if (
      typeof window !== 'undefined' &&
      typeof window.requestAnimationFrame === 'function'
    ) {
      window.requestAnimationFrame(() => setKmFlash(true));
    } else {
      setKmFlash(true);
    }
  }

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

  function applyIncrement(delta: number) {
    const current = Math.max(0, Math.round(Number(kmInput) || projection.realKm));
    setKmInput(String(current + delta));
    setError(null);
    triggerKmFlash();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const parsed = Math.round(Number(kmInput));
    if (kmInput.trim() === '' || !Number.isFinite(parsed) || parsed < 0) {
      setError('Informe uma quilometragem válida (número ≥ 0).');
      triggerShake();
      return;
    }

    setSaving(true);
    try {
      const readingDate = dateInput || formatIsoDate(new Date());
      await Promise.all([
        updateVehicle(uid, vehicle.id, {
          currentOdometerKm: parsed,
          lastOdometerDate: readingDate,
        }),
        addOdometerReading(uid, {
          vehicleId: vehicle.id,
          odometerKm: parsed,
          date: readingDate,
          source: 'manual',
        }),
      ]);
      await onUpdated();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível atualizar o odômetro.',
      );
      triggerShake();
    } finally {
      setSaving(false);
    }
  }

  const parsedPreview = Math.round(Number(kmInput));
  const isLowerThanReal =
    Number.isFinite(parsedPreview) && parsedPreview < projection.realKm;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Atualizar odômetro"
      subtitle={`${vehicle.brand} ${vehicle.model} • Última leitura: ${projection.realKm.toLocaleString('pt-BR')} km`}
      maxWidthClass="max-w-md"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="quick-odometer-form"
            variant="primary"
            size="sm"
            disabled={saving}
            leftIcon={
              saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )
            }
          >
            {saving ? 'Salvando...' : 'Salvar odômetro'}
          </Button>
        </div>
      }
    >
      <form
        id="quick-odometer-form"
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

        {projection.isProjected ? (
          <button
            type="button"
            onClick={() => {
              setKmInput(String(projection.projectedKm));
              setError(null);
              triggerKmFlash();
            }}
            className="w-full rounded-xl border border-brand/30 bg-brand-soft px-3.5 py-2.5 text-left text-xs text-brand-soft-text flex items-center justify-between gap-2 hover:opacity-95 active:scale-[0.985] transition-all duration-150 cursor-pointer"
          >
            <span className="flex items-center gap-2 font-medium">
              <Sparkles className="h-3.5 w-3.5 text-brand shrink-0" />
              <span>
                Estimativa atual (~
                {projection.estimatedMonthlyKm.toLocaleString('pt-BR')} km/mês):
              </span>
            </span>
            <strong className="font-mono-tech font-semibold shrink-0 tabular-nums">
              {projection.projectedKm.toLocaleString('pt-BR')} km
            </strong>
          </button>
        ) : null}

        <Input
          id="quick-odo-km"
          label="Quilometragem atual no painel (km) *"
          type="number"
          inputMode="numeric"
          min={0}
          required
          autoFocus
          value={kmInput}
          onAnimationEnd={() => setKmFlash(false)}
          onChange={(e) => {
            setKmInput(e.target.value);
            if (error) setError(null);
          }}
          leftIcon={<Gauge className="h-4 w-4" />}
          rightSlot={
            <span className="pointer-events-none pr-1.5 font-mono-tech text-xs font-semibold text-ink-muted">
              km
            </span>
          }
          className={`font-mono-tech text-lg font-bold ${
            kmFlash ? 'revisa-value-flash' : ''
          }`}
        />

        {/* Botões rápidos de incremento */}
        <div className="grid grid-cols-3 gap-2">
          {INCREMENT_CHIPS.map((delta) => (
            <button
              key={delta}
              type="button"
              onClick={() => applyIncrement(delta)}
              className="rounded-xl border border-line bg-surface-subtle px-3 py-2 font-mono-tech text-xs font-semibold text-ink-secondary hover:text-ink hover:border-brand/60 hover:-translate-y-0.5 active:scale-95 transition-all duration-150 cursor-pointer"
            >
              +{delta.toLocaleString('pt-BR')} km
            </button>
          ))}
        </div>

        {isLowerThanReal ? (
          <div className="revisa-alert-reveal rounded-xl border border-[var(--status-upcoming-border)] bg-[var(--status-upcoming-bg)] p-2.5 text-[11px] text-[var(--status-upcoming-text)]">
            Atenção: o valor digitado ({parsedPreview.toLocaleString('pt-BR')}{' '}
            km) é menor que a última leitura registrada (
            {projection.realKm.toLocaleString('pt-BR')} km). Confirme apenas se
            estiver corrigindo um erro de digitação.
          </div>
        ) : null}

        <Input
          id="quick-odo-date"
          label="Data da leitura"
          type="date"
          value={dateInput}
          onChange={(e) => setDateInput(e.target.value)}
          className="font-mono-tech"
        />
      </form>
    </Modal>
  );
}
