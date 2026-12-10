import {
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  LoginCockpitPanel,
  type LoginCockpitState,
} from '../components/auth/LoginCockpitPanel';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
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
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(
    null,
  );
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [isShaking, setIsShaking] = useState(false);

  if (!loading && user) {
    return <Navigate to={redirectTo} replace />;
  }

  const displayedError = localError ?? error;

  const cockpitState: LoginCockpitState = submitting
    ? 'submitting'
    : displayedError
      ? 'error'
      : focusedField === 'password'
        ? 'password'
        : focusedField === 'email'
          ? 'email'
          : 'idle';

  const isErrorState = cockpitState === 'error';
  const mobilePillText =
    cockpitState === 'submitting'
      ? 'Entrando'
      : isErrorState
        ? 'Revisar'
        : cockpitState === 'password'
          ? 'Cofre'
          : 'Ativo';

  function triggerShake() {
    setIsShaking(false);
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => setIsShaking(true));
    } else {
      setIsShaking(true);
    }
  }

  function handlePasswordKeyEvent(event: KeyboardEvent<HTMLInputElement>) {
    if (typeof event.getModifierState === 'function') {
      setCapsLockOn(event.getModifierState('CapsLock'));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError(null);
    clearError();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setLocalError('Preencha seu e-mail e sua senha para entrar.');
      triggerShake();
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
      triggerShake();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink grid grid-cols-1 lg:grid-cols-[1.16fr_0.84fr]">
      {/* Painel Esquerdo (Desktop): Cockpit Precision Showcase acoplado ao formulário */}
      <LoginCockpitPanel state={cockpitState} />

      {/* Painel Direito (Desktop) / Fluxo Principal (Mobile): Cofre de Autenticação */}
      <div className="relative flex flex-col justify-between overflow-hidden px-5 py-6 sm:px-8 lg:px-12 xl:px-16">
        {/* Grade arquitetural sutil com fade radial no fundo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 revisa-canvas-grid opacity-45 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_78%)]"
        />

        {/* Barra superior de utilidade */}
        <header className="relative z-10 w-full max-w-[420px] mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 lg:hidden">
            <BrandLogo size={34} />
            <div className="leading-none">
              <div className="font-display text-base font-bold tracking-tight text-ink">
                Revisa
              </div>
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-ink-muted mt-0.5">
                Garage OS
              </div>
            </div>
          </div>

          <div className="hidden lg:inline-flex items-center gap-2 font-mono-tech text-[11px] uppercase tracking-[0.16em] text-ink-muted">
            <span
              className={`h-1.5 w-1.5 rounded-full transition-colors duration-300 ${
                isErrorState ? 'bg-rose-500' : 'bg-brand'
              }`}
            />
            <span>Acesso privado // 01</span>
          </div>

          <ThemeToggle variant="icon" />
        </header>

        {/* Área central do formulário */}
        <main className="relative z-10 w-full max-w-[420px] mx-auto my-auto py-8 sm:py-10">
          {/* Faixa compacta de assinatura Cockpit no mobile com barra de ignição */}
          <div
            className={`relative overflow-hidden mb-6 lg:hidden rounded-2xl border bg-[var(--cockpit-bg)] px-4 py-3.5 text-slate-100 flex items-center justify-between gap-3 shadow-md revisa-enter transition-colors duration-300 ${
              isErrorState ? 'border-rose-500/35' : 'border-white/[0.08]'
            }`}
          >
            <div className="min-w-0">
              <div
                className={`font-mono-tech text-[10px] uppercase tracking-[0.15em] transition-colors duration-300 ${
                  isErrorState ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                Mecânico de bolso
              </div>
              <div className="font-display text-sm font-semibold tracking-tight text-white mt-0.5 truncate">
                Revisões, consumo e IA no seu ritmo.
              </div>
            </div>
            <span
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono-tech text-[10px] uppercase tracking-[0.12em] transition-colors duration-300 ${
                isErrorState
                  ? 'border-rose-500/35 bg-rose-500/12 text-rose-300'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isErrorState
                    ? 'bg-rose-400'
                    : submitting
                      ? 'bg-emerald-400 animate-ping'
                      : 'bg-emerald-400'
                }`}
              />
              {mobilePillText}
            </span>

            {/* Barra de ignição calibrada na base da faixa mobile */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-white/[0.05] overflow-hidden"
            >
              {submitting ? (
                <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-emerald-400 to-transparent revisa-scan-shimmer" />
              ) : (
                <div
                  className={`h-full w-full revisa-ignition-bar transition-colors duration-300 ${
                    isErrorState
                      ? 'bg-gradient-to-r from-rose-500/30 via-rose-400 to-rose-500'
                      : 'bg-gradient-to-r from-slate-400/25 via-emerald-400/80 to-emerald-400'
                  }`}
                />
              )}
            </div>
          </div>

          <div className="mb-6 revisa-enter">
            <div className="hidden lg:inline-flex items-center gap-2 font-mono-tech text-[10px] uppercase tracking-[0.18em] text-brand mb-2.5">
              <span className="h-px w-5 bg-brand/70" />
              <span>Identificação do proprietário</span>
            </div>
            <h1 className="font-display text-[1.85rem] sm:text-[2rem] font-bold tracking-[-0.03em] leading-tight text-ink">
              Entrar no Revisa
            </h1>
            <p className="mt-1.5 text-sm text-ink-secondary leading-relaxed">
              Seu painel privado para revisões, lembretes antecipados e gastos
              do veículo.
            </p>
          </div>

          <div
            onAnimationEnd={() => setIsShaking(false)}
            className={isShaking ? 'revisa-shake' : undefined}
          >
            <Card elevated className="p-5 sm:p-7 revisa-enter-delay-1">
              {!isConfigured ? (
                <div
                  role="alert"
                  className="mb-5 rounded-xl border border-[var(--status-upcoming-border)] bg-[var(--status-upcoming-bg)] p-3.5 text-xs text-[var(--status-upcoming-text)] flex items-start gap-2.5 revisa-alert-reveal"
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
                  className="mb-5 rounded-xl border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] p-3.5 text-xs font-medium text-[var(--status-overdue-text)] flex items-start gap-2.5 revisa-alert-reveal"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{displayedError}</span>
                </div>
              ) : null}

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <Input
                  id="login-email"
                  name="email"
                  label="E-mail"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  required
                  value={email}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() =>
                    setFocusedField((prev) => (prev === 'email' ? null : prev))
                  }
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (localError) setLocalError(null);
                    if (error) clearError();
                  }}
                  placeholder="seu@email.com"
                  leftIcon={<Mail className="h-4 w-4" />}
                />

                <Input
                  id="login-password"
                  name="password"
                  label="Senha"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => {
                    setFocusedField((prev) =>
                      prev === 'password' ? null : prev,
                    );
                    setCapsLockOn(false);
                  }}
                  onKeyDown={handlePasswordKeyEvent}
                  onKeyUp={handlePasswordKeyEvent}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (localError) setLocalError(null);
                    if (error) clearError();
                  }}
                  placeholder="Digite sua senha"
                  className={capsLockOn ? 'pr-24' : ''}
                  leftIcon={<Lock className="h-4 w-4" />}
                  rightSlot={
                    <div className="flex items-center gap-1">
                      {capsLockOn ? (
                        <span
                          role="status"
                          aria-live="polite"
                          title="Caps Lock ativado"
                          className="revisa-pill-pop inline-flex items-center rounded-md border border-[var(--status-upcoming-border)] bg-[var(--status-upcoming-bg)] px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold uppercase tracking-[0.1em] text-[var(--status-upcoming-text)]"
                        >
                          CAPS
                        </span>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? 'Ocultar senha' : 'Mostrar senha'
                        }
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle active:scale-90 transition-all duration-150 cursor-pointer"
                      >
                        <span
                          key={showPassword ? 'hide' : 'show'}
                          className="inline-flex items-center justify-center revisa-icon-swap"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </span>
                      </button>
                    </div>
                  }
                />

                <div className="pt-1.5">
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
                    rightIcon={
                      !submitting ? (
                        <ArrowRight
                          aria-hidden="true"
                          className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                        />
                      ) : undefined
                    }
                  >
                    {submitting ? 'Entrando...' : 'Entrar'}
                  </Button>
                </div>
              </form>
            </Card>
          </div>

          <div className="mt-5 flex items-center justify-center gap-2 text-xs text-ink-muted revisa-enter-delay-2">
            <ShieldCheck
              aria-hidden="true"
              className="h-3.5 w-3.5 text-brand shrink-0"
            />
            <span>Acesso exclusivo privado • Sem cadastro público</span>
          </div>
        </main>

        {/* Rodapé técnico discreto */}
        <footer className="relative z-10 w-full max-w-[420px] mx-auto flex items-center justify-between text-[10px] font-mono-tech uppercase tracking-[0.14em] text-ink-muted">
          <span>Revisa // Precision</span>
          <span>Firebase Auth • Firestore</span>
        </footer>
      </div>
    </div>
  );
}
