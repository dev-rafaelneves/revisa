import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  Fuel,
  HardDrive,
  Loader2,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { formatIsoDate } from '../../domain/dateUtils';
import { computeNewFuelEntryKmPerLiter } from '../../domain/financeEngine';
import type {
  DriveFileRef,
  Expense,
  ExpenseCategory,
  FuelType,
  OwnerSettings,
  Vehicle,
} from '../../domain/types';
import {
  addOdometerReading,
  createExpense,
  saveOwnerSettings,
  updateExpense,
  updateVehicle,
} from '../../services/firestoreRepo';
import {
  connectGoogleDrive,
  getCachedDriveSession,
  isGoogleDriveConfigured,
  uploadFileToDrive,
} from '../../services/googleDriveService';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { EXPENSE_CATEGORIES } from './expenseMeta';

const MAX_RECEIPT_BYTES = 15 * 1024 * 1024;

const FUEL_OPTIONS: Array<{ value: FuelType; label: string }> = [
  { value: 'gasolina', label: 'Gasolina' },
  { value: 'etanol', label: 'Etanol' },
  { value: 'diesel', label: 'Diesel' },
  { value: 'gnv', label: 'GNV' },
  { value: 'flex', label: 'Flex' },
  { value: 'eletrico', label: 'Recarga elétrica' },
];

function parseDecimal(raw: string): number {
  const normalized = raw.replace(',', '.').trim();
  if (!normalized) return Number.NaN;
  return Number(normalized);
}

interface ExpenseFormModalProps {
  open: boolean;
  onClose: () => void;
  uid: string;
  vehicle: Vehicle;
  settings: OwnerSettings;
  existingExpenses: Expense[];
  editingExpense: Expense | null;
  initialCategory?: ExpenseCategory;
  onSaved: () => Promise<void>;
}

export function ExpenseFormModal({
  open,
  onClose,
  uid,
  vehicle,
  settings,
  existingExpenses,
  editingExpense,
  initialCategory = 'combustivel',
  onSaved,
}: ExpenseFormModalProps) {
  const isEditing = Boolean(editingExpense);

  const [category, setCategory] = useState<ExpenseCategory>(initialCategory);
  const [date, setDate] = useState(() => formatIsoDate(new Date()));
  const [amountInput, setAmountInput] = useState('');
  const [odometerInput, setOdometerInput] = useState('');
  const [description, setDescription] = useState('');

  // Campos dedicados de Abastecimento
  const [fuelType, setFuelType] = useState<FuelType>(
    vehicle.fuelType === 'flex' ? 'gasolina' : vehicle.fuelType,
  );
  const [litersInput, setLitersInput] = useState('');
  const [pricePerLiterInput, setPricePerLiterInput] = useState('');
  const [fullTank, setFullTank] = useState(true);

  // Comprovantes no Google Drive
  const [existingAttachments, setExistingAttachments] = useState<DriveFileRef[]>(
    [],
  );
  const [newReceiptFile, setNewReceiptFile] = useState<File | null>(null);
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [driveConnectedNow, setDriveConnectedNow] = useState(() =>
    Boolean(getCachedDriveSession()),
  );
  const [activeFolders, setActiveFolders] = useState(settings.driveFolderIds);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isShaking, setIsShaking] = useState(false);
  const [isDraggingReceipt, setIsDraggingReceipt] = useState(false);
  const [amountFlash, setAmountFlash] = useState(false);
  const [kmFlash, setKmFlash] = useState(false);
  const prevKmRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNewReceiptFile(null);
    setDriveConnectedNow(Boolean(getCachedDriveSession()));
    setActiveFolders(settings.driveFolderIds);
    setIsShaking(false);
    setIsDraggingReceipt(false);
    setAmountFlash(false);
    setKmFlash(false);
    prevKmRef.current = null;

    if (editingExpense) {
      setCategory(editingExpense.category);
      setDate(editingExpense.date);
      setAmountInput(String(editingExpense.amount));
      setOdometerInput(
        editingExpense.odometerKm !== undefined
          ? String(editingExpense.odometerKm)
          : '',
      );
      setDescription(editingExpense.description ?? '');
      setFuelType(
        editingExpense.fuelDetails?.fuelType ??
          (vehicle.fuelType === 'flex' ? 'gasolina' : vehicle.fuelType),
      );
      setLitersInput(
        editingExpense.fuelDetails
          ? String(editingExpense.fuelDetails.liters)
          : '',
      );
      setPricePerLiterInput(
        editingExpense.fuelDetails
          ? String(editingExpense.fuelDetails.pricePerLiter)
          : '',
      );
      setFullTank(editingExpense.fuelDetails?.fullTank ?? true);
      setExistingAttachments(editingExpense.attachments ?? []);
    } else {
      setCategory(initialCategory);
      setDate(formatIsoDate(new Date()));
      setAmountInput('');
      setOdometerInput(
        initialCategory === 'combustivel'
          ? String(vehicle.currentOdometerKm)
          : '',
      );
      setDescription('');
      setFuelType(vehicle.fuelType === 'flex' ? 'gasolina' : vehicle.fuelType);
      setLitersInput('');
      setPricePerLiterInput('');
      setFullTank(true);
      setExistingAttachments([]);
    }
  }, [
    open,
    editingExpense,
    initialCategory,
    vehicle.currentOdometerKm,
    vehicle.fuelType,
    settings.driveFolderIds,
  ]);

  const isFuel = category === 'combustivel';

  function triggerAmountFlash() {
    setAmountFlash(false);
    if (
      typeof window !== 'undefined' &&
      typeof window.requestAnimationFrame === 'function'
    ) {
      window.requestAnimationFrame(() => setAmountFlash(true));
    } else {
      setAmountFlash(true);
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

  function formatFileSize(bytes: number): string {
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
    }
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  function handleLitersChange(nextVal: string) {
    setLitersInput(nextVal);
    const l = parseDecimal(nextVal);
    const ppl = parseDecimal(pricePerLiterInput);
    if (Number.isFinite(l) && l > 0 && Number.isFinite(ppl) && ppl > 0) {
      setAmountInput((l * ppl).toFixed(2));
      triggerAmountFlash();
    }
  }

  function handlePricePerLiterChange(nextVal: string) {
    setPricePerLiterInput(nextVal);
    const ppl = parseDecimal(nextVal);
    const l = parseDecimal(litersInput);
    if (Number.isFinite(l) && l > 0 && Number.isFinite(ppl) && ppl > 0) {
      setAmountInput((l * ppl).toFixed(2));
      triggerAmountFlash();
    }
  }

  function handleAmountChange(nextVal: string) {
    setAmountInput(nextVal);
    if (!isFuel) return;
    const total = parseDecimal(nextVal);
    const ppl = parseDecimal(pricePerLiterInput);
    const l = parseDecimal(litersInput);
    if (
      Number.isFinite(total) &&
      total > 0 &&
      Number.isFinite(ppl) &&
      ppl > 0 &&
      (!Number.isFinite(l) || l <= 0)
    ) {
      setLitersInput((total / ppl).toFixed(2));
    }
  }

  const otherExpensesForPreview = useMemo(
    () =>
      editingExpense
        ? existingExpenses.filter((e) => e.id !== editingExpense.id)
        : existingExpenses,
    [existingExpenses, editingExpense],
  );

  const previewKmPerLiter = useMemo(() => {
    if (!isFuel || !date) return null;
    const km = Math.round(Number(odometerInput));
    const liters = parseDecimal(litersInput);
    if (!Number.isFinite(km) || km <= 0 || !Number.isFinite(liters) || liters <= 0) {
      return null;
    }
    return computeNewFuelEntryKmPerLiter(otherExpensesForPreview, {
      date,
      odometerKm: km,
      liters,
      fullTank,
    });
  }, [isFuel, date, odometerInput, litersInput, fullTank, otherExpensesForPreview]);

  useEffect(() => {
    if (!open) return;
    if (previewKmPerLiter !== null && prevKmRef.current !== previewKmPerLiter) {
      setKmFlash(true);
    }
    prevKmRef.current = previewKmPerLiter;
  }, [open, previewKmPerLiter]);

  function applyReceiptFile(file: File | null) {
    setError(null);
    if (!file) {
      setNewReceiptFile(null);
      return;
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      setError('O comprovante deve ter no máximo 15 MB.');
      triggerShake();
      return;
    }
    setNewReceiptFile(file);
  }

  function handleReceiptChange(e: ChangeEvent<HTMLInputElement>) {
    applyReceiptFile(e.target.files?.[0] ?? null);
  }

  function handleReceiptDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!isDraggingReceipt) setIsDraggingReceipt(true);
  }

  function handleReceiptDragLeave(event: DragEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDraggingReceipt(false);
    }
  }

  function handleReceiptDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDraggingReceipt(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    if (file) {
      applyReceiptFile(file);
    }
  }

  async function handleQuickConnectDrive() {
    setConnectingDrive(true);
    setError(null);
    try {
      const res = await connectGoogleDrive({ prompt: 'consent' });
      setDriveConnectedNow(true);
      setActiveFolders(res.folders);
      await saveOwnerSettings(uid, {
        driveFolderIds: res.folders,
        driveConnectedEmail: res.email,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível conectar ao Google Drive.',
      );
    } finally {
      setConnectingDrive(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const amount = parseDecimal(amountInput);
    if (!date) {
      setError('Informe a data do lançamento.');
      triggerShake();
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Informe um valor válido maior que R$ 0,00.');
      triggerShake();
      return;
    }

    const parsedKm =
      odometerInput.trim() !== '' ? Math.round(Number(odometerInput)) : undefined;

    if (
      parsedKm !== undefined &&
      (!Number.isFinite(parsedKm) || parsedKm < 0)
    ) {
      setError('Informe um odômetro válido (km ≥ 0).');
      triggerShake();
      return;
    }

    let fuelDetails: Expense['fuelDetails'];
    if (isFuel) {
      const liters = parseDecimal(litersInput);
      const ppl = parseDecimal(pricePerLiterInput);
      if (!Number.isFinite(liters) || liters <= 0) {
        setError('Informe a quantidade de litros abastecidos.');
        triggerShake();
        return;
      }
      if (parsedKm === undefined) {
        setError('Informe o odômetro do abastecimento para calcular o km/L.');
        triggerShake();
        return;
      }
      const computedPpl =
        Number.isFinite(ppl) && ppl > 0
          ? Math.round(ppl * 1000) / 1000
          : Math.round((amount / liters) * 1000) / 1000;

      fuelDetails = {
        liters: Math.round(liters * 100) / 100,
        pricePerLiter: computedPpl,
        fuelType,
        fullTank,
        computedKmPerLiter: previewKmPerLiter ?? undefined,
      };
    }

    setSaving(true);
    try {
      const attachments: DriveFileRef[] = [...existingAttachments];
      if (newReceiptFile) {
        const session = getCachedDriveSession();
        if (!session || !activeFolders?.receipts) {
          throw new Error(
            'Conecte sua conta do Google Drive antes de enviar o comprovante (ou remova o anexo para salvar sem foto/PDF).',
          );
        }
        const uploaded = await uploadFileToDrive({
          accessToken: session.accessToken,
          file: newReceiptFile,
          fileName: `${date}-${category}-${newReceiptFile.name}`,
          target: 'receipts',
          folders: activeFolders,
        });
        attachments.push(uploaded);
      }

      const roundedAmount = Math.round(amount * 100) / 100;
      let savedExpenseId: string;

      if (editingExpense) {
        await updateExpense(uid, editingExpense.id, {
          date,
          category,
          amount: roundedAmount,
          odometerKm: parsedKm,
          description: description.trim() || undefined,
          fuelDetails,
          attachments,
        });
        savedExpenseId = editingExpense.id;
      } else {
        const created = await createExpense(uid, {
          vehicleId: vehicle.id,
          date,
          category,
          amount: roundedAmount,
          odometerKm: parsedKm,
          description: description.trim() || undefined,
          fuelDetails,
          attachments,
        });
        savedExpenseId = created.id;
      }

      // Atualiza automaticamente o odômetro do veículo se a leitura for superior
      if (parsedKm !== undefined && parsedKm > vehicle.currentOdometerKm) {
        await Promise.all([
          updateVehicle(uid, vehicle.id, {
            currentOdometerKm: parsedKm,
            lastOdometerDate: date,
          }),
          addOdometerReading(uid, {
            vehicleId: vehicle.id,
            odometerKm: parsedKm,
            date,
            source: isFuel ? 'fuel' : 'manual',
            referenceId: savedExpenseId,
          }),
        ]);
      }

      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao salvar lançamento.',
      );
      triggerShake();
    } finally {
      setSaving(false);
    }
  }

  const driveConfigured = isGoogleDriveConfigured();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        isEditing
          ? 'Editar lançamento'
          : isFuel
            ? 'Registrar abastecimento'
            : 'Novo gasto do veículo'
      }
      subtitle={`${vehicle.brand} ${vehicle.model} (${vehicle.year})`}
      maxWidthClass="max-w-xl"
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="expense-form"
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
                : 'Salvar lançamento'}
          </Button>
        </div>
      }
    >
      <form
        id="expense-form"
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

        {/* Seletor visual de categorias */}
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-ink-secondary">
            Categoria
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {EXPENSE_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = category === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => {
                    setCategory(cat.value);
                    if (cat.value === 'combustivel' && !odometerInput) {
                      setOdometerInput(String(vehicle.currentOdometerKm));
                    }
                  }}
                  className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-all duration-150 hover:-translate-y-0.5 active:scale-95 cursor-pointer ${
                    active
                      ? 'border-brand bg-brand-soft text-brand-soft-text shadow-xs'
                      : 'border-line bg-surface-subtle text-ink-secondary hover:text-ink hover:border-line-strong'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{cat.shortLabel}</span>
                  </span>
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-brand shrink-0 revisa-pill-pop"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Modo dedicado para Abastecimento */}
        {isFuel ? (
          <div className="revisa-alert-reveal rounded-xl border border-line bg-surface-subtle/60 p-3.5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-brand">
              <Fuel className="h-4 w-4" />
              <span>Dados do abastecimento (cálculo automático de km/L)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="fuel-type"
                  className="block text-xs font-semibold text-ink-secondary"
                >
                  Combustível
                </label>
                <select
                  id="fuel-type"
                  value={fuelType}
                  onChange={(e) => setFuelType(e.target.value as FuelType)}
                  className="w-full h-10 rounded-xl border border-line bg-surface px-2.5 text-sm text-ink focus:outline-none focus:border-brand"
                >
                  {FUEL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="fuel-liters"
                  className="block text-xs font-semibold text-ink-secondary"
                >
                  Litros *
                </label>
                <input
                  id="fuel-liters"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min={0}
                  value={litersInput}
                  onChange={(e) => handleLitersChange(e.target.value)}
                  placeholder="Ex: 42.50"
                  className="w-full h-10 rounded-xl border border-line bg-surface px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="fuel-price-liter"
                  className="block text-xs font-semibold text-ink-secondary"
                >
                  Preço/L (R$)
                </label>
                <input
                  id="fuel-price-liter"
                  type="number"
                  inputMode="decimal"
                  step="0.001"
                  min={0}
                  value={pricePerLiterInput}
                  onChange={(e) => handlePricePerLiterChange(e.target.value)}
                  placeholder="Ex: 5.99"
                  className="w-full h-10 rounded-xl border border-line bg-surface px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-medium text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={fullTank}
                onChange={(e) => setFullTank(e.target.checked)}
                className="h-4 w-4 rounded border-line accent-[var(--brand-primary)] cursor-pointer"
              />
              <span>
                Enchi o tanque completo (usado para fechar a média real em km/L)
              </span>
            </label>

            {previewKmPerLiter !== null ? (
              <div
                onAnimationEnd={() => setKmFlash(false)}
                className={`revisa-alert-reveal rounded-lg border border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] px-3 py-2 text-xs font-semibold text-[var(--status-ok-text)] tabular-nums ${
                  kmFlash ? 'revisa-value-flash' : ''
                }`}
              >
                Consumo calculado deste ciclo:{' '}
                {previewKmPerLiter.toLocaleString('pt-BR', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}{' '}
                km/L
              </div>
            ) : !fullTank ? (
              <div className="text-[11px] text-ink-secondary">
                Abastecimento parcial: os litros serão somados automaticamente
                no próximo tanque cheio.
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Data, Valor Total e Odômetro */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="expense-date"
              className="block text-xs font-semibold text-ink-secondary"
            >
              Data *
            </label>
            <input
              id="expense-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="expense-amount"
              className="block text-xs font-semibold text-ink-secondary"
            >
              Valor total (R$) *
            </label>
            <input
              id="expense-amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min={0}
              required
              value={amountInput}
              onAnimationEnd={() => setAmountFlash(false)}
              onChange={(e) => handleAmountChange(e.target.value)}
              placeholder="Ex: 250.00"
              className={`w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm font-semibold tabular-nums text-ink focus:outline-none focus:border-brand transition-colors ${
                amountFlash ? 'revisa-value-flash' : ''
              }`}
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="expense-odometer"
              className="block text-xs font-semibold text-ink-secondary"
            >
              {isFuel ? 'Odômetro (km) *' : 'Odômetro (km, opcional)'}
            </label>
            <input
              id="expense-odometer"
              type="number"
              inputMode="numeric"
              min={0}
              value={odometerInput}
              onChange={(e) => setOdometerInput(e.target.value)}
              placeholder={String(vehicle.currentOdometerKm)}
              className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="expense-description"
            className="block text-xs font-semibold text-ink-secondary"
          >
            Descrição / Posto / Observação (opcional)
          </label>
          <input
            id="expense-description"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              isFuel
                ? 'Ex: Posto Shell Av. Paulista'
                : 'Ex: Parcela 1/10 Seguro Porto'
            }
            className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm text-ink focus:outline-none focus:border-brand"
          />
        </div>

        {/* Comprovantes no Google Drive com Drag & Drop */}
        <div
          data-testid="expense-receipt-dropzone"
          onDragEnter={handleReceiptDragOver}
          onDragOver={handleReceiptDragOver}
          onDragLeave={handleReceiptDragLeave}
          onDrop={handleReceiptDrop}
          className={`rounded-xl border border-dashed p-3.5 space-y-2.5 transition-all duration-200 ${
            isDraggingReceipt
              ? 'border-brand bg-brand-soft/70 scale-[1.01] shadow-xs'
              : newReceiptFile
                ? 'border-[var(--status-ok-border)] bg-[var(--status-ok-bg)]/55'
                : 'border-line bg-surface-subtle hover:border-brand/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                key={newReceiptFile ? 'rec-ok' : 'rec-idle'}
                className={`mt-0.5 inline-flex shrink-0 revisa-icon-swap ${
                  newReceiptFile ? 'text-[var(--status-ok-text)]' : 'text-brand'
                }`}
              >
                {newReceiptFile ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <FileUp className="h-4 w-4" />
                )}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink truncate">
                  {isDraggingReceipt
                    ? 'Solte o comprovante ou cupom aqui'
                    : newReceiptFile
                      ? newReceiptFile.name
                      : 'Anexar ou arrastar comprovante / cupom (Google Drive)'}
                </div>
                <p className="text-[11px] text-ink-secondary">
                  {newReceiptFile ? (
                    <span className="font-mono-tech text-[var(--status-ok-text)]">
                      Pronto para envio • {formatFileSize(newReceiptFile.size)}
                    </span>
                  ) : (
                    'Enviado diretamente para Revisa/Comprovantes/.'
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {newReceiptFile ? (
                <button
                  type="button"
                  aria-label="Remover comprovante selecionado"
                  onClick={() => setNewReceiptFile(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-ink-muted hover:text-ink hover:border-line-strong active:scale-90 transition-all cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
              <label className="inline-flex items-center justify-center h-8 px-3 rounded-lg border border-line bg-surface text-xs font-semibold text-ink hover:bg-canvas active:scale-95 transition-all cursor-pointer shrink-0">
                <span>{newReceiptFile ? 'Trocar' : 'Anexar'}</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleReceiptChange}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {existingAttachments.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {existingAttachments.map((att) => (
                <span
                  key={att.driveFileId}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] text-ink"
                >
                  <span className="truncate max-w-44">{att.name}</span>
                  <button
                    type="button"
                    aria-label={`Remover anexo ${att.name}`}
                    onClick={() =>
                      setExistingAttachments((prev) =>
                        prev.filter((a) => a.driveFileId !== att.driveFileId),
                      )
                    }
                    className="text-ink-muted hover:text-[var(--status-overdue-text)] cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          {newReceiptFile && (!driveConnectedNow || !activeFolders?.receipts) ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--status-upcoming-border)] bg-[var(--status-upcoming-bg)] px-3 py-2 text-[11px] text-[var(--status-upcoming-text)]">
              <span>
                {driveConfigured
                  ? 'Conecte o Google Drive para subir este comprovante.'
                  : 'Configure VITE_GOOGLE_DRIVE_CLIENT_ID em Ajustes para subir arquivos ao Drive.'}
              </span>
              {driveConfigured ? (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={connectingDrive}
                  onClick={() => void handleQuickConnectDrive()}
                  leftIcon={
                    connectingDrive ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <HardDrive className="h-3 w-3" />
                    )
                  }
                >
                  Conectar Drive
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
