import { useEffect, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  FileUp,
  HardDrive,
  Loader2,
  Sparkles,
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

  useEffect(() => {
    if (!open) return;
    setPdfFile(null);
    setInlineKey('');
    setApplyMode('merge');
    setModelUsed(null);
    setExtracted([]);
    setError(null);
  }, [open]);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0] ?? null;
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
            className="rounded-xl border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] p-3 text-xs font-medium text-[var(--status-overdue-text)] flex items-start gap-2"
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

        {/* Upload de PDF local */}
        <div className="rounded-xl border border-dashed border-line bg-surface-subtle p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <FileUp className="h-4 w-4 text-ai shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink truncate">
                  {pdfFile
                    ? pdfFile.name
                    : 'Selecione o PDF do manual do proprietário'}
                </div>
                <p className="text-[11px] text-ink-secondary">
                  Até 15 MB • O Gemini lê a tabela de revisões oficiais e gera o
                  cronograma.
                </p>
              </div>
            </div>
            <label className="inline-flex items-center justify-center h-9 px-3 rounded-xl border border-line bg-surface text-xs font-semibold text-ink hover:bg-canvas cursor-pointer shrink-0">
              <span>{pdfFile ? 'Trocar PDF' : 'Escolher PDF'}</span>
              <input
                type="file"
                accept="application/pdf"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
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

        {/* Lista extraída para revisão */}
        {extracted.length > 0 ? (
          <div className="space-y-3">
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
                className={`rounded-xl border p-2.5 text-left text-xs transition-colors cursor-pointer ${
                  applyMode === 'merge'
                    ? 'border-brand bg-brand-soft text-brand-soft-text font-semibold'
                    : 'border-line bg-surface-subtle text-ink-secondary'
                }`}
              >
                <div>Adicionar novos itens</div>
                <div className="text-[11px] opacity-80 font-normal mt-0.5">
                  Mantém seu plano atual e adiciona o que for novo.
                </div>
              </button>
              <button
                type="button"
                onClick={() => setApplyMode('replace_preventive')}
                className={`rounded-xl border p-2.5 text-left text-xs transition-colors cursor-pointer ${
                  applyMode === 'replace_preventive'
                    ? 'border-brand bg-brand-soft text-brand-soft-text font-semibold'
                    : 'border-line bg-surface-subtle text-ink-secondary'
                }`}
              >
                <div>Substituir preventivas</div>
                <div className="text-[11px] opacity-80 font-normal mt-0.5">
                  Troca revisões antigas e preserva Seguro/IPVA/CRLV/CNH.
                </div>
              </button>
            </div>

            <div className="divide-y divide-line rounded-xl border border-line bg-surface max-h-60 overflow-y-auto px-3">
              {extracted.map((entry) => (
                <label
                  key={entry.id}
                  className="py-2.5 flex items-start gap-2.5 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={entry.selected}
                    onChange={() => toggleItem(entry.id)}
                    className="mt-1 h-4 w-4 rounded border-line accent-[var(--brand-primary)]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-ink">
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
