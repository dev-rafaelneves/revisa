import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_OWNER_SETTINGS,
  type Expense,
  type MaintenanceItem,
  type MaintenanceLog,
  type OdometerReading,
  type OwnerSettings,
  type Vehicle,
} from '../domain/types';
import { isFirebaseConfigured } from '../services/firebase';
import {
  getActiveVehicle,
  getOwnerSettings,
  listExpenses,
  listMaintenanceItems,
  listMaintenanceLogs,
  listOdometerReadings,
} from '../services/firestoreRepo';
import { useAuth } from './AuthContext';

export interface VehicleContextValue {
  activeVehicle: Vehicle | null;
  maintenanceItems: MaintenanceItem[];
  maintenanceLogs: MaintenanceLog[];
  expenses: Expense[];
  odometerReadings: OdometerReading[];
  settings: OwnerSettings;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  hydrateAfterOnboarding: (payload: {
    vehicle: Vehicle;
    items: MaintenanceItem[];
    readings: OdometerReading[];
  }) => void;
}

const VehicleContext = createContext<VehicleContextValue | null>(null);

interface VehicleProviderProps {
  children: ReactNode;
  valueOverride?: VehicleContextValue;
}

export function VehicleProvider({
  children,
  valueOverride,
}: VehicleProviderProps) {
  const { user } = useAuth();
  const [activeVehicle, setActiveVehicle] = useState<Vehicle | null>(null);
  const [maintenanceItems, setMaintenanceItems] = useState<MaintenanceItem[]>(
    [],
  );
  const [maintenanceLogs, setMaintenanceLogs] = useState<MaintenanceLog[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [odometerReadings, setOdometerReadings] = useState<OdometerReading[]>(
    [],
  );
  const [settings, setSettings] = useState<OwnerSettings>({
    ...DEFAULT_OWNER_SETTINGS,
  });
  const [loading, setLoading] = useState<boolean>(() =>
    valueOverride ? valueOverride.loading : Boolean(user),
  );
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (valueOverride) return;
    if (!user?.uid || !isFirebaseConfigured()) {
      setActiveVehicle(null);
      setMaintenanceItems([]);
      setMaintenanceLogs([]);
      setExpenses([]);
      setOdometerReadings([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [ownerSettings, vehicle] = await Promise.all([
        getOwnerSettings(user.uid),
        getActiveVehicle(user.uid),
      ]);

      setSettings(ownerSettings);
      setActiveVehicle(vehicle);

      if (vehicle) {
        const [items, logs, vehicleExpenses, readings] = await Promise.all([
          listMaintenanceItems(user.uid, vehicle.id),
          listMaintenanceLogs(user.uid, vehicle.id),
          listExpenses(user.uid, vehicle.id),
          listOdometerReadings(user.uid, vehicle.id),
        ]);
        setMaintenanceItems(items);
        setMaintenanceLogs(logs);
        setExpenses(vehicleExpenses);
        setOdometerReadings(readings);
      } else {
        setMaintenanceItems([]);
        setMaintenanceLogs([]);
        setExpenses([]);
        setOdometerReadings([]);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os dados do veículo.',
      );
    } finally {
      setLoading(false);
    }
  }, [user?.uid, valueOverride]);

  useEffect(() => {
    if (valueOverride) return;
    void refresh();
  }, [refresh, valueOverride]);

  const hydrateAfterOnboarding = useCallback(
    (payload: {
      vehicle: Vehicle;
      items: MaintenanceItem[];
      readings: OdometerReading[];
    }) => {
      setActiveVehicle(payload.vehicle);
      setMaintenanceItems(payload.items);
      setMaintenanceLogs([]);
      setExpenses([]);
      setOdometerReadings(payload.readings);
      setError(null);
      setLoading(false);
    },
    [],
  );

  const value = useMemo<VehicleContextValue>(
    () =>
      valueOverride ?? {
        activeVehicle,
        maintenanceItems,
        maintenanceLogs,
        expenses,
        odometerReadings,
        settings,
        loading,
        error,
        refresh,
        hydrateAfterOnboarding,
      },
    [
      valueOverride,
      activeVehicle,
      maintenanceItems,
      maintenanceLogs,
      expenses,
      odometerReadings,
      settings,
      loading,
      error,
      refresh,
      hydrateAfterOnboarding,
    ],
  );

  return (
    <VehicleContext.Provider value={value}>{children}</VehicleContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useVehicle(): VehicleContextValue {
  const ctx = useContext(VehicleContext);
  if (!ctx) {
    throw new Error('useVehicle deve ser usado dentro de <VehicleProvider>.');
  }
  return ctx;
}
