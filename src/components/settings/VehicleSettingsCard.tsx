import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CarFront,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  Pencil,
  Save,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type {
  FuelType,
  MaintenanceItem,
  OwnerSettings,
  TransmissionType,
  Vehicle,
} from '../../domain/types';
import {
  FUEL_TYPE_OPTIONS,
  TRANSMISSION_OPTIONS,
} from '../../pages/onboardingHelpers';
import { updateVehicle } from '../../services/firestoreRepo';
import { ManualPdfImportModal } from '../maintenance/ManualPdfImportModal';
import { Button } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { Modal } from '../ui/Modal';

interface VehicleSettingsCardProps {
  uid?: string | null;
  vehicle: Vehicle | null;
  maintenanceItems: MaintenanceItem[];
  settings: OwnerSettings;
  onUpdated: () => Promise<void>;
}

export function VehicleSettingsCard({
  uid,
  vehicle,
  maintenanceItems,
  settings,
  onUpdated,
}: VehicleSettingsCardProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);

  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');
  const [fuelType, setFuelType] = useState<FuelType>('flex');
  const [transmission, setTransmission] = useState<TransmissionType | ''>('');
  const [plate, setPlate] = useState('');
  const [nickname, setNickname] = useState('');
  const [monthlyKm, setMonthlyKm] = useState('1000');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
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
    if (!editOpen || !vehicle) return;
    setBrand(vehicle.brand);
    setModel(vehicle.model);
    setYear(String(vehicle.year));
    setFuelType(vehicle.fuelType);
    setTransmission(vehicle.transmission ?? '');
    setPlate(vehicle.plate ?? '');
    setNickname(vehicle.nickname ?? '');
    setMonthlyKm(String(vehicle.estimatedMonthlyKm));
    setError(null);
    setIsShaking(false);
  }, [editOpen, vehicle]);

  async function handleSaveVehicle(event: FormEvent) {
    event.preventDefault();
    if (!uid || !vehicle) return;
    setError(null);

    const parsedYear = Number(year);
    const parsedMonthly = Number(monthlyKm);
    if (!brand.trim() || !model.trim()) {
      setError('Informe a marca e o modelo do veículo.');
      triggerShake();
      return;
    }
    if (!Number.isInteger(parsedYear) || parsedYear < 1950 || parsedYear > 2100) {
      setError('Informe um ano válido.');
      triggerShake();
      return;
    }
    if (!Number.isFinite(parsedMonthly) || parsedMonthly <= 0) {
      setError('Informe uma estimativa mensal válida em km/mês.');
      triggerShake();
      return;
    }

    setSaving(true);
    try {
      await updateVehicle(uid, vehicle.id, {
        brand: brand.trim(),
        model: model.trim(),
        year: parsedYear,
        fuelType,
        transmission: transmission || undefined,
        plate: plate.trim().toUpperCase() || undefined,
        nickname: nickname.trim() || undefined,
        estimatedMonthlyKm: Math.round(parsedMonthly),
      });
      await onUpdated();
      setEditOpen(false);
      setSavedBanner('Dados do veículo atualizados com sucesso!');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao atualizar veículo.',
      );
      triggerShake();
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Card elevated className="space-y-4">
        <CardHeader
          eyebrow="Garagem Ativa"
          title="Meu Veículo & Manual"
          subtitle={
            vehicle
              ? `${vehicle.brand} ${vehicle.model} (${vehicle.year}) • ${vehicle.currentOdometerKm.toLocaleString('pt-BR')} km • ${maintenanceItems.length} itens no plano`
              : 'Nenhum veículo configurado ainda — execute o onboarding FIPE'
          }
          icon={
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface-subtle text-brand">
              <CarFront className="h-5 w-5" />
            </div>
          }
          action={
            <Link to={vehicle ? '/onboarding?novo=1' : '/onboarding'}>
              <Button variant="ghost" size="sm">
                {vehicle ? 'Novo onboarding' : 'Configurar carro'}
              </Button>
            </Link>
          }
        />

        {savedBanner ? (
          <div
            role="status"
            className="revisa-alert-reveal rounded-xl border border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-ok-text)] flex items-center gap-2"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedBanner}</span>
          </div>
        ) : null}

        {vehicle ? (
          <div className="space-y-3">
            {vehicle.manualFile ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="h-4 w-4 text-ai shrink-0" />
                  <span className="font-medium text-ink truncate">
                    Manual salvo: {vehicle.manualFile.name}
                  </span>
                </div>
                <a
                  href={vehicle.manualFile.webViewLink}
                  target="_blank"
                  rel="noreferrer"
                  className="group inline-flex items-center gap-1 font-semibold text-brand hover:underline shrink-0"
                >
                  <span>Abrir no Drive</span>
                  <ExternalLink className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </a>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSavedBanner(null);
                  setEditOpen(true);
                }}
                leftIcon={<Pencil className="h-3.5 w-3.5" />}
              >
                Editar dados do veículo
              </Button>
              <Button
                variant="ai"
                size="sm"
                onClick={() => setPdfOpen(true)}
                leftIcon={<Sparkles className="h-3.5 w-3.5" />}
              >
                Manual PDF (IA)
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      {/* Modal de edição do veículo */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Editar dados do veículo"
        subtitle="Atualize informações, placa, apelido ou ritmo mensal estimado."
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setEditOpen(false)}
              disabled={saving}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="edit-vehicle-form"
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
              {saving ? 'Salvando...' : 'Salvar veículo'}
            </Button>
          </div>
        }
      >
        <form
          id="edit-vehicle-form"
          onSubmit={(e) => void handleSaveVehicle(e)}
          onAnimationEnd={() => setIsShaking(false)}
          className={`space-y-3.5 ${isShaking ? 'revisa-shake' : ''}`}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="edit-veh-brand"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Marca *
              </label>
              <input
                id="edit-veh-brand"
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm text-ink focus:outline-none focus:border-brand"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="edit-veh-model"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Modelo *
              </label>
              <input
                id="edit-veh-model"
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm text-ink focus:outline-none focus:border-brand"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="edit-veh-year"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Ano *
              </label>
              <input
                id="edit-veh-year"
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="edit-veh-fuel"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Combustível
              </label>
              <select
                id="edit-veh-fuel"
                value={fuelType}
                onChange={(e) => setFuelType(e.target.value as FuelType)}
                className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-2.5 text-sm text-ink focus:outline-none focus:border-brand"
              >
                {FUEL_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label
                htmlFor="edit-veh-transmission"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Câmbio
              </label>
              <select
                id="edit-veh-transmission"
                value={transmission}
                onChange={(e) =>
                  setTransmission(e.target.value as TransmissionType | '')
                }
                className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-2.5 text-sm text-ink focus:outline-none focus:border-brand"
              >
                <option value="">Não informado</option>
                {TRANSMISSION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="edit-veh-nickname"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Apelido
              </label>
              <input
                id="edit-veh-nickname"
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm text-ink focus:outline-none focus:border-brand"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="edit-veh-plate"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Placa
              </label>
              <input
                id="edit-veh-plate"
                type="text"
                maxLength={8}
                value={plate}
                onChange={(e) => setPlate(e.target.value.toUpperCase())}
                className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm font-mono uppercase text-ink focus:outline-none focus:border-brand"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="edit-veh-monthly"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Média (km/mês) *
              </label>
              <input
                id="edit-veh-monthly"
                type="number"
                min={1}
                value={monthlyKm}
                onChange={(e) => setMonthlyKm(e.target.value)}
                className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
              />
            </div>
          </div>
        </form>
      </Modal>

      {uid && vehicle ? (
        <ManualPdfImportModal
          open={pdfOpen}
          onClose={() => setPdfOpen(false)}
          uid={uid}
          vehicle={vehicle}
          settings={settings}
          existingItems={maintenanceItems}
          onImported={onUpdated}
        />
      ) : null}
    </>
  );
}
