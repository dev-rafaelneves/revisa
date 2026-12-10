import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUpRight,
  Camera,
  Check,
  Copy,
  ImagePlus,
  KeyRound,
  Loader2,
  Send,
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

  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [isComposerShaking, setIsComposerShaking] = useState(false);

  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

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

  // Limpa timer do feedback "Copiado" ao desmontar
  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Auto-grow suave do textarea conforme o usuário digita
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 112);
    if (nextHeight > 0) {
      el.style.height = `${nextHeight}px`;
    }
  }, [inputText]);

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

  function triggerComposerShake() {
    setIsComposerShaking(false);
    if (
      typeof window !== 'undefined' &&
      typeof window.requestAnimationFrame === 'function'
    ) {
      window.requestAnimationFrame(() => setIsComposerShaking(true));
    } else {
      setIsComposerShaking(true);
    }
  }

  function handleMessagesScroll() {
    const el = messagesScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollDown(distanceFromBottom > 120);
  }

  function scrollToBottom() {
    messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
    setShowScrollDown(false);
  }

  async function handleCopyMessage(msg: CopilotMessage) {
    try {
      await navigator.clipboard?.writeText(msg.content);
      setCopiedMsgId(msg.id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedMsgId(null);
      }, 1800);
    } catch {
      // Fallback silencioso caso o navegador bloqueie clipboard sem foco
    }
  }

  async function attachImageFile(file: File) {
    setError(null);
    try {
      const prepared = await prepareCopilotImage(file);
      setPendingImage(prepared);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível preparar a imagem selecionada.',
      );
      triggerComposerShake();
    }
  }

  async function handleImagePick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await attachImageFile(file);
  }

  function handleChatDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!isDraggingImage) setIsDraggingImage(true);
  }

  function handleChatDragLeave(event: DragEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDraggingImage(false);
    }
  }

  function handleChatDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDraggingImage(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void attachImageFile(file);
    }
  }

  function handleTextareaPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          void attachImageFile(file);
          return;
        }
      }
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
      triggerComposerShake();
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

      setMessages((prev) => [...prev, savedAssistantMsg]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível obter resposta do Copiloto agora.',
      );
      triggerComposerShake();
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
    <div className="flex flex-col gap-4 h-[calc(100dvh-11.5rem)] md:h-[calc(100dvh-4rem)] min-h-[480px]">
      <div className="shrink-0">
        <SectionHeader
          eyebrow="Inteligência Artificial"
          title="Copiloto mecânico"
          action={
            messages.length > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setClearModalOpen(true)}
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              >
                Limpar
              </Button>
            ) : undefined
          }
        />
      </div>

      {/* Aviso quando chave Gemini não está configurada */}
      {!hasApiKey ? (
        <Card className="shrink-0 border-[var(--status-upcoming-border)] bg-[var(--status-upcoming-bg)] revisa-alert-reveal">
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

      {/* Área principal de conversa em tela cheia (com Drag & Drop de fotos + varredura neural) */}
      <div
        data-testid="copilot-chat-card"
        onDragEnter={handleChatDragOver}
        onDragOver={handleChatDragOver}
        onDragLeave={handleChatDragLeave}
        onDrop={handleChatDrop}
        className="relative flex-1 min-h-0 flex flex-col"
      >
        <Card
          elevated
          padded={false}
          className={`relative flex-1 min-h-0 overflow-hidden flex flex-col revisa-enter transition-colors duration-200 ${
            isDraggingImage
              ? 'border-ai ring-2 ring-ai/25'
              : sending
                ? 'border-ai/45'
                : ''
          }`}
        >
          {/* Barra de varredura neural no topo enquanto o Gemini responde */}
          {sending ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[2.5px] overflow-hidden bg-ai/15"
            >
              <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-blue-500 to-emerald-400 revisa-scan-shimmer" />
            </div>
          ) : null}

          {/* Overlay de Drag & Drop de fotos */}
          {isDraggingImage ? (
            <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 bg-surface/90 backdrop-blur-xs border-2 border-dashed border-ai rounded-2xl revisa-alert-reveal">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ai-soft text-ai">
                <ImagePlus className="h-6 w-6" />
              </div>
              <div className="font-display text-sm font-bold text-ink">
                Solte a foto para analisar com o Copiloto
              </div>
              <div className="font-mono-tech text-[11px] text-ink-secondary">
                Painel, pneu, vazamento ou orçamento da oficina
              </div>
            </div>
          ) : null}

          <div
            ref={messagesScrollRef}
            onScroll={handleMessagesScroll}
            className="relative flex-1 min-h-0 p-4 sm:p-6 space-y-4 overflow-y-auto"
          >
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
                  <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl border border-ai/25 bg-ai-soft text-ai shadow-xs">
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-2xl bg-ai/15 animate-ping [animation-duration:3s]"
                    />
                    <Sparkles className="relative h-5 w-5" />
                  </div>
                  <div className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-ai">
                    Diagnóstico & Orientação
                  </div>
                  <h2 className="font-display text-lg font-bold tracking-tight text-ink">
                    Como posso ajudar com o seu{' '}
                    {activeVehicle?.model ?? 'carro'} hoje?
                  </h2>
                  <p className="text-xs text-ink-secondary leading-relaxed">
                    Já conheço o modelo, a quilometragem, as revisões pendentes
                    e o histórico recente do seu veículo. Você também pode
                    enviar ou arrastar fotos de luzes no painel, pneus ou
                    orçamentos.
                  </p>
                </div>

                {/* Grade técnica 2x2 de perguntas sugeridas em cascata */}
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
                          style={{ '--item-index': idx } as CSSProperties}
                          onClick={() => {
                            if (hasApiKey) {
                              void sendQuestion(prompt, null);
                            } else {
                              setInputText(prompt);
                            }
                          }}
                          className="revisa-checklist-pop group rounded-xl border border-line bg-surface-subtle/55 hover:border-ai/60 hover:bg-ai-soft/45 hover:-translate-y-0.5 active:scale-[0.98] px-3.5 py-3 text-left transition-all duration-200 cursor-pointer flex items-start justify-between gap-2.5"
                        >
                          <span className="flex items-start gap-2.5 min-w-0">
                            <span className="font-mono-tech text-[10px] text-ai/80 mt-0.5 shrink-0">
                              0{idx + 1}
                            </span>
                            <span className="text-xs font-medium text-ink leading-snug">
                              {prompt}
                            </span>
                          </span>
                          <ArrowUpRight
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 mt-0.5 text-ink-muted opacity-0 -translate-x-1 translate-y-1 group-hover:opacity-100 group-hover:translate-x-0 group-hover:translate-y-0 group-hover:text-ai transition-all duration-200"
                          />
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
                  const isCopied = copiedMsgId === msg.id;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3.5 space-y-2 ${
                          isUser
                            ? 'revisa-msg-user bg-action text-action-ink rounded-br-md shadow-xs'
                            : 'revisa-msg-assistant bg-surface-subtle/75 border border-line text-ink rounded-bl-md'
                        }`}
                      >
                        {msg.imagePreviewDataUrl ? (
                          <img
                            src={msg.imagePreviewDataUrl}
                            alt="Foto anexada pelo motorista"
                            className="max-h-52 rounded-xl object-cover border border-white/20 transition-transform duration-200 hover:scale-[1.01]"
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
                          <div className="flex items-center gap-1.5">
                            {!isUser && msg.modelUsed ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-surface px-2 py-0.5 font-medium text-ai border border-line">
                                <Sparkles className="h-2.5 w-2.5" />
                                {msg.modelUsed}
                              </span>
                            ) : null}

                            {!isUser ? (
                              <button
                                type="button"
                                onClick={() => void handleCopyMessage(msg)}
                                aria-label={
                                  isCopied
                                    ? 'Resposta copiada'
                                    : 'Copiar resposta'
                                }
                                title="Copiar resposta"
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 transition-all duration-150 active:scale-95 cursor-pointer ${
                                  isCopied
                                    ? 'border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] text-[var(--status-ok-text)]'
                                    : 'border-transparent text-ink-muted hover:text-ink hover:bg-surface hover:border-line'
                                }`}
                              >
                                <span
                                  key={isCopied ? 'copied' : 'copy'}
                                  className="inline-flex items-center revisa-icon-swap"
                                >
                                  {isCopied ? (
                                    <Check className="h-2.5 w-2.5" />
                                  ) : (
                                    <Copy className="h-2.5 w-2.5" />
                                  )}
                                </span>
                                <span>{isCopied ? 'Copiado' : 'Copiar'}</span>
                              </button>
                            ) : null}
                          </div>

                          <span className="tabular-nums">
                            {formatMessageTime(msg.createdAt)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Bolha de pensamento com onda neural de 3 pontos */}
                {sending ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex items-start revisa-msg-assistant"
                  >
                    <div className="rounded-2xl rounded-bl-md border border-ai/30 bg-surface-subtle px-4 py-3 font-mono-tech text-[11px] text-ink-secondary flex items-center gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-ai-soft text-ai">
                        <Sparkles className="h-3.5 w-3.5 animate-pulse" />
                      </span>
                      <span className="flex items-center gap-2">
                        <span>
                          Analisando os dados do seu carro na cascata Gemini
                        </span>
                        <span
                          aria-hidden="true"
                          className="inline-flex items-center gap-1 pt-0.5"
                        >
                          {[0, 1, 2].map((dot) => (
                            <span
                              key={dot}
                              style={{ '--dot-index': dot } as CSSProperties}
                              className="revisa-typing-dot h-1.5 w-1.5 rounded-full bg-ai"
                            />
                          ))}
                        </span>
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Botão flutuante discreto para descer ao final da conversa */}
          {showScrollDown ? (
            <button
              type="button"
              onClick={scrollToBottom}
              aria-label="Ir para o final da conversa"
              className="revisa-pill-pop absolute right-4 bottom-20 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full border border-line-strong bg-surface/95 text-ink shadow-md hover:border-ai hover:text-ai active:scale-90 transition-all cursor-pointer"
            >
              <ArrowDown className="h-4 w-4" />
            </button>
          ) : null}

          {/* Erro de envio */}
          {error ? (
            <div
              role="alert"
              className="revisa-alert-reveal mx-4 mb-3 rounded-xl border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] p-3 text-xs font-medium text-[var(--status-overdue-text)] flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          ) : null}

          {/* Barra de composição unificada com auto-grow e fotos (galeria + câmera + Ctrl+V) */}
          <form
            onSubmit={handleFormSubmit}
            onAnimationEnd={() => setIsComposerShaking(false)}
            className={`border-t border-line bg-surface-subtle/50 p-3 sm:p-4 space-y-2.5 ${
              isComposerShaking ? 'revisa-shake' : ''
            }`}
          >
            {pendingImage ? (
              <div className="revisa-pill-pop inline-flex items-center gap-2.5 rounded-xl border border-line bg-surface p-2 pr-3 shadow-xs">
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
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:text-[var(--status-overdue-text)] hover:bg-[var(--status-overdue-bg)] active:scale-90 transition-all cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : null}

            <div className="flex items-end gap-2">
              {/* Galeria */}
              <label
                title="Anexar foto da galeria"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink-secondary hover:text-ai hover:border-ai active:scale-90 transition-all duration-150 cursor-pointer"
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
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink-secondary hover:text-ai hover:border-ai active:scale-90 transition-all duration-150 cursor-pointer"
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
                ref={textareaRef}
                rows={1}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                onPaste={handleTextareaPaste}
                disabled={sending}
                aria-label="Mensagem para o Copiloto mecânico"
                placeholder="Pergunte sobre barulhos, luz no painel, orçamento ou revisões..."
                className="flex-1 min-h-11 max-h-28 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-ai focus:ring-2 focus:ring-ai/15 resize-none transition-all duration-150"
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
                    <Send className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  )
                }
              >
                <span className="hidden sm:inline">Enviar</span>
              </Button>
            </div>
          </form>
        </Card>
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
