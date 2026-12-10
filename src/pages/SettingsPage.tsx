import { useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Database,
  Flame,
  Loader2,
  LogOut,
  Palette,
  ShieldCheck,
} from 'lucide-react';
import { GeminiConfigCard } from '../components/settings/GeminiConfigCard';
import { GoogleDriveCard } from '../components/settings/GoogleDriveCard';
import { PushAlertsCard } from '../components/settings/PushAlertsCard';
import { VehicleSettingsCard } from '../components/settings/VehicleSettingsCard';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { SectionHeader } from '../components/ui/SectionHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useVehicle } from '../context/VehicleContext';
import { getFirebaseConfig, isFirebaseConfigured } from '../services/firebase';
import { saveOwnerSettings } from '../services/firestoreRepo';
import { getLocalGeminiApiKey } from '../services/geminiService';
import { isGoogleDriveConfigured } from '../services/googleDriveService';
import { isWebPushConfigured } from '../services/pushService';

function SectionDivider({ code, label }: { code: string; label: string }) {
  return (
    <div className="flex items-center gap-3 pt-2">
      <span className="font-mono-tech text-[10.5px] font-semibold uppercase tracking-[0.16em] text-brand shrink-0">
        {code} //
      </span>
      <span className="font-mono-tech text-[10.5px] font-medium uppercase tracking-[0.16em] text-ink-muted shrink-0">
        {label}
      </span>
      <span aria-hidden="true" className="h-px flex-1 bg-line" />
    </div>
  );
}

export function SettingsPage() {
  const { preference, resolvedTheme } = useTheme();
  const { user, logout } = useAuth();
  const { activeVehicle, maintenanceItems, settings, refresh } = useVehicle();
  const firebaseConfig = getFirebaseConfig();
  const firebaseReady = isFirebaseConfigured(firebaseConfig);
  const swSupported =
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

  const geminiReady = Boolean(
    settings.geminiApiKey?.trim() || getLocalGeminiApiKey(),
  );
  const driveLinked = Boolean(settings.driveFolderIds?.root);
  const driveReady = isGoogleDriveConfigured();
  const pushReady = isWebPushConfigured();

  const [copiedUid, setCopiedUid] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [testingDb, setTestingDb] = useState(false);
  const [highlightedTarget, setHighlightedTarget] = useState<string | null>(
    null,
  );
  const [dbTestFeedback, setDbTestFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const cockpitStatusRef = useRef<HTMLElement | null>(null);

  function handleCockpitMouseMove(event: MouseEvent<HTMLElement>) {
    const el = cockpitStatusRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    el.style.setProperty('--my', `${event.clientY - rect.top}px`);
  }

  function jumpToSubsystem(targetId: string) {
    document
      .getElementById(targetId)
      ?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    setHighlightedTarget(null);
    if (
      typeof window !== 'undefined' &&
      typeof window.requestAnimationFrame === 'function'
    ) {
      window.requestAnimationFrame(() => setHighlightedTarget(targetId));
    } else {
      setHighlightedTarget(targetId);
    }
  }

  async function handleCopyUid() {
    if (!user?.uid || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(user.uid);
      setCopiedUid(true);
      setTimeout(() => setCopiedUid(false), 2000);
    } catch {
      // Ignora erro caso clipboard esteja bloqueado
    }
  }

  async function handleTestFirestore() {
    if (!user?.uid) return;
    setTestingDb(true);
    setDbTestFeedback(null);
    try {
      await saveOwnerSettings(user.uid, { theme: preference });
      setDbTestFeedback({
        ok: true,
        message:
          'Leitura e escrita no Cloud Firestore validadas com sucesso para sua conta!',
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Erro desconhecido no Firestore.';
      setDbTestFeedback({
        ok: false,
        message: `Falha ao acessar Firestore: ${msg}`,
      });
    } finally {
      setTestingDb(false);
    }
  }

  async function handleLogout() {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
    }
  }

  const systemTiles = [
    {
      label: 'Firebase',
      targetId: 'settings-firebase',
      ok: firebaseReady,
      detail: firebaseReady ? firebaseConfig.projectId || 'Ativo' : 'Pendente',
    },
    {
      label: 'Gemini IA',
      targetId: 'settings-gemini',
      ok: geminiReady,
      detail: geminiReady ? 'Chave ativa' : 'Sem chave',
    },
    {
      label: 'Google Drive',
      targetId: 'settings-drive',
      ok: driveLinked,
      detail: driveLinked
        ? 'Pastas prontas'
        : driveReady
          ? 'Pronto p/ conectar'
          : 'Client ID pendente',
    },
    {
      label: 'Web Push',
      targetId: 'settings-push',
      ok: pushReady,
      detail: pushReady ? 'VAPID ativo' : 'VAPID pendente',
    },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Preferências & Integrações"
        title="Ajustes do Revisa"
        subtitle="Gerencie seu veículo, alertas Web Push, chave do Gemini, Google Drive pessoal e conta privada."
      />

      {/* Painel Cockpit Obsidiana de Status do Sistema (clicável para navegar até cada card) */}
      <section
        ref={cockpitStatusRef}
        onMouseMove={handleCockpitMouseMove}
        aria-label="Status dos subsistemas do Revisa"
        className="revisa-spotlight-card relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[var(--cockpit-bg)] text-slate-100 p-4 sm:p-5 shadow-[0_20px_48px_-22px_rgba(9,11,14,0.55)] revisa-enter"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 revisa-hairline-grid opacity-65"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 revisa-cockpit-glow"
        />

        <div className="relative z-10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-slate-400">
              Diagnóstico rápido // Subsistemas
            </span>
            <span className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-emerald-400">
              REVISA v1.0
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {systemTiles.map((tile, index) => (
              <button
                key={tile.label}
                type="button"
                onClick={() => jumpToSubsystem(tile.targetId)}
                style={{ '--item-index': index } as CSSProperties}
                aria-label={`Ir para ${tile.label}: ${tile.detail}`}
                className="revisa-checklist-pop group rounded-xl border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08] hover:border-white/[0.18] hover:-translate-y-0.5 active:scale-[0.98] px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-brand"
              >
                <div className="min-w-0">
                  <div className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-slate-400 group-hover:text-slate-300 transition-colors">
                    {tile.label}
                  </div>
                  <div className="font-mono-tech text-[11px] font-medium text-white truncate mt-0.5">
                    {tile.detail}
                  </div>
                </div>
                <span aria-hidden="true" className="relative flex h-2 w-2 shrink-0">
                  {!tile.ok ? (
                    <span className="absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75 animate-ping" />
                  ) : null}
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      tile.ok
                        ? 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.7)]'
                        : 'bg-amber-400'
                    }`}
                  />
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 01 // Veículo & Alertas */}
      <div className="space-y-4 revisa-enter-delay-1">
        <SectionDivider code="01" label="Veículo & Alertas" />

        <VehicleSettingsCard
          uid={user?.uid}
          vehicle={activeVehicle}
          maintenanceItems={maintenanceItems}
          settings={settings}
          onUpdated={refresh}
        />

        <div
          id="settings-push"
          onAnimationEnd={() => setHighlightedTarget(null)}
          className={`rounded-2xl ${
            highlightedTarget === 'settings-push' ? 'revisa-value-flash' : ''
          }`}
        >
          <PushAlertsCard
            uid={user?.uid}
            settings={settings}
            onSettingsUpdated={refresh}
          />
        </div>
      </div>

      {/* 02 // Integrações */}
      <div className="space-y-4 revisa-enter-delay-1">
        <SectionDivider code="02" label="Integrações" />

        <div
          id="settings-gemini"
          onAnimationEnd={() => setHighlightedTarget(null)}
          className={`rounded-2xl ${
            highlightedTarget === 'settings-gemini' ? 'revisa-value-flash' : ''
          }`}
        >
          <GeminiConfigCard uid={user?.uid} />
        </div>

        <div
          id="settings-drive"
          onAnimationEnd={() => setHighlightedTarget(null)}
          className={`rounded-2xl ${
            highlightedTarget === 'settings-drive' ? 'revisa-value-flash' : ''
          }`}
        >
          <GoogleDriveCard uid={user?.uid} />
        </div>
      </div>

      {/* 03 // Conta & Sistema */}
      <div className="space-y-4 revisa-enter-delay-2">
        <SectionDivider code="03" label="Conta & Sistema" />

        {/* Aparência */}
        <Card elevated>
          <CardHeader
            eyebrow="Interface"
            title="Aparência"
            subtitle={`Preferência: ${preference} • Tema ativo: ${resolvedTheme === 'dark' ? 'Escuro (Obsidiana)' : 'Claro (Porcelana)'}`}
            icon={
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface-subtle text-brand">
                <Palette className="h-4 w-4" />
              </div>
            }
          />
          <div className="mt-4 max-w-sm">
            <ThemeToggle variant="segmented" />
          </div>
        </Card>

        {/* Conta Privada (Single-Owner) */}
        <Card
          elevated
          className={`relative overflow-hidden transition-colors duration-300 ${
            testingDb ? 'border-brand/45' : ''
          }`}
        >
          {testingDb ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] overflow-hidden bg-brand/15"
            >
              <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-emerald-400 to-transparent revisa-scan-shimmer" />
            </div>
          ) : null}

          <CardHeader
            eyebrow="Segurança"
            title="Conta Privada (Single-Owner)"
            subtitle={user?.email ?? 'Sessão autenticada'}
            icon={
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface-subtle text-brand">
                <ShieldCheck className="h-4 w-4" />
              </div>
            }
            action={<StatusBadge tone="ok" label="Autenticado" />}
          />

          {user ? (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle/60 px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-ink-muted">
                    UID do proprietário (Firebase Auth)
                  </div>
                  <code className="font-mono-tech text-xs text-ink break-all">
                    {user.uid}
                  </code>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleCopyUid()}
                  className={
                    copiedUid
                      ? 'border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] text-[var(--status-ok-text)]'
                      : ''
                  }
                  leftIcon={
                    <span
                      key={copiedUid ? 'uid-copied' : 'uid-copy'}
                      className="inline-flex items-center justify-center revisa-icon-swap"
                    >
                      {copiedUid ? (
                        <Check className="h-3.5 w-3.5 text-[var(--status-ok-dot)]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </span>
                  }
                >
                  {copiedUid ? 'Copiado' : 'Copiar UID'}
                </Button>
              </div>

              {dbTestFeedback ? (
                <div
                  role="status"
                  className={`revisa-alert-reveal rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                    dbTestFeedback.ok
                      ? 'border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] text-[var(--status-ok-text)]'
                      : 'border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] text-[var(--status-overdue-text)]'
                  }`}
                >
                  {dbTestFeedback.message}
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={testingDb || !firebaseReady}
                  onClick={() => void handleTestFirestore()}
                  leftIcon={
                    testingDb ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Database className="h-3.5 w-3.5" />
                    )
                  }
                >
                  {testingDb ? 'Testando Firestore...' : 'Testar Firestore'}
                </Button>

                <Button
                  variant="danger"
                  size="sm"
                  disabled={signingOut}
                  onClick={() => void handleLogout()}
                  leftIcon={
                    signingOut ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <LogOut className="h-3.5 w-3.5" />
                    )
                  }
                >
                  {signingOut ? 'Saindo...' : 'Sair da conta'}
                </Button>
              </div>
            </div>
          ) : null}
        </Card>

        {/* Diagnóstico da Infraestrutura */}
        <div
          id="settings-firebase"
          onAnimationEnd={() => setHighlightedTarget(null)}
          className={`grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl ${
            highlightedTarget === 'settings-firebase' ? 'revisa-value-flash' : ''
          }`}
        >
          <Card elevated>
            <CardHeader
              eyebrow="Infraestrutura"
              title="Firebase Hosting & Firestore"
              subtitle={
                firebaseReady
                  ? `Projeto conectado: ${firebaseConfig.projectId}`
                  : 'Configure .env.local com as credenciais do Firebase'
              }
              icon={
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--status-upcoming-border)] bg-[var(--status-upcoming-bg)] text-[var(--status-upcoming-text)]">
                  <Flame className="h-4 w-4" />
                </div>
              }
              action={
                <StatusBadge
                  tone={firebaseReady ? 'ok' : 'upcoming'}
                  label={firebaseReady ? 'Configurado' : 'Pendente'}
                />
              }
            />
          </Card>

          <Card elevated>
            <CardHeader
              eyebrow="App Instalável"
              title="PWA & Service Worker"
              subtitle="Modo injectManifest com precache offline e listener Web Push"
              icon={
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--status-ok-border)] bg-[var(--status-ok-bg)] text-[var(--status-ok-text)]">
                  <Cloud className="h-4 w-4" />
                </div>
              }
              action={
                <StatusBadge
                  tone={swSupported ? 'ok' : 'info'}
                  label={swSupported ? 'Suportado' : 'Ambiente teste'}
                />
              }
            />
          </Card>
        </div>
      </div>
    </div>
  );
}
