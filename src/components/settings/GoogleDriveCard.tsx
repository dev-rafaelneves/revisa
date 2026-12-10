import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FolderCheck,
  HardDrive,
  Loader2,
  RefreshCw,
  Unlink,
  XCircle,
} from 'lucide-react';
import type { DriveFolderIds } from '../../domain/types';
import { Button } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { StatusBadge } from '../ui/StatusBadge';
import {
  connectGoogleDrive,
  disconnectGoogleDrive,
  getCachedDriveSession,
  isGoogleDriveConfigured,
  loadGoogleIdentityScript,
} from '../../services/googleDriveService';
import {
  getOwnerSettings,
  saveOwnerSettings,
} from '../../services/firestoreRepo';
import { isFirebaseConfigured } from '../../services/firebase';

interface GoogleDriveCardProps {
  uid?: string | null;
}

export function GoogleDriveCard({ uid }: GoogleDriveCardProps) {
  const clientConfigured = isGoogleDriveConfigured();
  const [connectedEmail, setConnectedEmail] = useState<string>('');
  const [folders, setFolders] = useState<DriveFolderIds | null>(null);
  const [hasActiveToken, setHasActiveToken] = useState<boolean>(() =>
    Boolean(getCachedDriveSession()),
  );
  const [connecting, setConnecting] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!clientConfigured) return;
    void loadGoogleIdentityScript().catch(() => {
      // Será recarregado sob demanda ao clicar em Conectar
    });
  }, [clientConfigured]);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      if (!uid || !isFirebaseConfigured()) return;
      try {
        const settings = await getOwnerSettings(uid);
        if (!active) return;
        if (settings.driveConnectedEmail) {
          setConnectedEmail(settings.driveConnectedEmail);
        }
        if (settings.driveFolderIds) {
          setFolders(settings.driveFolderIds);
        }
      } catch {
        // Ignora silenciosamente se offline
      }
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, [uid]);

  const isLinked = Boolean(folders?.root);

  async function handleConnect() {
    setConnecting(true);
    setFeedback(null);
    try {
      const result = await connectGoogleDrive({ prompt: 'consent' });
      setFolders(result.folders);
      setConnectedEmail(result.email ?? connectedEmail);
      setHasActiveToken(true);

      if (uid && isFirebaseConfigured()) {
        await saveOwnerSettings(uid, {
          driveFolderIds: result.folders,
          driveConnectedEmail: result.email ?? connectedEmail,
        });
      }

      setFeedback({
        ok: true,
        message:
          'Google Drive conectado! Pastas Revisa/Manuais e Revisa/Comprovantes prontas.',
      });
    } catch (err) {
      setFeedback({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'Não foi possível conectar ao Google Drive.',
      });
    } finally {
      setConnecting(false);
    }
  }

  async function handleDisconnect() {
    setConnecting(true);
    setFeedback(null);
    try {
      await disconnectGoogleDrive();
      setHasActiveToken(false);
      setFolders(null);
      setConnectedEmail('');
      if (uid && isFirebaseConfigured()) {
        await saveOwnerSettings(uid, {
          driveConnectedEmail: '',
          driveFolderIds: { root: '', manuals: '', receipts: '' },
        });
      }
      setFeedback({
        ok: true,
        message: 'Conexão com o Google Drive removida deste aplicativo.',
      });
    } finally {
      setConnecting(false);
    }
  }

  return (
    <Card
      elevated
      className={`relative overflow-hidden transition-colors duration-300 ${
        connecting ? 'border-brand/45' : ''
      }`}
    >
      {connecting ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] overflow-hidden bg-brand/15"
        >
          <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-emerald-400 to-transparent revisa-scan-shimmer" />
        </div>
      ) : null}

      <CardHeader
        eyebrow="Armazenamento Privado"
        title="Google Drive Pessoal"
        subtitle={
          isLinked
            ? connectedEmail
              ? `Conta vinculada: ${connectedEmail}`
              : 'Pastas Revisa/Manuais e Revisa/Comprovantes configuradas'
            : 'Salve notas fiscais, comprovantes e o PDF do manual direto no seu Drive (escopo drive.file)'
        }
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface-subtle text-brand">
            <HardDrive className="h-5 w-5" />
          </div>
        }
        action={
          <StatusBadge
            tone={
              isLinked
                ? hasActiveToken
                  ? 'ok'
                  : 'upcoming'
                : clientConfigured
                  ? 'info'
                  : 'upcoming'
            }
            label={
              isLinked
                ? hasActiveToken
                  ? 'Conectado'
                  : 'Sessão expirada'
                : clientConfigured
                  ? 'Desconectado'
                  : 'Client ID pendente'
            }
          />
        }
      />

      <div className="mt-4 space-y-3">
        {!clientConfigured ? (
          <div className="rounded-xl border border-[var(--status-upcoming-border)] bg-[var(--status-upcoming-bg)] px-3.5 py-2.5 text-xs text-[var(--status-upcoming-text)]">
            Defina <code>VITE_GOOGLE_DRIVE_CLIENT_ID</code> no{' '}
            <code>.env.local</code> com seu OAuth Client ID Web do Google Cloud
            Console para habilitar o envio de comprovantes e manuais ao Drive.
          </div>
        ) : null}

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

        {isLinked ? (
          <div className="flex flex-wrap gap-2 text-xs text-ink-secondary">
            <span className="revisa-pill-pop inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-subtle px-2.5 py-1">
              <FolderCheck className="h-3.5 w-3.5 text-brand" />
              Revisa/Manuais
            </span>
            <span className="revisa-pill-pop inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-subtle px-2.5 py-1">
              <FolderCheck className="h-3.5 w-3.5 text-brand" />
              Revisa/Comprovantes
            </span>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button
            variant={isLinked ? 'secondary' : 'primary'}
            size="sm"
            disabled={connecting || !clientConfigured}
            onClick={() => void handleConnect()}
            leftIcon={
              connecting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : isLinked ? (
                <RefreshCw className="h-3.5 w-3.5 transition-transform duration-500 group-hover:rotate-180" />
              ) : (
                <HardDrive className="h-3.5 w-3.5" />
              )
            }
          >
            {connecting
              ? 'Conectando...'
              : isLinked
                ? 'Reconectar Google Drive'
                : 'Conectar Google Drive'}
          </Button>

          {isLinked ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={connecting}
              onClick={() => void handleDisconnect()}
              leftIcon={<Unlink className="h-3.5 w-3.5" />}
            >
              Desconectar
            </Button>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
