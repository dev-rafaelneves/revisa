import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CarFront,
  Check,
  CheckCircle2,
  FileUp,
  Gauge,
  Home,
  Loader2,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { useVehicle } from '../context/VehicleContext';
import { formatIsoDate } from '../domain/dateUtils';
import type { DriveFileRef, FuelType, TransmissionType } from '../domain/types';
import {
  getFipeVehicleDetail,
  listFipeBrands,
  listFipeModels,
  listFipeYears,
  type FipeBrand,
  type FipeModel,
  type FipeVehicleDetail,
  type FipeYear,
} from '../services/fipeService';
import {
  addOdometerReading,
  batchCreateMaintenanceItems,
  createVehicle,
  saveOwnerSettings,
} from '../services/firestoreRepo';
import {
  blobToBase64,
  generateMaintenancePlanWithAI,
  getLocalGeminiApiKey,
  saveLocalGeminiApiKey,
} from '../services/geminiService';
import {
  getCachedDriveSession,
  uploadFileToDrive,
} from '../services/googleDriveService';
import {
  FUEL_TYPE_OPTIONS,
  MONTHLY_KM_PRESETS,
  TRANSMISSION_OPTIONS,
  buildDraftPlanFromAiItems,
  buildDraftPlanFromTemplate,
  type DraftPlanItem,
} from './onboardingHelpers';

type WizardStep = 1 | 2 | 3;

const MAX_MANUAL_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

const STEP_META: Array<{ step: WizardStep; title: string; short: string }> = [
  { step: 1, title: 'Seu veículo (FIPE)', short: 'Veículo' },
  { step: 2, title: 'Odômetro e documentos', short: 'Uso & Docs' },
  { step: 3, title: 'Plano de manutenção', short: 'Plano' },
];

export function OnboardingPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const {
    activeVehicle,
    loading: vehicleLoading,
    settings,
    hydrateAfterOnboarding,
  } = useVehicle();
  const allowWithExistingVehicle = searchParams.get('novo') === '1';

  const [step, setStep] = useState<WizardStep>(1);

  // Passo 1 — FIPE / Manual
  const [manualEntryMode, setManualEntryMode] = useState(false);
  const [brands, setBrands] = useState<FipeBrand[]>([]);
  const [models, setModels] = useState<FipeModel[]>([]);
  const [years, setYears] = useState<FipeYear[]>([]);
  const [loadingBrands, setLoadingBrands] = useState(true);
  const [loadingModels, setLoadingModels] = useState(false);
  const [loadingYears, setLoadingYears] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [fipeError, setFipeError] = useState<string | null>(null);

  const [brandSearch, setBrandSearch] = useState('');
  const [modelSearch, setModelSearch] = useState('');
  const [selectedBrandId, setSelectedBrandId] = useState('');
  const [selectedModelId, setSelectedModelId] = useState('');
  const [selectedYearId, setSelectedYearId] = useState('');
  const [fipeDetail, setFipeDetail] = useState<FipeVehicleDetail | null>(null);

  const [brandName, setBrandName] = useState('');
  const [modelName, setModelName] = useState('');
  const [yearValue, setYearValue] = useState(String(new Date().getFullYear()));
  const [fuelType, setFuelType] = useState<FuelType>('flex');
  const [transmission, setTransmission] = useState<TransmissionType | ''>('');
  const [plate, setPlate] = useState('');
  const [nickname, setNickname] = useState('');

  // Passo 2 — Odômetro, Uso Mensal e Documentos
  const [odometerInput, setOdometerInput] = useState('');
  const [monthlyKmInput, setMonthlyKmInput] = useState('1000');
  const [docSeguro, setDocSeguro] = useState('');
  const [docIpva, setDocIpva] = useState('');
  const [docLicenciamento, setDocLicenciamento] = useState('');
  const [docCnh, setDocCnh] = useState('');

  // Passo 3 — Geração do Plano (IA / PDF / Curado)
  const effectiveSavedGeminiKey =
    settings.geminiApiKey?.trim() || getLocalGeminiApiKey();
  const [inlineGeminiKey, setInlineGeminiKey] = useState('');
  const [manualPdfFile, setManualPdfFile] = useState<File | null>(null);
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [planModelUsed, setPlanModelUsed] = useState<string | null>(null);
  const [planOrigin, setPlanOrigin] = useState<
    'ai_fipe' | 'ai_pdf' | 'template' | null
  >(null);
  const [draftPlan, setDraftPlan] = useState<DraftPlanItem[]>([]);
  const [savingAll, setSavingAll] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  // Carrega marcas da FIPE ao abrir
  useEffect(() => {
    let active = true;
    async function loadBrands() {
      setLoadingBrands(true);
      setFipeError(null);
      try {
        const list = await listFipeBrands();
        if (!active) return;
        setBrands(list);
      } catch (err) {
        if (!active) return;
        setFipeError(
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar marcas da FIPE.',
        );
      } finally {
        if (active) setLoadingBrands(false);
      }
    }
    void loadBrands();
    return () => {
      active = false;
    };
  }, []);

  const filteredBrands = useMemo(() => {
    const q = brandSearch.trim().toLowerCase();
    if (!q) return brands;
    return brands.filter((b) => b.nome.toLowerCase().includes(q));
  }, [brands, brandSearch]);

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return models;
    return models.filter((m) => m.nome.toLowerCase().includes(q));
  }, [models, modelSearch]);

  async function handleSelectBrand(brandId: string) {
    setSelectedBrandId(brandId);
    setSelectedModelId('');
    setSelectedYearId('');
    setModels([]);
    setYears([]);
    setFipeDetail(null);
    setModelSearch('');
    setStepError(null);

    const found = brands.find((b) => b.codigo === brandId);
    setBrandName(found?.nome ?? '');
    setModelName('');

    if (!brandId) return;

    setLoadingModels(true);
    setFipeError(null);
    try {
      const list = await listFipeModels(brandId);
      setModels(list);
    } catch (err) {
      setFipeError(
        err instanceof Error
          ? err.message
          : 'Falha ao carregar modelos da FIPE.',
      );
    } finally {
      setLoadingModels(false);
    }
  }

  async function handleSelectModel(modelId: string) {
    setSelectedModelId(modelId);
    setSelectedYearId('');
    setYears([]);
    setFipeDetail(null);
    setStepError(null);

    const found = models.find((m) => String(m.codigo) === modelId);
    setModelName(found?.nome ?? '');

    if (!selectedBrandId || !modelId) return;

    setLoadingYears(true);
    setFipeError(null);
    try {
      const list = await listFipeYears(selectedBrandId, modelId);
      setYears(list);
    } catch (err) {
      setFipeError(
        err instanceof Error ? err.message : 'Falha ao carregar anos da FIPE.',
      );
    } finally {
      setLoadingYears(false);
    }
  }

  async function handleSelectYear(yearId: string) {
    setSelectedYearId(yearId);
    setStepError(null);

    if (!selectedBrandId || !selectedModelId || !yearId) {
      setFipeDetail(null);
      return;
    }

    setLoadingDetail(true);
    setFipeError(null);
    try {
      const detail = await getFipeVehicleDetail(
        selectedBrandId,
        selectedModelId,
        yearId,
      );
      setFipeDetail(detail);
      setBrandName(detail.brand || brandName);
      setModelName(detail.model || modelName);
      setYearValue(String(detail.year));
      setFuelType(detail.fuelType);
      if (detail.transmission) {
        setTransmission(detail.transmission);
      }
    } catch (err) {
      setFipeError(
        err instanceof Error
          ? err.message
          : 'Não foi possível consultar o detalhe FIPE.',
      );
    } finally {
      setLoadingDetail(false);
    }
  }

  function handleNextFromStep1() {
    setStepError(null);
    const parsedYear = Number(yearValue);
    const maxYear = new Date().getFullYear() + 2;

    if (!brandName.trim() || !modelName.trim()) {
      setStepError(
        manualEntryMode
          ? 'Informe a marca e o modelo do seu veículo.'
          : 'Selecione a marca, o modelo e o ano pela Tabela FIPE (ou use preenchimento manual).',
      );
      return;
    }

    if (!Number.isInteger(parsedYear) || parsedYear < 1950 || parsedYear > maxYear) {
      setStepError(`Informe um ano válido entre 1950 e ${maxYear}.`);
      return;
    }

    setStep(2);
  }

  function handleNextFromStep2() {
    setStepError(null);
    const km = Number(odometerInput);
    const monthly = Number(monthlyKmInput);

    if (odometerInput.trim() === '' || !Number.isFinite(km) || km < 0) {
      setStepError('Informe a quilometragem atual do odômetro (número ≥ 0).');
      return;
    }

    if (!Number.isFinite(monthly) || monthly <= 0) {
      setStepError('Informe uma estimativa mensal válida em km/mês.');
      return;
    }

    // Se o usuário ainda não gerou plano, já prepara o plano curado como preview imediato
    if (draftPlan.length === 0) {
      const initialDraft = buildDraftPlanFromTemplate({
        currentOdometerKm: Math.round(km),
        fuelType,
        transmission: transmission || undefined,
        documentDates: {
          seguro: docSeguro || undefined,
          ipva: docIpva || undefined,
          licenciamento: docLicenciamento || undefined,
          cnh: docCnh || undefined,
        },
      });
      setDraftPlan(initialDraft);
      setPlanOrigin('template');
    }

    setStep(3);
  }

  function handleManualPdfChange(e: ChangeEvent<HTMLInputElement>) {
    setStepError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setManualPdfFile(null);
      return;
    }
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setStepError('Selecione um arquivo no formato PDF (.pdf).');
      return;
    }
    if (file.size > MAX_MANUAL_PDF_BYTES) {
      setStepError('O PDF do manual deve ter no máximo 15 MB.');
      return;
    }
    setManualPdfFile(file);
  }

  async function handleGenerateWithAI() {
    setStepError(null);
    const apiKey = (inlineGeminiKey.trim() || effectiveSavedGeminiKey).trim();
    if (!apiKey) {
      setStepError(
        'Cole sua chave gratuita do Google Gemini abaixo ou continue usando o plano curado.',
      );
      return;
    }

    setGeneratingPlan(true);
    try {
      const pdfBase64 = manualPdfFile
        ? await blobToBase64(manualPdfFile)
        : undefined;

      const aiResult = await generateMaintenancePlanWithAI({
        apiKey,
        vehicleId: '__draft__',
        brand: brandName.trim(),
        model: modelName.trim(),
        year: Number(yearValue),
        fuelType,
        transmission: transmission || undefined,
        currentOdometerKm: Math.round(Number(odometerInput) || 0),
        manualPdfBase64: pdfBase64,
      });

      const merged = buildDraftPlanFromAiItems(aiResult.items, {
        seguro: docSeguro || undefined,
        ipva: docIpva || undefined,
        licenciamento: docLicenciamento || undefined,
        cnh: docCnh || undefined,
      });

      setDraftPlan(merged);
      setPlanModelUsed(aiResult.model);
      setPlanOrigin(pdfBase64 ? 'ai_pdf' : 'ai_fipe');

      // Persiste chave caso o usuário tenha digitado inline no onboarding
      if (inlineGeminiKey.trim()) {
        saveLocalGeminiApiKey(inlineGeminiKey.trim());
        if (user?.uid) {
          void saveOwnerSettings(user.uid, {
            geminiApiKey: inlineGeminiKey.trim(),
            preferredGeminiModel: aiResult.model,
          }).catch(() => undefined);
        }
      }
    } catch (err) {
      setStepError(
        err instanceof Error
          ? `${err.message} Você pode tentar novamente ou salvar com o plano preventivo curado.`
          : 'Não foi possível gerar o plano com IA agora.',
      );
    } finally {
      setGeneratingPlan(false);
    }
  }

  function handleUseCuratedTemplate() {
    setStepError(null);
    const items = buildDraftPlanFromTemplate({
      currentOdometerKm: Math.round(Number(odometerInput) || 0),
      fuelType,
      transmission: transmission || undefined,
      documentDates: {
        seguro: docSeguro || undefined,
        ipva: docIpva || undefined,
        licenciamento: docLicenciamento || undefined,
        cnh: docCnh || undefined,
      },
    });
    setDraftPlan(items);
    setPlanModelUsed(null);
    setPlanOrigin('template');
  }

  function toggleDraftItem(draftId: string) {
    setDraftPlan((prev) =>
      prev.map((entry) =>
        entry.draftId === draftId
          ? { ...entry, selected: !entry.selected }
          : entry,
      ),
    );
  }

  const selectedCount = draftPlan.filter((d) => d.selected).length;

  async function handleCompleteOnboarding() {
    if (!user?.uid) {
      setStepError('Sessão expirada. Faça login novamente.');
      return;
    }
    if (selectedCount === 0) {
      setStepError('Selecione ao menos 1 item para criar seu cronograma.');
      return;
    }

    setSavingAll(true);
    setStepError(null);
    try {
      const todayIso = formatIsoDate(new Date());
      const odometerKm = Math.round(Number(odometerInput) || 0);
      const estimatedMonthlyKm = Math.round(Number(monthlyKmInput) || 1000);

      // Se houver PDF do manual e o Google Drive já estiver conectado, sobe em Revisa/Manuais/
      let manualFileRef: DriveFileRef | undefined;
      const driveSession = getCachedDriveSession();
      if (manualPdfFile && driveSession && settings.driveFolderIds?.manuals) {
        try {
          manualFileRef = await uploadFileToDrive({
            accessToken: driveSession.accessToken,
            file: manualPdfFile,
            fileName: manualPdfFile.name,
            mimeType: 'application/pdf',
            target: 'manuals',
            folders: settings.driveFolderIds,
          });
        } catch {
          // Upload ao Drive é opcional no onboarding; não bloqueia o cadastro do carro
        }
      }

      const vehicle = await createVehicle(user.uid, {
        fipeBrandId: selectedBrandId || undefined,
        fipeModelId: selectedModelId || undefined,
        fipeYearId: selectedYearId || undefined,
        brand: brandName.trim(),
        model: modelName.trim(),
        year: Number(yearValue),
        fuelType,
        transmission: transmission || undefined,
        plate: plate.trim().toUpperCase() || undefined,
        nickname: nickname.trim() || undefined,
        currentOdometerKm: odometerKm,
        lastOdometerDate: todayIso,
        estimatedMonthlyKm,
        manualFile: manualFileRef,
        isActive: true,
      });

      const initialReading = await addOdometerReading(user.uid, {
        vehicleId: vehicle.id,
        odometerKm,
        date: todayIso,
        source: 'manual',
      });

      const itemsToCreate = draftPlan
        .filter((d) => d.selected)
        .map((d) => ({
          ...d.item,
          vehicleId: vehicle.id,
        }));

      const createdItems = await batchCreateMaintenanceItems(
        user.uid,
        itemsToCreate,
      );

      hydrateAfterOnboarding({
        vehicle,
        items: createdItems,
        readings: [initialReading],
      });

      navigate('/', { replace: true });
    } catch (err) {
      setStepError(
        err instanceof Error
          ? `Não foi possível salvar seu veículo: ${err.message}`
          : 'Erro ao salvar no Firestore.',
      );
    } finally {
      setSavingAll(false);
    }
  }

  if (!allowWithExistingVehicle && vehicleLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="min-h-dvh bg-canvas flex flex-col items-center justify-center gap-3 text-ink-secondary"
      >
        <BrandLogo size={42} />
        <div className="flex items-center gap-2 text-sm font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-brand" />
          <span>Carregando sua garagem...</span>
        </div>
      </div>
    );
  }

  if (!allowWithExistingVehicle && activeVehicle) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink pb-10">
      {/* Cabeçalho fixo do Onboarding */}
      <header className="sticky top-0 z-20 revisa-glass border-b border-line">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size={30} />
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-ink leading-tight">
                Configurar seu carro
              </div>
              <div className="text-[11px] text-ink-secondary leading-tight">
                Passo {step} de 3 • leva menos de 2 minutos
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeVehicle ? (
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-2.5 h-9 text-xs font-medium text-ink-secondary hover:text-ink transition-colors"
              >
                <Home className="h-3.5 w-3.5" />
                <span>Voltar ao Início</span>
              </Link>
            ) : null}
            <Link
              to="/ajustes"
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-2.5 h-9 text-xs font-medium text-ink-secondary hover:text-ink transition-colors"
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ajustes</span>
            </Link>
            <ThemeToggle variant="icon" />
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-6 space-y-5">
        {/* Barra visual de progresso dos 3 passos */}
        <ol
          aria-label="Etapas do cadastro"
          className="grid grid-cols-3 gap-2"
        >
          {STEP_META.map((item) => {
            const done = step > item.step;
            const current = step === item.step;
            return (
              <li
                key={item.step}
                className={`rounded-xl border px-3 py-2 flex items-center gap-2 text-xs transition-colors ${
                  current
                    ? 'border-brand bg-brand-soft text-brand-soft-text font-semibold'
                    : done
                      ? 'border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] text-[var(--status-ok-text)] font-medium'
                      : 'border-line bg-surface text-ink-muted'
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                    done
                      ? 'bg-[var(--status-ok-dot)] text-white'
                      : current
                        ? 'bg-brand text-white'
                        : 'bg-surface-subtle text-ink-muted'
                  }`}
                >
                  {done ? <Check className="h-3 w-3" /> : item.step}
                </span>
                <span className="truncate">{item.short}</span>
              </li>
            );
          })}
        </ol>

        {stepError ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] p-3.5 text-xs font-medium text-[var(--status-overdue-text)] flex items-start gap-2.5"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{stepError}</span>
          </div>
        ) : null}

        {/* ================================================================ */}
        {/* PASSO 1: SELEÇÃO DO VEÍCULO (FIPE OU MANUAL)                      */}
        {/* ================================================================ */}
        {step === 1 ? (
          <Card className="space-y-5">
            <CardHeader
              title="Qual é o seu carro?"
              subtitle="Use a Tabela FIPE gratuita para preencher marca, modelo, ano, combustível e câmbio automaticamente."
              icon={
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <CarFront className="h-5 w-5" />
                </div>
              }
              action={
                <button
                  type="button"
                  onClick={() => {
                    setManualEntryMode((prev) => !prev);
                    setStepError(null);
                  }}
                  className="text-xs font-semibold text-brand hover:underline cursor-pointer"
                >
                  {manualEntryMode ? 'Usar Tabela FIPE' : 'Preencher manual'}
                </button>
              }
            />

            {fipeError && !manualEntryMode ? (
              <div className="rounded-xl border border-[var(--status-upcoming-border)] bg-[var(--status-upcoming-bg)] p-3 text-xs text-[var(--status-upcoming-text)] flex items-center justify-between gap-2">
                <span>{fipeError}</span>
                <button
                  type="button"
                  onClick={() => setManualEntryMode(true)}
                  className="font-semibold underline shrink-0 cursor-pointer"
                >
                  Preencher manual
                </button>
              </div>
            ) : null}

            {!manualEntryMode ? (
              <div className="space-y-4">
                {/* Marca FIPE */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="fipe-brand"
                      className="text-xs font-semibold text-ink-secondary"
                    >
                      Marca (FIPE)
                    </label>
                    {brands.length > 15 ? (
                      <div className="relative w-44">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
                        <input
                          type="search"
                          value={brandSearch}
                          onChange={(e) => setBrandSearch(e.target.value)}
                          placeholder="Filtrar marca..."
                          aria-label="Filtrar marca FIPE"
                          className="w-full h-7 rounded-lg border border-line bg-surface-subtle pl-7 pr-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-brand"
                        />
                      </div>
                    ) : null}
                  </div>
                  <select
                    id="fipe-brand"
                    value={selectedBrandId}
                    disabled={loadingBrands}
                    onChange={(e) => void handleSelectBrand(e.target.value)}
                    className="w-full h-11 rounded-xl border border-line bg-surface-subtle px-3 text-sm text-ink focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                  >
                    <option value="">
                      {loadingBrands
                        ? 'Carregando marcas da FIPE...'
                        : 'Selecione a marca'}
                    </option>
                    {filteredBrands.map((b) => (
                      <option key={b.codigo} value={b.codigo}>
                        {b.nome}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Modelo FIPE */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="fipe-model"
                      className="text-xs font-semibold text-ink-secondary"
                    >
                      Modelo (FIPE)
                    </label>
                    {models.length > 15 ? (
                      <div className="relative w-44">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
                        <input
                          type="search"
                          value={modelSearch}
                          onChange={(e) => setModelSearch(e.target.value)}
                          placeholder="Filtrar modelo..."
                          aria-label="Filtrar modelo FIPE"
                          className="w-full h-7 rounded-lg border border-line bg-surface-subtle pl-7 pr-2 text-xs text-ink placeholder:text-ink-muted focus:outline-none focus:border-brand"
                        />
                      </div>
                    ) : null}
                  </div>
                  <select
                    id="fipe-model"
                    value={selectedModelId}
                    disabled={!selectedBrandId || loadingModels}
                    onChange={(e) => void handleSelectModel(e.target.value)}
                    className="w-full h-11 rounded-xl border border-line bg-surface-subtle px-3 text-sm text-ink disabled:opacity-60 focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                  >
                    <option value="">
                      {loadingModels
                        ? 'Carregando modelos...'
                        : selectedBrandId
                          ? 'Selecione o modelo'
                          : 'Escolha uma marca primeiro'}
                    </option>
                    {filteredModels.map((m) => (
                      <option key={m.codigo} value={String(m.codigo)}>
                        {m.nome}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Ano / Combustível FIPE */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="fipe-year"
                    className="block text-xs font-semibold text-ink-secondary"
                  >
                    Ano / Combustível (FIPE)
                  </label>
                  <select
                    id="fipe-year"
                    value={selectedYearId}
                    disabled={!selectedModelId || loadingYears}
                    onChange={(e) => void handleSelectYear(e.target.value)}
                    className="w-full h-11 rounded-xl border border-line bg-surface-subtle px-3 text-sm text-ink disabled:opacity-60 focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                  >
                    <option value="">
                      {loadingYears
                        ? 'Carregando anos...'
                        : selectedModelId
                          ? 'Selecione o ano'
                          : 'Escolha um modelo primeiro'}
                    </option>
                    {years.map((y) => (
                      <option key={y.codigo} value={y.codigo}>
                        {y.nome}
                      </option>
                    ))}
                  </select>
                </div>

                {loadingDetail ? (
                  <div className="flex items-center gap-2 text-xs text-ink-secondary">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" />
                    <span>Consultando ficha técnica FIPE...</span>
                  </div>
                ) : fipeDetail ? (
                  <div className="rounded-xl border border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] p-3.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold text-[var(--status-ok-text)]">
                        {fipeDetail.brand} {fipeDetail.model} ({fipeDetail.year})
                      </div>
                      <div className="text-[11px] text-ink-secondary">
                        Código FIPE: {fipeDetail.fipeCode} • Ref.:{' '}
                        {fipeDetail.referenceMonth}
                      </div>
                    </div>
                    {fipeDetail.priceFormatted ? (
                      <span className="rounded-lg bg-surface px-2.5 py-1 text-xs font-bold tabular-nums text-ink border border-line">
                        {fipeDetail.priceFormatted}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="manual-brand"
                    className="block text-xs font-semibold text-ink-secondary"
                  >
                    Marca
                  </label>
                  <input
                    id="manual-brand"
                    type="text"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder="Ex: Toyota"
                    className="w-full h-11 rounded-xl border border-line bg-surface-subtle px-3 text-sm text-ink focus:outline-none focus:border-brand"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="manual-model"
                    className="block text-xs font-semibold text-ink-secondary"
                  >
                    Modelo
                  </label>
                  <input
                    id="manual-model"
                    type="text"
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    placeholder="Ex: Corolla XEi 2.0"
                    className="w-full h-11 rounded-xl border border-line bg-surface-subtle px-3 text-sm text-ink focus:outline-none focus:border-brand"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="manual-year"
                    className="block text-xs font-semibold text-ink-secondary"
                  >
                    Ano modelo
                  </label>
                  <input
                    id="manual-year"
                    type="number"
                    min={1950}
                    max={new Date().getFullYear() + 2}
                    value={yearValue}
                    onChange={(e) => setYearValue(e.target.value)}
                    className="w-full h-11 rounded-xl border border-line bg-surface-subtle px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
                  />
                </div>
              </div>
            )}

            {/* Combustível, Câmbio e opcionais */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-line">
              <div className="space-y-1.5">
                <label
                  htmlFor="vehicle-fuel"
                  className="block text-xs font-semibold text-ink-secondary"
                >
                  Combustível
                </label>
                <select
                  id="vehicle-fuel"
                  value={fuelType}
                  onChange={(e) => setFuelType(e.target.value as FuelType)}
                  className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm text-ink focus:outline-none focus:border-brand"
                >
                  {FUEL_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="vehicle-transmission"
                  className="block text-xs font-semibold text-ink-secondary"
                >
                  Câmbio (opcional)
                </label>
                <select
                  id="vehicle-transmission"
                  value={transmission}
                  onChange={(e) =>
                    setTransmission(e.target.value as TransmissionType | '')
                  }
                  className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm text-ink focus:outline-none focus:border-brand"
                >
                  <option value="">Não informado</option>
                  {TRANSMISSION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="vehicle-nickname"
                  className="block text-xs font-semibold text-ink-secondary"
                >
                  Apelido (opcional)
                </label>
                <input
                  id="vehicle-nickname"
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Ex: Carro da família"
                  className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm text-ink focus:outline-none focus:border-brand"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="vehicle-plate"
                  className="block text-xs font-semibold text-ink-secondary"
                >
                  Placa (opcional)
                </label>
                <input
                  id="vehicle-plate"
                  type="text"
                  maxLength={8}
                  value={plate}
                  onChange={(e) => setPlate(e.target.value.toUpperCase())}
                  placeholder="ABC1D23"
                  className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm font-mono uppercase text-ink focus:outline-none focus:border-brand"
                />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button
                variant="primary"
                size="lg"
                onClick={handleNextFromStep1}
                leftIcon={<ArrowRight className="h-4 w-4" />}
              >
                Continuar para Odômetro
              </Button>
            </div>
          </Card>
        ) : null}

        {/* ================================================================ */}
        {/* PASSO 2: ODÔMETRO, USO MENSAL E DOCUMENTOS FIXOS                 */}
        {/* ================================================================ */}
        {step === 2 ? (
          <Card className="space-y-5">
            <CardHeader
              title="Quilometragem e vencimentos fixos"
              subtitle={`${brandName} ${modelName} (${yearValue}) • Usamos esses dados para projetar alertas antecipados.`}
              icon={
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <Gauge className="h-5 w-5" />
                </div>
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="current-odometer"
                  className="block text-xs font-semibold text-ink-secondary"
                >
                  Odômetro atual (km) *
                </label>
                <input
                  id="current-odometer"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={odometerInput}
                  onChange={(e) => {
                    setOdometerInput(e.target.value);
                    setStepError(null);
                  }}
                  placeholder="Ex: 45000"
                  className="w-full h-11 rounded-xl border border-line bg-surface-subtle px-3.5 text-base font-semibold tabular-nums text-ink focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="monthly-km"
                  className="block text-xs font-semibold text-ink-secondary"
                >
                  Média estimada (km/mês) *
                </label>
                <input
                  id="monthly-km"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={monthlyKmInput}
                  onChange={(e) => {
                    setMonthlyKmInput(e.target.value);
                    setStepError(null);
                  }}
                  className="w-full h-11 rounded-xl border border-line bg-surface-subtle px-3.5 text-base font-semibold tabular-nums text-ink focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {MONTHLY_KM_PRESETS.map((preset) => {
                const active = Number(monthlyKmInput) === preset.km;
                return (
                  <button
                    key={preset.km}
                    type="button"
                    onClick={() => setMonthlyKmInput(String(preset.km))}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-brand bg-brand-soft text-brand-soft-text font-semibold'
                        : 'border-line bg-surface-subtle text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <span className="tabular-nums font-semibold">
                      {preset.label}
                    </span>{' '}
                    <span className="opacity-75">• {preset.hint}</span>
                  </button>
                );
              })}
            </div>

            {/* Vencimentos fixos */}
            <div className="pt-4 border-t border-line space-y-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-brand" />
                <div>
                  <h3 className="text-sm font-semibold text-ink">
                    Vencimentos fixos (opcional)
                  </h3>
                  <p className="text-xs text-ink-secondary">
                    Informe as datas se souber agora — se deixar em branco, o
                    Revisa cria lembretes padrão editáveis depois.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="doc-seguro"
                    className="block text-xs font-semibold text-ink-secondary"
                  >
                    Vencimento do Seguro
                  </label>
                  <input
                    id="doc-seguro"
                    type="date"
                    value={docSeguro}
                    onChange={(e) => setDocSeguro(e.target.value)}
                    className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="doc-ipva"
                    className="block text-xs font-semibold text-ink-secondary"
                  >
                    Vencimento do IPVA
                  </label>
                  <input
                    id="doc-ipva"
                    type="date"
                    value={docIpva}
                    onChange={(e) => setDocIpva(e.target.value)}
                    className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="doc-licenciamento"
                    className="block text-xs font-semibold text-ink-secondary"
                  >
                    Licenciamento anual (CRLV)
                  </label>
                  <input
                    id="doc-licenciamento"
                    type="date"
                    value={docLicenciamento}
                    onChange={(e) => setDocLicenciamento(e.target.value)}
                    className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="doc-cnh"
                    className="block text-xs font-semibold text-ink-secondary"
                  >
                    Validade da CNH
                  </label>
                  <input
                    id="doc-cnh"
                    type="date"
                    value={docCnh}
                    onChange={(e) => setDocCnh(e.target.value)}
                    className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setStepError(null);
                  setStep(1);
                }}
                leftIcon={<ArrowLeft className="h-4 w-4" />}
              >
                Voltar
              </Button>
              <Button
                variant="primary"
                size="lg"
                onClick={handleNextFromStep2}
                leftIcon={<ArrowRight className="h-4 w-4" />}
              >
                Montar Plano de Revisões
              </Button>
            </div>
          </Card>
        ) : null}

        {/* ================================================================ */}
        {/* PASSO 3: GERAÇÃO DO PLANO (IA GEMINI / PDF / TEMPLATE CURADO)     */}
        {/* ================================================================ */}
        {step === 3 ? (
          <div className="space-y-4">
            <Card className="space-y-4">
              <CardHeader
                title="Personalizar plano com IA (opcional)"
                subtitle="O Gemini cria um plano específico para o seu modelo ou extrai os prazos direto do PDF do manual."
                icon={
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ai-soft text-ai">
                    <Sparkles className="h-5 w-5" />
                  </div>
                }
                action={
                  planOrigin ? (
                    <StatusBadge
                      tone={planOrigin === 'template' ? 'info' : 'ok'}
                      label={
                        planOrigin === 'ai_pdf'
                          ? 'IA + Manual PDF'
                          : planOrigin === 'ai_fipe'
                            ? 'IA FIPE'
                            : 'Plano Curado'
                      }
                    />
                  ) : null
                }
              />

              {!effectiveSavedGeminiKey ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="onboarding-gemini-key"
                    className="block text-xs font-semibold text-ink-secondary"
                  >
                    Chave da API Google Gemini (opcional — se não tiver agora,
                    use o plano curado abaixo)
                  </label>
                  <input
                    id="onboarding-gemini-key"
                    type="password"
                    autoComplete="off"
                    value={inlineGeminiKey}
                    onChange={(e) => setInlineGeminiKey(e.target.value)}
                    placeholder="Cole sua chave (AIzaSy...)"
                    className="w-full h-10 rounded-xl border border-line bg-surface-subtle px-3 font-mono text-xs text-ink placeholder:font-sans focus:outline-none focus:border-ai"
                  />
                </div>
              ) : null}

              {/* Upload opcional do PDF do Manual */}
              <div className="rounded-xl border border-dashed border-line bg-surface-subtle p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <FileUp className="h-4 w-4 text-ai shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-ink truncate">
                      {manualPdfFile
                        ? manualPdfFile.name
                        : 'Anexar PDF do manual do proprietário (opcional)'}
                    </div>
                    <p className="text-[11px] text-ink-secondary">
                      Até 15 MB • A IA extrai os intervalos oficiais do seu
                      manual.
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center justify-center h-9 px-3 rounded-xl border border-line bg-surface text-xs font-semibold text-ink hover:bg-canvas cursor-pointer shrink-0">
                  <span>{manualPdfFile ? 'Trocar PDF' : 'Escolher PDF'}</span>
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={handleManualPdfChange}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <Button
                  variant="ai"
                  size="sm"
                  disabled={generatingPlan || savingAll}
                  onClick={() => void handleGenerateWithAI()}
                  leftIcon={
                    generatingPlan ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )
                  }
                >
                  {generatingPlan
                    ? 'Consultando Gemini...'
                    : manualPdfFile
                      ? 'Extrair do Manual PDF com IA'
                      : 'Gerar plano com Gemini IA'}
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  disabled={generatingPlan || savingAll}
                  onClick={handleUseCuratedTemplate}
                  leftIcon={<Wrench className="h-3.5 w-3.5" />}
                >
                  Usar plano curado padrão
                </Button>
              </div>

              {planModelUsed ? (
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--status-ok-text)] font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Plano gerado pelo modelo {planModelUsed}</span>
                </div>
              ) : null}
            </Card>

            {/* Preview selecionável do cronograma */}
            <Card className="space-y-3">
              <CardHeader
                title={`Cronograma pronto (${selectedCount} de ${draftPlan.length} selecionados)`}
                subtitle="Desmarque qualquer item que não queira acompanhar agora — tudo poderá ser editado depois."
                icon={
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                }
              />

              <div className="divide-y divide-line max-h-80 overflow-y-auto pr-1">
                {draftPlan.map((entry) => (
                  <label
                    key={entry.draftId}
                    className="py-2.5 flex items-start gap-3 cursor-pointer hover:bg-surface-subtle/60 rounded-lg px-1.5 transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={entry.selected}
                      onChange={() => toggleDraftItem(entry.draftId)}
                      className="mt-1 h-4 w-4 rounded border-line accent-[var(--brand-primary)] cursor-pointer"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-ink">
                          {entry.item.title}
                        </span>
                        {entry.item.kind === 'document' ? (
                          <StatusBadge
                            tone="upcoming"
                            label="Documento"
                            showDot={false}
                          />
                        ) : null}
                      </div>
                      <div className="text-xs text-ink-secondary tabular-nums mt-0.5">
                        {entry.item.intervalKm
                          ? `A cada ${entry.item.intervalKm.toLocaleString('pt-BR')} km`
                          : null}
                        {entry.item.intervalKm && entry.item.intervalMonths
                          ? ' ou '
                          : null}
                        {entry.item.intervalMonths
                          ? `${entry.item.intervalMonths} meses`
                          : null}
                        {entry.item.nextDueKm
                          ? ` • Próx.: ${entry.item.nextDueKm.toLocaleString('pt-BR')} km`
                          : null}
                        {entry.item.nextDueDate
                          ? ` • ${entry.item.nextDueDate}`
                          : null}
                      </div>
                    </div>
                  </label>
                ))}
              </div>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-line">
                <Button
                  variant="secondary"
                  disabled={savingAll}
                  onClick={() => {
                    setStepError(null);
                    setStep(2);
                  }}
                  leftIcon={<ArrowLeft className="h-4 w-4" />}
                >
                  Voltar
                </Button>

                <Button
                  variant="primary"
                  size="lg"
                  disabled={savingAll || generatingPlan || selectedCount === 0}
                  onClick={() => void handleCompleteOnboarding()}
                  leftIcon={
                    savingAll ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )
                  }
                >
                  {savingAll
                    ? 'Salvando no Firestore...'
                    : 'Concluir e entrar no Revisa'}
                </Button>
              </div>
            </Card>
          </div>
        ) : null}
      </main>
    </div>
  );
}
