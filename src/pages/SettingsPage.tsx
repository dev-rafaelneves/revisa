import { useState } from 'react';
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

export function SettingsPage() {
  const { preference, resolvedTheme } = useTheme();
  const { user, logout } = useAuth();
  const { activeVehicle, maintenanceItems, settings, refresh } = useVehicle();
  const firebaseConfig = getFirebaseConfig();
  const firebaseReady = isFirebaseConfigured(firebaseConfig);
  const swSupported =
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

  const [copiedUid, setCopiedUid] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [testingDb, setTestingDb] = useState(false);
  const [dbTestFeedback, setDbTestFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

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

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Preferências & Integrações"
        title="Ajustes do Revisa"
        subtitle="Gerencie seu veículo, alertas Web Push, chave do Gemini, Google Drive pessoal e conta privada."
      />

      {/* 1. Meu Veículo & Manual */}
      <VehicleSettingsCard
        uid={user?.uid}
        vehicle={activeVehicle}
        maintenanceItems={maintenanceItems}
        settings={settings}
        onUpdated={refresh}
      />

      {/* 2. Lembretes Antecipados & Web Push */}
      <PushAlertsCard
        uid={user?.uid}
        settings={settings}
        onSettingsUpdated={refresh}
      />

      {/* 3. Inteligência Artificial (Gemini em cascata — padrão BioStats) */}
      <GeminiConfigCard uid={user?.uid} />

      {/* 4. Google Drive Pessoal (GIS drive.file) */}
      <GoogleDriveCard uid={user?.uid} />

      {/* 5. Aparência */}
      <Card>
        <CardHeader
          title="Aparência"
          subtitle={`Preferência: ${preference} • Tema ativo: ${resolvedTheme === 'dark' ? 'Escuro (Slate)' : 'Claro (Apple HIG)'}`}
          icon={
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <Palette className="h-4 w-4" />
            </div>
          }
        />
        <div className="mt-4 max-w-sm">
          <ThemeToggle variant="segmented" />
        </div>
      </Card>

      {/* 6. Conta Privada (Single-Owner) */}
      <Card>
        <CardHeader
          title="Conta Privada (Single-Owner)"
          subtitle={user?.email ?? 'Sessão autenticada'}
          icon={
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <ShieldCheck className="h-4 w-4" />
            </div>
          }
          action={<StatusBadge tone="ok" label="Autenticado" />}
        />

        {user ? (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-ink-muted">
                  UID do proprietário (Firebase Auth)
                </div>
                <code className="text-xs font-mono text-ink break-all">
                  {user.uid}
                </code>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleCopyUid()}
                leftIcon={
                  copiedUid ? (
                    <Check className="h-3.5 w-3.5 text-[var(--status-ok-dot)]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )
                }
              >
                {copiedUid ? 'Copiado' : 'Copiar UID'}
              </Button>
            </div>

            {dbTestFeedback ? (
              <div
                role="status"
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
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
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader
            title="Firebase Hosting & Firestore"
            subtitle={
              firebaseReady
                ? `Projeto conectado: ${firebaseConfig.projectId}`
                : 'Configure .env.local com as credenciais do Firebase'
            }
            icon={
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--status-upcoming-bg)] text-[var(--status-upcoming-text)]">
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

        <Card>
          <CardHeader
            title="PWA & Service Worker"
            subtitle="Modo injectManifest com precache offline e listener Web Push"
            icon={
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--status-ok-bg)] text-[var(--status-ok-text)]">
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
  );
}
