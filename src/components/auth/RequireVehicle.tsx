import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { Navigate, Outlet } from 'react-router-dom';
import { useVehicle } from '../../context/VehicleContext';
import { BrandLogo } from '../ui/BrandLogo';
import { Button } from '../ui/Button';

export function RequireVehicle() {
  const { activeVehicle, loading, error, refresh } = useVehicle();

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-ink-secondary"
      >
        <BrandLogo size={42} />
        <div className="flex items-center gap-2 text-sm font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-brand" />
          <span>Carregando sua garagem...</span>
        </div>
      </div>
    );
  }

  if (error && !activeVehicle) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
        <div className="max-w-sm rounded-2xl border border-line bg-surface p-6 space-y-3 shadow-sm">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--status-overdue-bg)] text-[var(--status-overdue-text)]">
            <AlertCircle className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-ink">
            Não foi possível carregar sua garagem
          </h2>
          <p className="text-xs text-ink-secondary leading-relaxed">{error}</p>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void refresh()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Tentar novamente
          </Button>
        </div>
      </div>
    );
  }

  if (!activeVehicle) {
    return <Navigate to="/onboarding" replace />;
  }

  return <Outlet />;
}
