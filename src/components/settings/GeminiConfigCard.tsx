import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Pencil,
  Sparkles,
  Trash2,
  Wifi,
  XCircle,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { StatusBadge } from '../ui/StatusBadge';
import {
  getLocalGeminiApiKey,
  isSupportedGeminiModel,
  maskGeminiApiKey,
  removeLocalGeminiApiKey,
  saveLocalGeminiApiKey,
  setActiveGeminiModel,
  testGeminiConnection,
} from '../../services/geminiService';
import {
  getOwnerSettings,
  saveOwnerSettings,
} from '../../services/firestoreRepo';
import { isFirebaseConfigured } from '../../services/firebase';

interface GeminiConfigCardProps {
  uid?: string | null;
}

export function GeminiConfigCard({ uid }: GeminiConfigCardProps) {
  const [savedKey, setSavedKey] = useState<string>(() => getLocalGeminiApiKey());
  const [activeModelLabel, setActiveModelLabel] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [inputKey, setInputKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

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
    let active = true;
    async function hydrateFromFirestore() {
      if (!uid || !isFirebaseConfigured()) return;
      try {
        const settings = await getOwnerSettings(uid);
        if (!active) return;
        if (settings.geminiApiKey) {
          setSavedKey(settings.geminiApiKey);
          saveLocalGeminiApiKey(settings.geminiApiKey);
        }
        if (
          settings.preferredGeminiModel &&
          isSupportedGeminiModel(settings.preferredGeminiModel)
        ) {
          setActiveGeminiModel(settings.preferredGeminiModel);
          setActiveModelLabel(settings.preferredGeminiModel);
        }
      } catch {
        // Mantém fallback local silenciosamente
      }
    }
    void hydrateFromFirestore();
    return () => {
      active = false;
    };
  }, [uid]);

  const hasKey = savedKey.trim().length > 0;

  async function handleTest(keyToTest: string) {
    const trimmed = keyToTest.trim();
    if (!trimmed) {
      setStatusFeedback({
        success: false,
        message: 'Insira uma chave do Gemini para testar.',
      });
      triggerShake();
      return;
    }

    setTesting(true);
    setStatusFeedback(null);
    const result = await testGeminiConnection(trimmed);
    setTesting(false);
    if (result.success && result.model) {
      setActiveModelLabel(result.model);
    } else if (!result.success) {
      triggerShake();
    }
    setStatusFeedback({
      success: result.success,
      message: result.message,
    });
  }

  async function handleSave() {
    const trimmed = inputKey.trim();
    if (!trimmed) {
      setStatusFeedback({
        success: false,
        message: 'A chave da API não pode ficar vazia.',
      });
      triggerShake();
      return;
    }

    setSaving(true);
    setStatusFeedback(null);
    try {
      saveLocalGeminiApiKey(trimmed);
      if (uid && isFirebaseConfigured()) {
        await saveOwnerSettings(uid, {
          geminiApiKey: trimmed,
          preferredGeminiModel: activeModelLabel ?? undefined,
        });
      }
      setSavedKey(trimmed);
      setIsEditing(false);
      setInputKey('');
      setStatusFeedback({
        success: true,
        message: 'Chave Gemini salva com sucesso!',
      });
    } catch (err) {
      setStatusFeedback({
        success: false,
        message:
          err instanceof Error
            ? `Salva localmente, mas houve erro ao sincronizar: ${err.message}`
            : 'Chave salva localmente.',
      });
      setSavedKey(trimmed);
      setIsEditing(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove() {
    setSaving(true);
    setStatusFeedback(null);
    try {
      removeLocalGeminiApiKey();
      if (uid && isFirebaseConfigured()) {
        await saveOwnerSettings(uid, {
          geminiApiKey: '',
          preferredGeminiModel: '',
        });
      }
      setSavedKey('');
      setActiveModelLabel(null);
      setIsEditing(false);
      setInputKey('');
      setStatusFeedback({
        success: true,
        message: 'Chave Gemini removida.',
      });
    } finally {
      setSaving(false);
    }
  }

  function openEditor() {
    setInputKey(savedKey);
    setShowKey(false);
    setStatusFeedback(null);
    setIsEditing(true);
  }

  return (
    <Card
      elevated
      className={`relative overflow-hidden transition-colors duration-300 ${
        testing ? 'border-ai/45' : ''
      }`}
    >
      {testing || saving ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] overflow-hidden bg-ai/15"
        >
          <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-blue-500 to-emerald-400 revisa-scan-shimmer" />
        </div>
      ) : null}

      <CardHeader
        eyebrow="Motor de IA"
        title="Inteligência Artificial (Gemini)"
        subtitle={
          activeModelLabel
            ? `Copiloto mecânico e plano de manutenção • Modelo ativo: ${activeModelLabel}`
            : 'Copiloto mecânico, plano por FIPE e leitura do PDF do manual (cascata automática)'
        }
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-ai-soft text-ai">
            <Sparkles className={`h-5 w-5 ${testing ? 'animate-pulse' : ''}`} />
          </div>
        }
        action={
          <StatusBadge
            tone={hasKey ? 'ok' : 'info'}
            label={hasKey ? 'Ativa' : 'Desativada'}
          />
        }
      />

      <div className="mt-4 space-y-3">
        {statusFeedback ? (
          <div
            role="status"
            className={`revisa-alert-reveal rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-start gap-2 ${
              statusFeedback.success
                ? 'border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] text-[var(--status-ok-text)]'
                : 'border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] text-[var(--status-overdue-text)]'
            }`}
          >
            {statusFeedback.success ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <span>{statusFeedback.message}</span>
          </div>
        ) : null}

        {isEditing ? (
          <div
            onAnimationEnd={() => setIsShaking(false)}
            className={`revisa-alert-reveal space-y-3 rounded-xl border border-line bg-surface-subtle p-3.5 ${
              isShaking ? 'revisa-shake' : ''
            }`}
          >
            <div className="space-y-1.5">
              <label
                htmlFor="gemini-api-key-input"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Chave da API do Google Gemini
              </label>
              <div className="relative">
                <input
                  id="gemini-api-key-input"
                  type={showKey ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  value={inputKey}
                  onChange={(e) => setInputKey(e.target.value)}
                  placeholder="Cole sua chave (ex: AIzaSy...)"
                  className="w-full h-10 rounded-xl border border-line bg-surface pl-3.5 pr-10 font-mono text-xs text-ink placeholder:font-sans placeholder:text-ink-muted focus:outline-none focus:border-ai focus:ring-2 focus:ring-ai/20 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? 'Ocultar chave' : 'Mostrar chave'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle active:scale-90 transition-all cursor-pointer"
                >
                  <span
                    key={showKey ? 'hide-key' : 'show-key'}
                    className="inline-flex items-center justify-center revisa-icon-swap"
                  >
                    {showKey ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={testing || saving}
                onClick={() => void handleTest(inputKey)}
                leftIcon={
                  testing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wifi className="h-3.5 w-3.5" />
                  )
                }
              >
                {testing ? 'Testando cascata...' : 'Testar Conexão'}
              </Button>
              <Button
                variant="ai"
                size="sm"
                disabled={saving || testing}
                onClick={() => void handleSave()}
                leftIcon={
                  saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : undefined
                }
              >
                {saving ? 'Salvando...' : 'Salvar Chave'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsEditing(false);
                  setStatusFeedback(null);
                }}
              >
                Cancelar
              </Button>
            </div>

            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noreferrer"
              className="group inline-flex items-center gap-1.5 text-xs font-medium text-ai hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              <span>Obter chave gratuita no Google AI Studio</span>
            </a>
          </div>
        ) : !hasKey ? (
          <div className="space-y-3">
            <p className="text-xs text-ink-secondary leading-relaxed">
              Adicione sua chave do Google Gemini para ativar o Copiloto
              mecânico (texto e fotos), montar o plano pelo modelo FIPE e
              extrair revisões do PDF do manual. Se um modelo estiver ocupado, a
              cascata troca automaticamente para o próximo.
            </p>
            <Button
              variant="ai"
              size="sm"
              onClick={openEditor}
              leftIcon={<KeyRound className="h-3.5 w-3.5" />}
            >
              Configurar Chave da API
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="h-4 w-4 text-[var(--status-ok-dot)] shrink-0" />
                <code className="text-xs font-mono text-ink truncate">
                  {maskGeminiApiKey(savedKey)}
                </code>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={openEditor}
                  aria-label="Editar chave Gemini"
                  className="group/edit inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:text-ink hover:bg-surface active:scale-90 transition-all cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5 transition-transform duration-200 group-hover/edit:-rotate-12" />
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleRemove()}
                  aria-label="Remover chave Gemini"
                  className="group/del inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:text-[var(--status-overdue-text)] hover:bg-[var(--status-overdue-bg)] active:scale-90 transition-all cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5 transition-transform duration-200 group-hover/del:scale-110" />
                </button>
              </div>
            </div>

            <Button
              variant="secondary"
              size="sm"
              disabled={testing}
              onClick={() => void handleTest(savedKey)}
              leftIcon={
                testing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wifi className="h-3.5 w-3.5" />
                )
              }
            >
              {testing ? 'Testando cascata...' : 'Testar Conexão com Gemini'}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
