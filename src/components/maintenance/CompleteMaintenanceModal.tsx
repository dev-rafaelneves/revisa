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
  HardDrive,
  Loader2,
  Receipt,
  X,
} from 'lucide-react';
import { formatIsoDate } from '../../domain/dateUtils';
import { recalculateItemAfterCompletion } from '../../domain/maintenanceEngine';
import type {
  DriveFileRef,
  ExpenseCategory,
  MaintenanceItem,
  OwnerSettings,
  Vehicle,
} from '../../domain/types';
import {
  addOdometerReading,
  createExpense,
  createMaintenanceLog,
  saveOwnerSettings,
  updateMaintenanceItem,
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

const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;

function inferExpenseCategory(item: MaintenanceItem): ExpenseCategory {
  if (item.kind !== 'document') return 'manutencao';
  const lower = item.title.toLowerCase();
  if (lower.includes('seguro')) return 'seguro';
  if (lower.includes('ipva')) return 'ipva';
  if (lower.includes('licenc') || lower.includes('crlv')) {
    return 'licenciamento';
  }
  return 'outros';
}

interface CompleteMaintenanceModalProps {
  open: boolean;
  onClose: () => void;
  uid: string;
  vehicle: Vehicle;
  settings: OwnerSettings;
  item: MaintenanceItem | null;
  suggestedOdometerKm: number;
  onCompleted: () => Promise<void>;
}

export function CompleteMaintenanceModal({
  open,
  onClose,
  uid,
  vehicle,
  settings,
  item,
  suggestedOdometerKm,
  onCompleted,
}: CompleteMaintenanceModalProps) {
  const [doneDate, setDoneDate] = useState(() => formatIsoDate(new Date()));
  const [doneKmInput, setDoneKmInput] = useState(String(suggestedOdometerKm));
  const [overrideNextDate, setOverrideNextDate] = useState('');
  const [workshop, setWorkshop] = useState('');
  const [notes, setNotes] = useState('');
  const [costInput, setCostInput] = useState('');
  const [registerExpense, setRegisterExpense] = useState(true);
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [driveConnectedNow, setDriveConnectedNow] = useState(() =>
    Boolean(getCachedDriveSession()),
  );
  const [activeFolders, setActiveFolders] = useState(settings.driveFolderIds);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [previewFlash, setPreviewFlash] = useState(false);
  const prevPreviewKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open || !item) return;
    setDoneDate(formatIsoDate(new Date()));
    setDoneKmInput(String(Math.max(vehicle.currentOdometerKm, suggestedOdometerKm)));
    setOverrideNextDate('');
    setWorkshop('');
    setNotes('');
    setCostInput('');
    setRegisterExpense(true);
    setAttachmentFile(null);
    setDriveConnectedNow(Boolean(getCachedDriveSession()));
    setActiveFolders(settings.driveFolderIds);
    setError(null);
    setIsDraggingFile(false);
    setIsShaking(false);
    setPreviewFlash(false);
    prevPreviewKeyRef.current = null;
  }, [open, item, vehicle.currentOdometerKm, suggestedOdometerKm, settings.driveFolderIds]);

  const parsedKm = Math.max(0, Math.round(Number(doneKmInput) || 0));
  const parsedCost = Number(costInput.replace(',', '.'));
  const hasValidCost =
    costInput.trim() !== '' && Number.isFinite(parsedCost) && parsedCost > 0;

  const previewNext = useMemo(() => {
    if (!item || !doneDate) return null;
    try {
      return recalculateItemAfterCompletion(item, {
        doneKm: parsedKm,
        doneDate,
        overrideNextDueDate: overrideNextDate || undefined,
      });
    } catch {
      return null;
    }
  }, [item, parsedKm, doneDate, overrideNextDate]);

  const previewKey = previewNext
    ? `${previewNext.nextDueKm ?? ''}|${previewNext.nextDueDate ?? ''}`
    : null;

  useEffect(() => {
    if (!open || !previewKey) return;
    if (
      prevPreviewKeyRef.current !== null &&
      prevPreviewKeyRef.current !== previewKey
    ) {
      setPreviewFlash(true);
    }
    prevPreviewKeyRef.current = previewKey;
  }, [open, previewKey]);

  if (!item) return null;
  const targetItem = item;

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

  function applyAttachmentFile(file: File | null) {
    setError(null);
    if (!file) {
      setAttachmentFile(null);
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setError('O comprovante/NF deve ter no máximo 15 MB.');
      triggerShake();
      return;
    }
    setAttachmentFile(file);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    applyAttachmentFile(e.target.files?.[0] ?? null);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!isDraggingFile) setIsDraggingFile(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDraggingFile(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDraggingFile(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    if (file) {
      applyAttachmentFile(file);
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

    if (!doneDate) {
      setError('Informe a data de conclusão.');
      triggerShake();
      return;
    }
    if (doneKmInput.trim() === '' || !Number.isFinite(Number(doneKmInput)) || Number(doneKmInput) < 0) {
      setError('Informe o odômetro válido (km ≥ 0).');
      triggerShake();
      return;
    }

    setSaving(true);
    try {
      const attachments: DriveFileRef[] = [];
      if (attachmentFile) {
        const session = getCachedDriveSession();
        if (!session || !activeFolders?.receipts) {
          throw new Error(
            'Conecte sua conta do Google Drive antes de enviar a Nota Fiscal (ou remova o anexo para salvar sem NF).',
          );
        }
        const uploaded = await uploadFileToDrive({
          accessToken: session.accessToken,
          file: attachmentFile,
          fileName: `${doneDate}-${targetItem.title}-${attachmentFile.name}`,
          target: 'receipts',
          folders: activeFolders,
        });
        attachments.push(uploaded);
      }

      let expenseId: string | undefined;
      if (registerExpense && hasValidCost) {
        const createdExpense = await createExpense(uid, {
          vehicleId: vehicle.id,
          date: doneDate,
          category: inferExpenseCategory(targetItem),
          amount: Math.round(parsedCost * 100) / 100,
          odometerKm: parsedKm,
          description: workshop.trim()
            ? `${targetItem.title} — ${workshop.trim()}`
            : targetItem.title,
          attachments,
        });
        expenseId = createdExpense.id;
      }

      const log = await createMaintenanceLog(uid, {
        vehicleId: vehicle.id,
        itemId: targetItem.id,
        itemTitle: targetItem.title,
        date: doneDate,
        odometerKm: parsedKm,
        cost: hasValidCost ? Math.round(parsedCost * 100) / 100 : undefined,
        workshop: workshop.trim() || undefined,
        notes: notes.trim() || undefined,
        expenseId,
        attachments,
      });

      const recalculated = recalculateItemAfterCompletion(targetItem, {
        doneKm: parsedKm,
        doneDate,
        overrideNextDueDate: overrideNextDate || undefined,
      });

      await updateMaintenanceItem(uid, targetItem.id, recalculated);

      // Atualiza odômetro do veículo se a revisão trouxe leitura mais alta
      if (parsedKm > vehicle.currentOdometerKm) {
        await Promise.all([
          updateVehicle(uid, vehicle.id, {
            currentOdometerKm: parsedKm,
            lastOdometerDate: doneDate,
          }),
          addOdometerReading(uid, {
            vehicleId: vehicle.id,
            odometerKm: parsedKm,
            date: doneDate,
            source: 'maintenance',
            referenceId: log.id,
          }),
        ]);
      }

      await onCompleted();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao registrar conclusão da revisão.',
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
        targetItem.kind === 'document'
          ? 'Registrar renovação'
          : 'Concluir revisão'
      }
      subtitle={targetItem.title}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="complete-maintenance-form"
            variant="primary"
            size="sm"
            disabled={saving}
            leftIcon={
              saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )
            }
          >
            {saving ? 'Salvando...' : 'Confirmar conclusão'}
          </Button>
        </div>
      }
    >
      <form
        id="complete-maintenance-form"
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="complete-date"
              className="block text-xs font-semibold text-ink-secondary"
            >
              Data da conclusão *
            </label>
            <input
              id="complete-date"
              type="date"
              required
              value={doneDate}
              onChange={(e) => setDoneDate(e.target.value)}
              className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="complete-km"
              className="block text-xs font-semibold text-ink-secondary"
            >
              Odômetro atual (km) *
            </label>
            <input
              id="complete-km"
              type="number"
              inputMode="numeric"
              min={0}
              required
              value={doneKmInput}
              onChange={(e) => setDoneKmInput(e.target.value)}
              className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm font-semibold tabular-nums text-ink focus:outline-none focus:border-brand"
            />
          </div>
        </div>

        {/* Preview do recálculo automático com flash tátil */}
        {previewNext ? (
          <div
            onAnimationEnd={() => setPreviewFlash(false)}
            className={`rounded-xl border border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] p-3 space-y-1 transition-all duration-200 ${
              previewFlash ? 'revisa-value-flash' : ''
            }`}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--status-ok-text)]">
              Próximo ciclo recalculado automaticamente
            </div>
            <div className="text-xs font-semibold text-ink tabular-nums">
              {previewNext.nextDueKm !== undefined
                ? `${previewNext.nextDueKm.toLocaleString('pt-BR')} km`
                : null}
              {previewNext.nextDueKm !== undefined && previewNext.nextDueDate
                ? ' ou '
                : null}
              {previewNext.nextDueDate ?? 'Sem data definida'}
            </div>
          </div>
        ) : null}

        {/* Override opcional de próxima data (útil para IPVA / Seguro / CNH) */}
        <div className="space-y-1">
          <label
            htmlFor="complete-next-date-override"
            className="block text-xs font-semibold text-ink-secondary"
          >
            Ajustar próxima data manualmente (opcional)
          </label>
          <input
            id="complete-next-date-override"
            type="date"
            value={overrideNextDate}
            onChange={(e) => setOverrideNextDate(e.target.value)}
            className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
          />
        </div>

        {/* Gasto vinculado */}
        <div className="rounded-xl border border-line bg-surface-subtle/60 p-3.5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="complete-cost"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Valor pago (R$, opcional)
              </label>
              <input
                id="complete-cost"
                type="number"
                inputMode="decimal"
                step="0.01"
                min={0}
                value={costInput}
                onChange={(e) => setCostInput(e.target.value)}
                placeholder="Ex: 380.00"
                className="w-full h-10 rounded-xl border border-line bg-surface px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="complete-workshop"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Oficina / Seguradora (opcional)
              </label>
              <input
                id="complete-workshop"
                type="text"
                value={workshop}
                onChange={(e) => setWorkshop(e.target.value)}
                placeholder="Ex: Oficina AutoTech"
                className="w-full h-10 rounded-xl border border-line bg-surface px-3 text-sm text-ink focus:outline-none focus:border-brand"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs font-medium text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={registerExpense}
              onChange={(e) => setRegisterExpense(e.target.checked)}
              className="h-4 w-4 rounded border-line accent-[var(--brand-primary)] cursor-pointer"
            />
            <Receipt className="h-3.5 w-3.5 text-brand shrink-0" />
            <span>Lançar automaticamente este valor no Controle de Gastos</span>
          </label>
        </div>

        {/* Anexo de NF / Comprovante no Google Drive com Drag & Drop */}
        <div
          onDragEnter={handleDragOver}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`rounded-xl border border-dashed p-3.5 space-y-2.5 transition-all duration-200 ${
            isDraggingFile
              ? 'border-brand bg-brand-soft/70 scale-[1.01] shadow-xs'
              : attachmentFile
                ? 'border-[var(--status-ok-border)] bg-[var(--status-ok-bg)]/60'
                : 'border-line bg-surface-subtle hover:border-brand/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                key={attachmentFile ? 'nf-ok' : 'nf-idle'}
                className={`mt-0.5 inline-flex shrink-0 revisa-icon-swap ${
                  attachmentFile ? 'text-[var(--status-ok-text)]' : 'text-brand'
                }`}
              >
                {attachmentFile ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <FileUp className="h-4 w-4" />
                )}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink truncate">
                  {isDraggingFile
                    ? 'Solte a Nota Fiscal ou comprovante aqui'
                    : attachmentFile
                      ? attachmentFile.name
                      : 'Anexar ou arrastar NF / Comprovante (Google Drive)'}
                </div>
                <p className="text-[11px] text-ink-secondary">
                  {attachmentFile ? (
                    <span className="font-mono-tech text-[var(--status-ok-text)]">
                      Pronto para envio • {formatFileSize(attachmentFile.size)}
                    </span>
                  ) : (
                    'Salvo em Revisa/Comprovantes/ para valorizar o histórico do veículo.'
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {attachmentFile ? (
                <button
                  type="button"
                  aria-label="Remover comprovante anexado"
                  onClick={() => setAttachmentFile(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-ink-muted hover:text-ink hover:border-line-strong active:scale-90 transition-all cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
              <label className="inline-flex items-center justify-center h-8 px-3 rounded-lg border border-line bg-surface text-xs font-semibold text-ink hover:bg-canvas active:scale-95 transition-all cursor-pointer shrink-0">
                <span>{attachmentFile ? 'Trocar' : 'Anexar'}</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          {attachmentFile && (!driveConnectedNow || !activeFolders?.receipts) ? (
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

        <div className="space-y-1">
          <label
            htmlFor="complete-notes"
            className="block text-xs font-semibold text-ink-secondary"
          >
            Observações (opcional)
          </label>
          <textarea
            id="complete-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Marca do óleo/peças usadas, garantia, detalhes do serviço..."
            className="w-full rounded-xl border border-line bg-surface-subtle p-3 text-sm text-ink focus:outline-none focus:border-brand resize-none"
          />
        </div>
      </form>
    </Modal>
  );
}
