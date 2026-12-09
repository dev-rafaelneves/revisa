import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { DEFAULT_OWNER_SETTINGS, type Vehicle } from '../src/domain/types';

const mockGetOwnerSettings = vi.fn();
const mockGetActiveVehicle = vi.fn();
const mockListMaintenanceItems = vi.fn();
const mockListMaintenanceLogs = vi.fn();
const mockListExpenses = vi.fn();
const mockListOdometerReadings = vi.fn();

vi.mock('../src/services/firebase', () => ({
  isFirebaseConfigured: () => true,
}));

vi.mock('../src/services/firestoreRepo', () => ({
  getOwnerSettings: (...args: unknown[]) => mockGetOwnerSettings(...args),
  getActiveVehicle: (...args: unknown[]) => mockGetActiveVehicle(...args),
  listMaintenanceItems: (...args: unknown[]) => mockListMaintenanceItems(...args),
  listMaintenanceLogs: (...args: unknown[]) => mockListMaintenanceLogs(...args),
  listExpenses: (...args: unknown[]) => mockListExpenses(...args),
  listOdometerReadings: (...args: unknown[]) => mockListOdometerReadings(...args),
}));

vi.mock('../src/services/fipeService', () => ({
  listFipeBrands: vi.fn().mockResolvedValue([]),
  listFipeModels: vi.fn().mockResolvedValue([]),
  listFipeYears: vi.fn().mockResolvedValue([]),
  getFipeVehicleDetail: vi.fn().mockResolvedValue(null),
}));

import { AppRoutes } from '../src/App';
import { AuthProvider, type AuthContextValue } from '../src/context/AuthContext';
import { ThemeProvider } from '../src/context/ThemeContext';
import { VehicleProvider } from '../src/context/VehicleContext';

const EXISTING_VEHICLE: Vehicle = {
  id: 'veh-existing-1',
  brand: 'Toyota',
  model: 'Corolla XEi',
  year: 2023,
  fuelType: 'flex',
  transmission: 'cvt',
  plate: 'BRA2E19',
  currentOdometerKm: 32500,
  lastOdometerDate: '2026-12-09',
  estimatedMonthlyKm: 1100,
  isActive: true,
  createdAt: '2026-01-01T10:00:00Z',
  updatedAt: '2026-12-09T10:00:00Z',
};

function createAuthValue(
  overrides: Partial<AuthContextValue> = {},
): AuthContextValue {
  return {
    user: {
      uid: 'owner-uid-real-boot',
      email: 'dono@revisa.app',
      displayName: null,
    },
    loading: false,
    error: null,
    isConfigured: true,
    signIn: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(undefined),
    clearError: vi.fn(),
    ...overrides,
  };
}

describe('Regressão de roteamento — Boot Auth → VehicleProvider → Home vs Onboarding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetOwnerSettings.mockResolvedValue(DEFAULT_OWNER_SETTINGS);
    mockGetActiveVehicle.mockResolvedValue(EXISTING_VEHICLE);
    mockListMaintenanceItems.mockResolvedValue([]);
    mockListMaintenanceLogs.mockResolvedValue([]);
    mockListExpenses.mockResolvedValue([]);
    mockListOdometerReadings.mockResolvedValue([]);
  });

  it('aguarda carregamento real do veículo após o Auth resolver sem redirecionar para /onboarding', async () => {
    // Simula a transição real de boot: Auth começa em loading=true, user=null e depois resolve user
    let resolveAuth!: () => void;
    function BootHarness() {
      const [auth, setAuth] = useState<AuthContextValue>(() =>
        createAuthValue({ user: null, loading: true }),
      );
      resolveAuth = () => setAuth(createAuthValue());

      return (
        <ThemeProvider>
          <AuthProvider valueOverride={auth}>
            <VehicleProvider>
              <MemoryRouter initialEntries={['/']}>
                <AppRoutes />
              </MemoryRouter>
            </VehicleProvider>
          </AuthProvider>
        </ThemeProvider>
      );
    }

    render(<BootHarness />);
    expect(screen.getByText(/Verificando sua sessão/i)).toBeInTheDocument();

    // Auth termina: VehicleProvider ainda não rodou useEffect, mas NÃO pode redirecionar para /onboarding
    act(() => {
      resolveAuth();
    });

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Toyota Corolla XEi/i }),
      ).toBeInTheDocument();
    });

    // Garante que nunca caiu na tela de onboarding
    expect(screen.queryByText(/Configurar seu carro/i)).not.toBeInTheDocument();
    expect(mockGetActiveVehicle).toHaveBeenCalledWith('owner-uid-real-boot');
  });

  it('em falha temporária ao carregar do Firestore, mostra Tentar novamente sem redirecionar para /onboarding', async () => {
    const user = userEvent.setup();
    mockGetActiveVehicle
      .mockRejectedValueOnce(new Error('Sem conexão com o Firestore'))
      .mockResolvedValueOnce(EXISTING_VEHICLE);

    render(
      <ThemeProvider>
        <AuthProvider valueOverride={createAuthValue()}>
          <VehicleProvider>
            <MemoryRouter initialEntries={['/']}>
              <AppRoutes />
            </MemoryRouter>
          </VehicleProvider>
        </AuthProvider>
      </ThemeProvider>,
    );

    expect(
      await screen.findByText(/Não foi possível carregar sua garagem/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Configurar seu carro/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /tentar novamente/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Toyota Corolla XEi/i }),
      ).toBeInTheDocument();
    });
  });

  it('redireciona /onboarding para / quando já existe carro, mas libera /onboarding?novo=1 com botão Voltar ao Início', async () => {
    const { unmount } = render(
      <ThemeProvider>
        <AuthProvider valueOverride={createAuthValue()}>
          <VehicleProvider>
            <MemoryRouter initialEntries={['/onboarding']}>
              <AppRoutes />
            </MemoryRouter>
          </VehicleProvider>
        </AuthProvider>
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Toyota Corolla XEi/i }),
      ).toBeInTheDocument();
    });
    expect(screen.queryByText(/Configurar seu carro/i)).not.toBeInTheDocument();
    unmount();

    render(
      <ThemeProvider>
        <AuthProvider valueOverride={createAuthValue()}>
          <VehicleProvider>
            <MemoryRouter initialEntries={['/onboarding?novo=1']}>
              <AppRoutes />
            </MemoryRouter>
          </VehicleProvider>
        </AuthProvider>
      </ThemeProvider>,
    );

    expect(await screen.findByText(/Configurar seu carro/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /voltar ao início/i }),
    ).toHaveAttribute('href', '/');
  });
});
