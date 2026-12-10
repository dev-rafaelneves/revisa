import {
  useEffect,
  useState,
  type CSSProperties,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  FileUp,
  HardDrive,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  DriveFileRef,
  MaintenanceItem,
  OwnerSettings,
  Vehicle,
} from '../../domain/types';
import {
  batchCreateMaintenanceItems,
  deleteMaintenanceItem,
  updateVehicle,
  type CreateMaintenanceItemInput,
} from '../../services/firestoreRepo';
import {
  blobToBase64,
  generateMaintenancePlanWithAI,
  getLocalGeminiApiKey,
} from '../../services/geminiService';
import {
  downloadDriveFileAsBase64,
  getCachedDriveSession,
  uploadFileToDrive,
} from '../../services/googleDriveService';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

const MAX_PDF_BYTES = 15 * 1024 * 1024;

interface ExtractedDraft {
  id: string;
  selected: boolean;
  item: CreateMaintenanceItemInput;
}

interface ManualPdfImportModalProps {
  open: boolean;
  onClose: () => void;
  uid: string;
  vehicle: Vehicle;
  settings: OwnerSettings;
  existingItems: MaintenanceItem[];
  onImported: () => Promise<void>;
}

export function ManualPdfImportModal({
  open,
  onClose,
  uid,
  vehicle,
  settings,
  existingItems,
  onImported,
}: ManualPdfImportModalProps) {
  const savedKey = settings.geminiApiKey?.trim() || getLocalGeminiApiKey();

  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [inlineKey, setInlineKey] = useState('');
  const [applyMode, setApplyMode] = useState<'merge' | 'replace_preventive'>(
    'merge',
  );
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modelUsed, setModelUsed] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<ExtractedDraft[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isDraggingPdf, setIsDraggingPdf] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPdfFile(null);
    setInlineKey('');
    setApplyMode('merge');
    setModelUsed(null);
    setExtracted([]);
    setError(null);
    setIsDraggingPdf(false);
  }, [open]);

  function formatPdfSize(bytes: number): string {
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
    }
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  function applyPdfFile(file: File | null) {
    setError(null);
    if (!file) {
      setPdfFile(null);
      return;
    }
    if (
      file.type !== 'application/pdf' &&
      !file.name.toLowerCase().endsWith('.pdf')
    ) {
      setError('Selecione um arquivo PDF (.pdf).');
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setError('O PDF do manual deve ter no máximo 15 MB.');
      return;
    }
    setPdfFile(file);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    applyPdfFile(e.target.files?.[0] ?? null);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!isDraggingPdf) setIsDraggingPdf(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDraggingPdf(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDraggingPdf(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    if (file) {
      applyPdfFile(file);
    }
  }

  async function runExtraction(useSavedDriveManual = false) {
    setError(null);
    const apiKey = (inlineKey.trim() || savedKey).trim();
    if (!apiKey) {
      setError(
        'Cadastre sua chave do Google Gemini em Ajustes ou informe-a abaixo para ler o PDF.',
      );
      return;
    }

    setExtracting(true);
    try {
      let pdfBase64: string;
      if (useSavedDriveManual) {
        if (!vehicle.manualFile?.driveFileId) {
          throw new Error('Nenhum manual salvo no Google Drive encontrado.');
        }
        const session = getCachedDriveSession();
        if (!session) {
          throw new Error(
            'Reconecte sua conta do Google Drive em Ajustes para baixar o manual salvo.',
          );
        }
        pdfBase64 = await downloadDriveFileAsBase64(
          vehicle.manualFile.driveFileId,
          session.accessToken,
        );
      } else {
        if (!pdfFile) {
          throw new Error('Selecione o arquivo PDF do manual primeiro.');
        }
        pdfBase64 = await blobToBase64(pdfFile);
      }

      const result = await generateMaintenancePlanWithAI({
        apiKey,
        vehicleId: vehicle.id,
        brand: vehicle.brand,
        model: vehicle.model,
        year: vehicle.year,
        fuelType: vehicle.fuelType,
        transmission: vehicle.transmission,
        currentOdometerKm: vehicle.currentOdometerKm,
        manualPdfBase64: pdfBase64,
      });

      setModelUsed(result.model);
      setExtracted(
        result.items.map((item, idx) => ({
          id: `pdf-${idx}-${item.title}`,
          selected: true,
          item,
        })),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível extrair revisões do PDF.',
      );
    } finally {
      setExtracting(false);
    }
  }

  function toggleItem(id: string) {
    setExtracted((prev) =>
      prev.map((entry) =>
        entry.id === id ? { ...entry, selected: !entry.selected } : entry,
      ),
    );
  }

  const selectedItems = extracted.filter((e) => e.selected);

  async function handleApplyToPlan() {
    if (selectedItems.length === 0) {
      setError('Selecione ao menos 1 item para aplicar ao plano.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      // Se um novo PDF foi enviado e o Drive está conectado, salva em Revisa/Manuais/
      const driveSession = getCachedDriveSession();
      if (pdfFile && driveSession && settings.driveFolderIds?.manuals) {
        try {
          const uploadedManual: DriveFileRef = await uploadFileToDrive({
            accessToken: driveSession.accessToken,
            file: pdfFile,
            fileName: pdfFile.name,
            mimeType: 'application/pdf',
            target: 'manuals',
            folders: settings.driveFolderIds,
          });
          await updateVehicle(uid, vehicle.id, { manualFile: uploadedManual });
        } catch {
          // Upload ao Drive não bloqueia aplicação das revisões extraídas
        }
      }

      if (applyMode === 'replace_preventive') {
        const preventiveToDelete = existingItems.filter(
          (i) => i.kind === 'preventive',
        );
        await Promise.all(
          preventiveToDelete.map((i) => deleteMaintenanceItem(uid, i.id)),
        );
        await batchCreateMaintenanceItems(
          uid,
          selectedItems.map((e) => e.item),
        );
      } else {
        // Modo mesclar: ignora itens com título idêntico (case-insensitive)
        const existingTitles = new Set(
          existingItems.map((i) => i.title.trim().toLowerCase()),
        );
        const newOnes = selectedItems
          .map((e) => e.item)
          .filter(
            (item) => !existingTitles.has(item.title.trim().toLowerCase()),
          );

        if (newOnes.length > 0) {
          await batchCreateMaintenanceItems(uid, newOnes);
        }
      }

      await onImported();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao atualizar plano de manutenção.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Extrair revisões do PDF do Manual (IA)"
      subtitle={`${vehicle.brand} ${vehicle.model} (${vehicle.year})`}
      maxWidthClass="max-w-xl"
      footer={
        extracted.length > 0 ? (
          <div className="flex items-center justify-between gap-2.5">
            <span className="text-xs text-ink-secondary tabular-nums">
              {selectedItems.length} de {extracted.length} selecionados
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
                disabled={saving}
              >
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={saving || selectedItems.length === 0}
                onClick={() => void handleApplyToPlan()}
                leftIcon={
                  saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )
                }
              >
                {saving ? 'Aplicando...' : 'Aplicar ao meu plano'}
              </Button>
            </div>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="revisa-alert-reveal rounded-xl border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] p-3 text-xs font-medium text-[var(--status-overdue-text)] flex items-start gap-2"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : null}

        {!savedKey ? (
          <div className="space-y-1">
            <label
              htmlFor="pdf-modal-gemini-key"
              className="block text-xs font-semibold text-ink-secondary"
            >
              Chave da API Google Gemini
            </label>
            <input
              id="pdf-modal-gemini-key"
              type="password"
              value={inlineKey}
              onChange={(e) => setInlineKey(e.target.value)}
              placeholder="Cole sua chave (AIzaSy...)"
              className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 font-mono text-xs text-ink placeholder:font-sans focus:outline-none focus:border-ai"
            />
          </div>
        ) : null}

        {/* Upload de PDF local com Drag & Drop + Varredura Neural */}
        <div
          data-testid="manual-pdf-dropzone"
          onDragEnter={handleDragOver}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`relative overflow-hidden rounded-xl border border-dashed p-4 space-y-3 transition-all duration-200 ${
            isDraggingPdf
              ? 'border-ai bg-ai-soft/70 scale-[1.01] shadow-xs'
              : pdfFile
                ? 'border-[var(--status-ok-border)] bg-[var(--status-ok-bg)]/55'
                : 'border-line bg-surface-subtle hover:border-ai/60'
          }`}
        >
          {extracting ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] overflow-hidden bg-ai/15"
            >
              <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-blue-500 to-emerald-400 revisa-scan-shimmer" />
            </div>
          ) : null}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                key={pdfFile ? 'pdf-ready' : 'pdf-empty'}
                className={`mt-0.5 inline-flex shrink-0 revisa-icon-swap ${
                  pdfFile ? 'text-[var(--status-ok-text)]' : 'text-ai'
                }`}
              >
                {pdfFile ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <FileUp className="h-4 w-4" />
                )}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink truncate">
                  {isDraggingPdf
                    ? 'Solte o PDF do manual aqui'
                    : pdfFile
                      ? pdfFile.name
                      : 'Selecione ou arraste o PDF do manual do proprietário'}
                </div>
                <p className="text-[11px] text-ink-secondary">
                  {pdfFile ? (
                    <span className="font-mono-tech text-[var(--status-ok-text)]">
                      PDF pronto • {formatPdfSize(pdfFile.size)}
                    </span>
                  ) : (
                    'Até 15 MB • O Gemini lê a tabela de revisões oficiais e gera o cronograma.'
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {pdfFile ? (
                <button
                  type="button"
                  aria-label="Remover PDF selecionado"
                  onClick={() => setPdfFile(null)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-ink-muted hover:text-ink hover:border-line-strong active:scale-90 transition-all cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
              <label className="inline-flex items-center justify-center h-9 px-3 rounded-xl border border-line bg-surface text-xs font-semibold text-ink hover:bg-canvas active:scale-95 transition-all cursor-pointer shrink-0">
                <span>{pdfFile ? 'Trocar PDF' : 'Escolher PDF'}</span>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="ai"
              size="sm"
              disabled={!pdfFile || extracting || saving}
              onClick={() => void runExtraction(false)}
              leftIcon={
                extracting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )
              }
            >
              {extracting ? 'Lendo manual com IA...' : 'Extrair revisões do PDF'}
            </Button>

            {vehicle.manualFile ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={extracting || saving}
                onClick={() => void runExtraction(true)}
                leftIcon={<HardDrive className="h-3.5 w-3.5" />}
              >
                Reprocessar manual do Drive
              </Button>
            ) : null}
          </div>
        </div>

        {/* Estado neural enquanto Gemini extrai o PDF */}
        {extracting ? (
          <div
            role="status"
            aria-live="polite"
            className="revisa-alert-reveal rounded-xl border border-ai/25 bg-surface-subtle/50 p-3.5 space-y-2.5"
          >
            <div className="flex items-center gap-2 text-xs font-medium text-ai">
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
              <span>Lendo intervalos e especificações do manual com Gemini...</span>
            </div>
            <div className="space-y-2">
              {[0, 1, 2].map((row) => (
                <div
                  key={row}
                  className="rounded-lg border border-line/70 bg-surface/70 p-2.5 space-y-1.5 animate-pulse"
                >
                  <div className="h-3 w-2/5 rounded bg-surface-subtle" />
                  <div className="h-2.5 w-3/5 rounded bg-surface-subtle/80" />
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {/* Lista extraída para revisão */}
        {!extracting && extracted.length > 0 ? (
          <div className="space-y-3 revisa-alert-reveal">
            {modelUsed ? (
              <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--status-ok-text)]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {extracted.length} revisões extraídas com sucesso ({modelUsed})
                </span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setApplyMode('merge')}
                className={`rounded-xl border p-2.5 text-left text-xs transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer ${
                  applyMode === 'merge'
                    ? 'border-brand bg-brand-soft text-brand-soft-text font-semibold shadow-xs'
                    : 'border-line bg-surface-subtle text-ink-secondary hover:border-line-strong'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span>Adicionar novos itens</span>
                  {applyMode === 'merge' ? (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-brand revisa-pill-pop"
                    />
                  ) : null}
                </div>
                <div className="text-[11px] opacity-80 font-normal mt-0.5">
                  Mantém seu plano atual e adiciona o que for novo.
                </div>
              </button>
              <button
                type="button"
                onClick={() => setApplyMode('replace_preventive')}
                className={`rounded-xl border p-2.5 text-left text-xs transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer ${
                  applyMode === 'replace_preventive'
                    ? 'border-brand bg-brand-soft text-brand-soft-text font-semibold shadow-xs'
                    : 'border-line bg-surface-subtle text-ink-secondary hover:border-line-strong'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span>Substituir preventivas</span>
                  {applyMode === 'replace_preventive' ? (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-brand revisa-pill-pop"
                    />
                  ) : null}
                </div>
                <div className="text-[11px] opacity-80 font-normal mt-0.5">
                  Troca revisões antigas e preserva Seguro/IPVA/CRLV/CNH.
                </div>
              </button>
            </div>

            <div className="divide-y divide-line rounded-xl border border-line bg-surface max-h-60 overflow-y-auto px-3">
              {extracted.map((entry, index) => (
                <label
                  key={entry.id}
                  style={
                    { '--item-index': Math.min(index, 10) } as CSSProperties
                  }
                  className={`revisa-checklist-pop py-2.5 flex items-start gap-2.5 cursor-pointer transition-opacity duration-200 ${
                    entry.selected ? '' : 'opacity-55'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={entry.selected}
                    onChange={() => toggleItem(entry.id)}
                    className="mt-1 h-4 w-4 rounded border-line accent-[var(--brand-primary)] transition-transform duration-150 active:scale-90 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-xs font-semibold transition-all duration-200 ${
                        entry.selected
                          ? 'text-ink'
                          : 'line-through text-ink-muted'
                      }`}
                    >
                      {entry.item.title}
                    </div>
                    <div className="text-[11px] text-ink-secondary tabular-nums">
                      {entry.item.intervalKm
                        ? `A cada ${entry.item.intervalKm.toLocaleString('pt-BR')} km`
                        : null}
                      {entry.item.intervalKm && entry.item.intervalMonths
                        ? ' ou '
                        : null}
                      {entry.item.intervalMonths
                        ? `${entry.item.intervalMonths} meses`
                        : null}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
