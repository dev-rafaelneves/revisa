import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
  const { user, loading: authLoading } = useAuth();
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
    valueOverride ? valueOverride.loading : authLoading || Boolean(user),
  );
  const [loadedUid, setLoadedUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  const refresh = useCallback(async () => {
    if (valueOverride) return;
    if (authLoading) return;

    const reqId = ++requestSeqRef.current;
    const uid = user?.uid ?? null;

    if (!uid || !isFirebaseConfigured()) {
      setActiveVehicle(null);
      setMaintenanceItems([]);
      setMaintenanceLogs([]);
      setExpenses([]);
      setOdometerReadings([]);
      setLoadedUid(null);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [ownerSettings, vehicle] = await Promise.all([
        getOwnerSettings(uid),
        getActiveVehicle(uid),
      ]);

      if (requestSeqRef.current !== reqId) return;

      setSettings(ownerSettings);
      setActiveVehicle(vehicle);

      if (vehicle) {
        const [items, logs, vehicleExpenses, readings] = await Promise.all([
          listMaintenanceItems(uid, vehicle.id),
          listMaintenanceLogs(uid, vehicle.id),
          listExpenses(uid, vehicle.id),
          listOdometerReadings(uid, vehicle.id),
        ]);
        if (requestSeqRef.current !== reqId) return;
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
      if (requestSeqRef.current !== reqId) return;
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível carregar os dados do veículo.',
      );
    } finally {
      if (requestSeqRef.current === reqId) {
        setLoadedUid(uid);
        setLoading(false);
      }
    }
  }, [authLoading, user?.uid, valueOverride]);

  useEffect(() => {
    if (valueOverride || authLoading) return;
    void refresh();
  }, [authLoading, refresh, valueOverride]);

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
      setLoadedUid(user?.uid ?? null);
      setError(null);
      setLoading(false);
    },
    [user?.uid],
  );

  // Evita condição de corrida entre o Auth resolver `user` e o `useEffect` iniciar `refresh()`:
  // enquanto o `uid` atual ainda não terminou o 1º carregamento, `loading` já é `true` sincronamente.
  const needsInitialLoadForUser =
    Boolean(user?.uid) &&
    isFirebaseConfigured() &&
    loadedUid !== user?.uid;
  const effectiveLoading = authLoading || loading || needsInitialLoadForUser;

  const value = useMemo<VehicleContextValue>(
    () =>
      valueOverride ?? {
        activeVehicle,
        maintenanceItems,
        maintenanceLogs,
        expenses,
        odometerReadings,
        settings,
        loading: effectiveLoading,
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
      effectiveLoading,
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
