import { Loader2 } from 'lucide-react';
import { Navigate, Outlet } from 'react-router-dom';
import { useVehicle } from '../../context/VehicleContext';
import { BrandLogo } from '../ui/BrandLogo';

export function RequireVehicle() {
  const { activeVehicle, loading } = useVehicle();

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

  if (!activeVehicle) {
    return <Navigate to="/onboarding" replace />;
  }

  return <Outlet />;
}
