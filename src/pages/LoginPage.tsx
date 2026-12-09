import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { useAuth } from '../context/AuthContext';

interface LocationState {
  from?: string;
}

export function LoginPage() {
  const { user, loading, error, isConfigured, signIn, clearError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? null;
  const redirectTo =
    state?.from && state.from !== '/login' ? state.from : '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  if (!loading && user) {
    return <Navigate to={redirectTo} replace />;
  }

  const displayedError = localError ?? error;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError(null);
    clearError();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setLocalError('Preencha seu e-mail e sua senha para entrar.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn(trimmedEmail, password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : 'Não foi possível entrar. Verifique suas credenciais.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col justify-between px-4 py-6 sm:px-6">
      {/* Barra superior minimalista com botão de tema */}
      <div className="w-full max-w-md mx-auto flex items-center justify-end">
        <ThemeToggle variant="icon" />
      </div>

      {/* Cartão central de acesso privado */}
      <main className="w-full max-w-md mx-auto my-auto py-6">
        <div className="flex flex-col items-center text-center mb-6">
          <BrandLogo size={58} className="shadow-sm" />
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-ink">
            Entrar no Revisa
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Seu mecânico de bolso privado para revisões, lembretes e gastos.
          </p>
        </div>

        <Card className="p-5 sm:p-6">
          {!isConfigured ? (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-[var(--status-upcoming-border)] bg-[var(--status-upcoming-bg)] p-3.5 text-xs text-[var(--status-upcoming-text)] flex items-start gap-2.5"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Firebase não configurado neste ambiente. Preencha as variáveis
                no arquivo <code>.env.local</code> para habilitar o login.
              </span>
            </div>
          ) : null}

          {displayedError ? (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] p-3.5 text-xs font-medium text-[var(--status-overdue-text)] flex items-start gap-2.5"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{displayedError}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-ink-secondary"
              >
                E-mail
              </label>
              <div className="relative">
                <Mail
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted"
                />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="seu@email.com"
                  className="w-full h-11 rounded-xl border border-line bg-surface-subtle pl-10 pr-3.5 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Senha
              </label>
              <div className="relative">
                <Lock
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted"
                />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="Digite sua senha"
                  className="w-full h-11 rounded-xl border border-line bg-surface-subtle pl-10 pr-11 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:text-ink transition-colors cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={submitting || !isConfigured}
              leftIcon={
                submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : undefined
              }
            >
              {submitting ? 'Entrando...' : 'Entrar'}
            </Button>
          </form>
        </Card>

        <div className="mt-5 flex items-center justify-center gap-2 text-xs text-ink-muted">
          <ShieldCheck className="h-3.5 w-3.5 text-brand shrink-0" />
          <span>Acesso exclusivo privado • Sem cadastro público</span>
        </div>
      </main>

      <footer className="text-center text-[11px] text-ink-muted">
        Revisa • Firebase Auth + Cloud Firestore
      </footer>
    </div>
  );
}
