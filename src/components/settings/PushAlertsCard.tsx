import { useEffect, useState, type FormEvent } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Loader2,
  Save,
  Send,
  XCircle,
} from 'lucide-react';
import type { OwnerSettings } from '../../domain/types';
import { saveOwnerSettings } from '../../services/firestoreRepo';
import {
  getCurrentPushSubscription,
  isWebPushConfigured,
  isWebPushSupported,
  sendLocalTestNotification,
  subscribeDeviceToWebPush,
  unsubscribeDeviceFromWebPush,
} from '../../services/pushService';
import { Button } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { StatusBadge } from '../ui/StatusBadge';

interface PushAlertsCardProps {
  uid?: string | null;
  settings: OwnerSettings;
  onSettingsUpdated: () => Promise<void>;
}

export function PushAlertsCard({
  uid,
  settings,
  onSettingsUpdated,
}: PushAlertsCardProps) {
  const supported = isWebPushSupported();
  const vapidReady = isWebPushConfigured();

  const [leadDaysInput, setLeadDaysInput] = useState(
    String(settings.alertLeadDays),
  );
  const [leadKmInput, setLeadKmInput] = useState(String(settings.alertLeadKm));
  const [savingThresholds, setSavingThresholds] = useState(false);

  const [isSubscribed, setIsSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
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

  function triggerSavedFlash() {
    setSavedFlash(false);
    if (
      typeof window !== 'undefined' &&
      typeof window.requestAnimationFrame === 'function'
    ) {
      window.requestAnimationFrame(() => setSavedFlash(true));
    } else {
      setSavedFlash(true);
    }
  }

  useEffect(() => {
    setLeadDaysInput(String(settings.alertLeadDays));
    setLeadKmInput(String(settings.alertLeadKm));
  }, [settings.alertLeadDays, settings.alertLeadKm]);

  useEffect(() => {
    let active = true;
    async function checkSub() {
      const sub = await getCurrentPushSubscription();
      if (active) setIsSubscribed(Boolean(sub));
    }
    void checkSub();
    return () => {
      active = false;
    };
  }, []);

  async function handleSaveThresholds(event: FormEvent) {
    event.preventDefault();
    if (!uid) return;
    setFeedback(null);

    const days = Math.round(Number(leadDaysInput));
    const km = Math.round(Number(leadKmInput));

    if (!Number.isFinite(days) || days < 1 || days > 365) {
      setFeedback({
        ok: false,
        message: 'Informe a antecedência em dias entre 1 e 365.',
      });
      triggerShake();
      return;
    }
    if (!Number.isFinite(km) || km < 100 || km > 20000) {
      setFeedback({
        ok: false,
        message: 'Informe a antecedência em km entre 100 e 20.000.',
      });
      triggerShake();
      return;
    }

    setSavingThresholds(true);
    try {
      await saveOwnerSettings(uid, {
        alertLeadDays: days,
        alertLeadKm: km,
      });
      await onSettingsUpdated();
      triggerSavedFlash();
      setFeedback({
        ok: true,
        message: `Antecedência atualizada: avisaremos com ${days} dias ou ${km.toLocaleString('pt-BR')} km antes.`,
      });
    } catch (err) {
      triggerShake();
      setFeedback({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'Erro ao salvar antecedência dos alertas.',
      });
    } finally {
      setSavingThresholds(false);
    }
  }

  async function handleEnablePush() {
    if (!uid) return;
    setPushBusy(true);
    setFeedback(null);
    try {
      const result = await subscribeDeviceToWebPush(uid);
      setIsSubscribed(true);
      await onSettingsUpdated();
      setFeedback({
        ok: true,
        message: `Web Push ativado em ${result.deviceLabel}! O cron diário do GitHub Actions enviará seus alertas aqui.`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível ativar notificações push.',
      });
    } finally {
      setPushBusy(false);
    }
  }

  async function handleDisablePush() {
    if (!uid) return;
    setPushBusy(true);
    setFeedback(null);
    try {
      await unsubscribeDeviceFromWebPush(uid);
      setIsSubscribed(false);
      await onSettingsUpdated();
      setFeedback({
        ok: true,
        message: 'Notificações Web Push desativadas neste dispositivo.',
      });
    } catch (err) {
      setFeedback({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível desativar notificações push.',
      });
    } finally {
      setPushBusy(false);
    }
  }

  async function handleTestPush() {
    setTestingPush(true);
    setFeedback(null);
    try {
      await sendLocalTestNotification();
      setFeedback({
        ok: true,
        message: 'Notificação de teste enviada para este dispositivo!',
      });
    } catch (err) {
      setFeedback({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'Falha ao enviar notificação de teste.',
      });
    } finally {
      setTestingPush(false);
    }
  }

  const isBusy = pushBusy || testingPush || savingThresholds;

  return (
    <Card
      elevated
      className={`relative overflow-hidden space-y-4 transition-colors duration-300 ${
        isBusy ? 'border-brand/45' : ''
      }`}
    >
      {isBusy ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] overflow-hidden bg-brand/15"
        >
          <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-emerald-400 to-transparent revisa-scan-shimmer" />
        </div>
      ) : null}

      <CardHeader
        eyebrow="Notificações Diárias"
        title="Lembretes Antecipados & Web Push"
        subtitle="Defina a antecedência do status Próximo e ative alertas push gratuitos no celular/desktop"
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--status-upcoming-border)] bg-[var(--status-upcoming-bg)] text-[var(--status-upcoming-text)]">
            <BellRing className="h-5 w-5" />
          </div>
        }
        action={
          <StatusBadge
            tone={isSubscribed ? 'ok' : vapidReady ? 'info' : 'upcoming'}
            label={
              isSubscribed
                ? 'Push ativo'
                : vapidReady
                  ? 'Push desativado'
                  : 'VAPID pendente'
            }
          />
        }
      />

      {feedback ? (
        <div
          role="status"
          className={`revisa-alert-reveal rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-start gap-2 ${
            feedback.ok
              ? 'border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] text-[var(--status-ok-text)]'
              : 'border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] text-[var(--status-overdue-text)]'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          ) : (
            <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.message}</span>
        </div>
      ) : null}

      {/* Configuração de antecedência */}
      <form
        onSubmit={(e) => void handleSaveThresholds(e)}
        onAnimationEnd={() => {
          setIsShaking(false);
          setSavedFlash(false);
        }}
        className={`rounded-xl border border-line bg-surface-subtle/60 p-3.5 space-y-3 ${
          isShaking ? 'revisa-shake' : savedFlash ? 'revisa-value-flash' : ''
        }`}
        noValidate
      >
        <div className="text-xs font-semibold text-ink">
          Antecedência para marcar como &ldquo;Próximo&rdquo;
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label
              htmlFor="alert-lead-days"
              className="block text-xs font-medium text-ink-secondary"
            >
              Dias de antecedência
            </label>
            <input
              id="alert-lead-days"
              type="number"
              min={1}
              max={365}
              value={leadDaysInput}
              onChange={(e) => setLeadDaysInput(e.target.value)}
              className="w-full h-10 rounded-xl border border-line bg-surface px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
            />
          </div>
          <div className="space-y-1">
            <label
              htmlFor="alert-lead-km"
              className="block text-xs font-medium text-ink-secondary"
            >
              Quilometragem de antecedência (km)
            </label>
            <input
              id="alert-lead-km"
              type="number"
              min={100}
              max={20000}
              step={100}
              value={leadKmInput}
              onChange={(e) => setLeadKmInput(e.target.value)}
              className="w-full h-10 rounded-xl border border-line bg-surface px-3 text-sm tabular-nums text-ink focus:outline-none focus:border-brand"
            />
          </div>
        </div>
        <Button
          type="submit"
          variant="secondary"
          size="sm"
          disabled={savingThresholds || !uid}
          leftIcon={
            savingThresholds ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )
          }
        >
          {savingThresholds ? 'Salvando...' : 'Salvar antecedência'}
        </Button>
      </form>

      {/* Ativação de Web Push no aparelho */}
      <div className="space-y-2.5 pt-1">
        {!vapidReady ? (
          <div className="rounded-xl border border-[var(--status-upcoming-border)] bg-[var(--status-upcoming-bg)] px-3.5 py-2.5 text-xs text-[var(--status-upcoming-text)]">
            Defina <code>VITE_VAPID_PUBLIC_KEY</code> no <code>.env.local</code>{' '}
            (veja o <code>SETUP.md</code>) para registrar este aparelho no Web
            Push diário.
          </div>
        ) : null}

        <p className="text-xs text-ink-secondary leading-relaxed">
          No iPhone/iPad (iOS 16.4+), instale o Revisa na Tela de Início pelo
          Safari para habilitar notificações push. No Android e Desktop funciona
          direto no navegador.
        </p>

        <div className="flex flex-wrap gap-2">
          {!isSubscribed ? (
            <Button
              variant="primary"
              size="sm"
              disabled={pushBusy || !supported || !vapidReady || !uid}
              onClick={() => void handleEnablePush()}
              leftIcon={
                pushBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Bell className="h-3.5 w-3.5" />
                )
              }
            >
              {pushBusy ? 'Ativando...' : 'Ativar Web Push neste dispositivo'}
            </Button>
          ) : (
            <>
              <Button
                variant="secondary"
                size="sm"
                disabled={testingPush || pushBusy}
                onClick={() => void handleTestPush()}
                leftIcon={
                  testingPush ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )
                }
              >
                {testingPush ? 'Enviando...' : 'Enviar notificação de teste'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={pushBusy}
                onClick={() => void handleDisablePush()}
                leftIcon={<BellOff className="h-3.5 w-3.5" />}
              >
                Desativar neste dispositivo
              </Button>
            </>
          )}
        </div>
      </div>
    </Card>
  );
}
