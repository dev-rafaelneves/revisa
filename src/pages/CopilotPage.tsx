import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  AlertCircle,
  Camera,
  CarFront,
  ImagePlus,
  KeyRound,
  Loader2,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  buildCopilotContext,
  buildSuggestedPrompts,
} from '../components/copilot/buildCopilotContext';
import {
  prepareCopilotImage,
  type PreparedCopilotImage,
} from '../components/copilot/imageUtils';
import { MarkdownContent } from '../components/copilot/MarkdownContent';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { SectionHeader } from '../components/ui/SectionHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useVehicle } from '../context/VehicleContext';
import { evaluateMaintenancePlan } from '../domain/maintenanceEngine';
import { projectCurrentOdometer } from '../domain/odometerEngine';
import type { CopilotMessage } from '../domain/types';
import {
  addCopilotMessage,
  clearCopilotMessages,
  listCopilotMessages,
} from '../services/firestoreRepo';
import {
  askMechanicalCopilot,
  getActiveGeminiModel,
  getLocalGeminiApiKey,
} from '../services/geminiService';

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function CopilotPage() {
  const { user } = useAuth();
  const {
    activeVehicle,
    maintenanceItems,
    maintenanceLogs,
    expenses,
    odometerReadings,
    settings,
  } = useVehicle();

  const apiKey = (
    settings.geminiApiKey?.trim() || getLocalGeminiApiKey()
  ).trim();
  const hasApiKey = apiKey.length > 0;

  const [messages, setMessages] = useState<CopilotMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [inputText, setInputText] = useState('');
  const [pendingImage, setPendingImage] = useState<PreparedCopilotImage | null>(
    null,
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [lastModelUsed, setLastModelUsed] = useState<string | null>(
    settings.preferredGeminiModel ?? null,
  );

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const odometer = useMemo(() => {
    if (!activeVehicle) return null;
    return projectCurrentOdometer(activeVehicle, odometerReadings);
  }, [activeVehicle, odometerReadings]);

  const evaluatedPlan = useMemo(() => {
    if (!activeVehicle || !odometer) return null;
    return evaluateMaintenancePlan(maintenanceItems, {
      projectedKm: odometer.projectedKm,
      alertLeadKm: settings.alertLeadKm,
      alertLeadDays: settings.alertLeadDays,
    });
  }, [
    activeVehicle,
    odometer,
    maintenanceItems,
    settings.alertLeadKm,
    settings.alertLeadDays,
  ]);

  const copilotContext = useMemo(() => {
    if (!activeVehicle || !odometer || !evaluatedPlan) return null;
    return buildCopilotContext({
      vehicle: activeVehicle,
      odometer,
      plan: evaluatedPlan,
      maintenanceLogs,
      expenses,
    });
  }, [activeVehicle, odometer, evaluatedPlan, maintenanceLogs, expenses]);

  const suggestedPrompts = useMemo(() => {
    if (!activeVehicle || !evaluatedPlan) return [];
    return buildSuggestedPrompts(activeVehicle, evaluatedPlan);
  }, [activeVehicle, evaluatedPlan]);

  // Carrega histórico persistido no Firestore
  useEffect(() => {
    let active = true;
    async function loadHistory() {
      if (!user?.uid || !activeVehicle?.id) {
        setMessages([]);
        setLoadingHistory(false);
        return;
      }

      setLoadingHistory(true);
      try {
        const list = await listCopilotMessages(user.uid, activeVehicle.id);
        if (!active) return;
        setMessages(list);
        const lastAssistant = [...list]
          .reverse()
          .find((m) => m.role === 'assistant' && m.modelUsed);
        if (lastAssistant?.modelUsed) {
          setLastModelUsed(lastAssistant.modelUsed);
        }
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? `Não foi possível carregar o histórico: ${err.message}`
            : 'Erro ao carregar histórico do Copiloto.',
        );
      } finally {
        if (active) setLoadingHistory(false);
      }
    }
    void loadHistory();
    return () => {
      active = false;
    };
  }, [user?.uid, activeVehicle?.id]);

  // Rola suavemente para a última mensagem
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages.length, sending]);

  async function handleImagePick(event: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const prepared = await prepareCopilotImage(file);
      setPendingImage(prepared);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível preparar a imagem selecionada.',
      );
    }
  }

  async function sendQuestion(
    overrideText?: string,
    overrideImage?: PreparedCopilotImage | null,
  ) {
    if (!user?.uid || !activeVehicle || !copilotContext || sending) return;

    const imageToSend =
      overrideImage !== undefined ? overrideImage : pendingImage;
    const rawText = (overrideText ?? inputText).trim();
    const messageText =
      rawText ||
      (imageToSend ? 'Analise esta foto relacionada ao meu veículo.' : '');

    if (!messageText && !imageToSend) return;

    if (!hasApiKey) {
      setError(
        'Configure sua chave gratuita do Google Gemini em Ajustes para conversar com o Copiloto.',
      );
      return;
    }

    setError(null);
    setSending(true);
    setInputText('');
    setPendingImage(null);

    const historySnapshot = messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    try {
      // 1. Persiste mensagem do usuário no Firestore
      const savedUserMsg = await addCopilotMessage(user.uid, {
        vehicleId: activeVehicle.id,
        role: 'user',
        content: messageText,
        imagePreviewDataUrl: imageToSend?.previewDataUrl,
      });

      setMessages((prev) => [...prev, savedUserMsg]);

      // 2. Consulta Gemini com cascata automática e contexto completo do carro
      const reply = await askMechanicalCopilot({
        apiKey,
        context: copilotContext,
        history: historySnapshot,
        userMessage: messageText,
        image: imageToSend
          ? {
              mimeType: imageToSend.mimeType,
              base64Data: imageToSend.base64Data,
            }
          : undefined,
      });

      // 3. Persiste resposta do Copiloto + modelo usado no Firestore
      const savedAssistantMsg = await addCopilotMessage(user.uid, {
        vehicleId: activeVehicle.id,
        role: 'assistant',
        content: reply.text,
        modelUsed: reply.model,
      });

      setLastModelUsed(reply.model);
      setMessages((prev) => [...prev, savedAssistantMsg]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível obter resposta do Copiloto agora.',
      );
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(event: FormEvent) {
    event.preventDefault();
    void sendQuestion();
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendQuestion();
    }
  }

  async function handleConfirmClear() {
    if (!user?.uid || !activeVehicle) return;
    setClearing(true);
    setError(null);
    try {
      await clearCopilotMessages(user.uid, activeVehicle.id);
      setMessages([]);
      setClearModalOpen(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao limpar conversa.',
      );
    } finally {
      setClearing(false);
    }
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        eyebrow="Inteligência Artificial"
        title="Copiloto mecânico"
        subtitle="Tire dúvidas sobre o seu carro em linguagem simples ou envie fotos do painel, pneus e orçamentos."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              tone={hasApiKey ? 'ok' : 'upcoming'}
              label={
                hasApiKey
                  ? `Gemini • ${lastModelUsed ?? getActiveGeminiModel()}`
                  : 'Chave Gemini pendente'
              }
            />
            {messages.length > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setClearModalOpen(true)}
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              >
                Limpar
              </Button>
            ) : null}
          </div>
        }
      />

      {/* Faixa Cockpit Obsidiana de contexto do carro injetado automaticamente */}
      {activeVehicle && odometer && evaluatedPlan ? (
        <section
          aria-label="Contexto do veículo enviado à IA"
          className="relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[var(--cockpit-bg)] text-slate-100 px-4 py-3.5 shadow-[0_18px_44px_-22px_rgba(9,11,14,0.55)] revisa-enter"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 revisa-hairline-grid opacity-65"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(460px circle at 10% 15%, rgba(59, 130, 246, 0.16), transparent 58%), radial-gradient(420px circle at 92% 85%, rgba(16, 185, 129, 0.12), transparent 60%)',
            }}
          />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-400/25 bg-blue-500/15 text-blue-300">
                <CarFront className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-xs sm:text-sm font-semibold text-white truncate">
                  {activeVehicle.brand} {activeVehicle.model} (
                  {activeVehicle.year})
                </div>
                <div className="font-mono-tech text-[10.5px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                  <span>
                    {odometer.projectedKm.toLocaleString('pt-BR')} km
                    {odometer.isProjected ? ' (est.)' : ''}
                  </span>
                  <span aria-hidden="true">•</span>
                  <span
                    className={
                      evaluatedPlan.summary.overdue > 0
                        ? 'text-rose-300'
                        : 'text-slate-300'
                    }
                  >
                    {evaluatedPlan.summary.overdue} atrasado(s),{' '}
                    {evaluatedPlan.summary.upcoming} próximo(s)
                  </span>
                </div>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/25 bg-blue-500/10 px-2.5 py-1 font-mono-tech text-[10px] uppercase tracking-[0.12em] text-blue-200 shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Contexto enviado automaticamente
            </span>
          </div>
        </section>
      ) : null}

      {/* Aviso quando chave Gemini não está configurada */}
      {!hasApiKey ? (
        <Card className="border-[var(--status-upcoming-border)] bg-[var(--status-upcoming-bg)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <KeyRound className="h-4 w-4 text-[var(--status-upcoming-text)] shrink-0 mt-0.5" />
              <div className="text-xs text-[var(--status-upcoming-text)]">
                <strong>Chave da API Gemini não configurada.</strong> Adicione
                sua chave gratuita do Google AI Studio em Ajustes para ativar o
                Copiloto.
              </div>
            </div>
            <Link to="/ajustes" className="shrink-0">
              <Button variant="primary" size="sm">
                Configurar em Ajustes
              </Button>
            </Link>
          </div>
        </Card>
      ) : null}

      {/* Área principal de conversa */}
      <Card
        elevated
        padded={false}
        className="overflow-hidden flex flex-col revisa-enter-delay-1"
      >
        <div className="p-4 sm:p-6 space-y-4 min-h-[360px] max-h-[58dvh] overflow-y-auto">
          {loadingHistory ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-xs text-ink-secondary">
              <Loader2 className="h-5 w-5 animate-spin text-ai" />
              <span className="font-mono-tech text-[11px]">
                Carregando histórico da conversa...
              </span>
            </div>
          ) : messages.length === 0 ? (
            <div className="py-6 sm:py-8 space-y-6">
              <div className="flex flex-col items-center text-center max-w-md mx-auto space-y-2.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-ai-soft text-ai shadow-xs">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-ai">
                  Diagnóstico & Orientação
                </div>
                <h2 className="font-display text-lg font-bold tracking-tight text-ink">
                  Como posso ajudar com o seu{' '}
                  {activeVehicle?.model ?? 'carro'} hoje?
                </h2>
                <p className="text-xs text-ink-secondary leading-relaxed">
                  Já conheço o modelo, a quilometragem, as revisões pendentes e
                  o histórico recente do seu veículo. Você também pode enviar
                  fotos de luzes no painel, pneus ou orçamentos.
                </p>
              </div>

              {/* Grade técnica 2x2 de perguntas sugeridas */}
              {suggestedPrompts.length > 0 ? (
                <div className="space-y-2.5 max-w-2xl mx-auto">
                  <div className="font-mono-tech text-[10px] font-medium uppercase tracking-[0.16em] text-ink-muted text-center">
                    Perguntas sugeridas para o seu carro
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {suggestedPrompts.map((prompt, idx) => (
                      <button
                        key={prompt}
                        type="button"
                        disabled={sending}
                        onClick={() => {
                          if (hasApiKey) {
                            void sendQuestion(prompt, null);
                          } else {
                            setInputText(prompt);
                          }
                        }}
                        className="group rounded-xl border border-line bg-surface-subtle/55 hover:border-ai/60 hover:bg-ai-soft/45 px-3.5 py-3 text-left transition-all cursor-pointer flex items-start gap-2.5"
                      >
                        <span className="font-mono-tech text-[10px] text-ai/80 mt-0.5 shrink-0">
                          0{idx + 1}
                        </span>
                        <span className="text-xs font-medium text-ink leading-snug">
                          {prompt}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3.5 space-y-2 ${
                        isUser
                          ? 'bg-action text-action-ink rounded-br-md shadow-xs'
                          : 'bg-surface-subtle/75 border border-line text-ink rounded-bl-md'
                      }`}
                    >
                      {msg.imagePreviewDataUrl ? (
                        <img
                          src={msg.imagePreviewDataUrl}
                          alt="Foto anexada pelo motorista"
                          className="max-h-52 rounded-xl object-cover border border-white/20"
                        />
                      ) : null}

                      {isUser ? (
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">
                          {msg.content}
                        </p>
                      ) : (
                        <MarkdownContent content={msg.content} />
                      )}

                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 pt-1.5 font-mono-tech text-[10px] ${
                          isUser ? 'opacity-70' : 'text-ink-muted'
                        }`}
                      >
                        {!isUser && msg.modelUsed ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-surface px-2 py-0.5 font-medium text-ai border border-line">
                            <Sparkles className="h-2.5 w-2.5" />
                            {msg.modelUsed}
                          </span>
                        ) : (
                          <span />
                        )}
                        <span>{formatMessageTime(msg.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {sending ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-start"
                >
                  <div className="rounded-2xl rounded-bl-md border border-line bg-surface-subtle px-4 py-3 font-mono-tech text-[11px] text-ink-secondary flex items-center gap-2.5">
                    <Loader2 className="h-4 w-4 animate-spin text-ai" />
                    <span>
                      Analisando os dados do seu carro na cascata Gemini...
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Erro de envio */}
        {error ? (
          <div
            role="alert"
            className="mx-4 mb-3 rounded-xl border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] p-3 text-xs font-medium text-[var(--status-overdue-text)] flex items-start gap-2"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        ) : null}

        {/* Barra de composição unificada com fotos (galeria + câmera) */}
        <form
          onSubmit={handleFormSubmit}
          className="border-t border-line bg-surface-subtle/50 p-3 sm:p-4 space-y-2.5"
        >
          {pendingImage ? (
            <div className="inline-flex items-center gap-2.5 rounded-xl border border-line bg-surface p-2 pr-3 shadow-xs">
              <img
                src={pendingImage.previewDataUrl}
                alt="Prévia da foto selecionada"
                className="h-11 w-11 rounded-lg object-cover border border-line"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink truncate max-w-44">
                  {pendingImage.fileName}
                </div>
                <div className="font-mono-tech text-[10px] text-brand">
                  Pronta para análise visual
                </div>
              </div>
              <button
                type="button"
                aria-label="Remover foto anexada"
                onClick={() => setPendingImage(null)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:text-[var(--status-overdue-text)] hover:bg-[var(--status-overdue-bg)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : null}

          <div className="flex items-end gap-2">
            {/* Galeria */}
            <label
              title="Anexar foto da galeria"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink-secondary hover:text-ai hover:border-ai transition-colors cursor-pointer"
            >
              <ImagePlus className="h-4 w-4" />
              <input
                type="file"
                accept="image/*"
                aria-label="Anexar foto da galeria"
                onChange={(e) => void handleImagePick(e)}
                className="sr-only"
              />
            </label>

            {/* Câmera */}
            <label
              title="Tirar foto com a câmera"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink-secondary hover:text-ai hover:border-ai transition-colors cursor-pointer"
            >
              <Camera className="h-4 w-4" />
              <input
                type="file"
                accept="image/*"
                capture="environment"
                aria-label="Tirar foto com a câmera"
                onChange={(e) => void handleImagePick(e)}
                className="sr-only"
              />
            </label>

            <textarea
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleTextareaKeyDown}
              disabled={sending}
              aria-label="Mensagem para o Copiloto mecânico"
              placeholder="Pergunte sobre barulhos, luz no painel, orçamento ou revisões..."
              className="flex-1 min-h-11 max-h-28 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ai focus:ring-2 focus:ring-ai/15 resize-none transition-all"
            />

            <Button
              type="submit"
              variant="ai"
              size="md"
              className="h-11"
              disabled={sending || (!inputText.trim() && !pendingImage)}
              aria-label="Enviar mensagem"
              leftIcon={
                sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )
              }
            >
              <span className="hidden sm:inline">Enviar</span>
            </Button>
          </div>
        </form>
      </Card>

      {/* Aviso permanente de segurança mecânica */}
      <div className="rounded-xl border border-line bg-surface/80 px-4 py-3 flex items-start gap-2.5 text-[11px] text-ink-secondary revisa-enter-delay-2">
        <ShieldAlert className="h-4 w-4 text-[var(--status-upcoming-dot)] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-ink">Aviso de segurança mecânica:</strong> o
          Copiloto com IA oferece orientação educativa para ajudar no dia a dia,
          mas não substitui avaliação presencial. Em casos de freios, direção,
          superaquecimento, luz vermelha piscando ou vazamentos, pare em local
          seguro e procure um mecânico qualificado.
        </p>
      </div>

      {/* Modal de confirmação para limpar histórico */}
      <Modal
        open={clearModalOpen}
        onClose={() => setClearModalOpen(false)}
        title="Limpar conversa com o Copiloto?"
        maxWidthClass="max-w-sm"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setClearModalOpen(false)}
              disabled={clearing}
            >
              Cancelar
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={clearing}
              onClick={() => void handleConfirmClear()}
              leftIcon={
                clearing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : undefined
              }
            >
              {clearing ? 'Limpando...' : 'Limpar histórico'}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-ink-secondary">
          Todas as mensagens desta conversa serão removidas do Firestore. O
          contexto do seu veículo continuará sendo enviado automaticamente nas
          próximas perguntas.
        </p>
      </Modal>
    </div>
  );
}
