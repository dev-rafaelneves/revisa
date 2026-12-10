import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { addCalendarDays, formatIsoDate } from '../src/domain/dateUtils';
import {
  DEFAULT_OWNER_SETTINGS,
  type Expense,
  type MaintenanceItem,
  type Vehicle,
} from '../src/domain/types';

const mockUpdateVehicle = vi.fn();
const mockAddOdometerReading = vi.fn();
const mockCreateExpense = vi.fn();
const mockCreateMaintenanceItem = vi.fn();
const mockCreateMaintenanceLog = vi.fn();
const mockUpdateMaintenanceItem = vi.fn();

vi.mock('../src/services/firestoreRepo', () => ({
  getOwnerSettings: vi.fn().mockResolvedValue(DEFAULT_OWNER_SETTINGS),
  saveOwnerSettings: vi.fn().mockResolvedValue(DEFAULT_OWNER_SETTINGS),
  updateVehicle: (...args: unknown[]) => mockUpdateVehicle(...args),
  addOdometerReading: (...args: unknown[]) => mockAddOdometerReading(...args),
  createExpense: (...args: unknown[]) => mockCreateExpense(...args),
  createMaintenanceItem: (...args: unknown[]) =>
    mockCreateMaintenanceItem(...args),
  createMaintenanceLog: (...args: unknown[]) => mockCreateMaintenanceLog(...args),
  updateMaintenanceItem: (...args: unknown[]) =>
    mockUpdateMaintenanceItem(...args),
}));

import { AppRoutes } from '../src/App';
import { AuthProvider, type AuthContextValue } from '../src/context/AuthContext';
import { ThemeProvider } from '../src/context/ThemeContext';
import {
  VehicleProvider,
  type VehicleContextValue,
} from '../src/context/VehicleContext';

const TODAY_ISO = formatIsoDate(new Date());
const FIFTEEN_DAYS_AGO = addCalendarDays(TODAY_ISO, -15);
const PAST_DATE = addCalendarDays(TODAY_ISO, -5);
const SOON_DATE = addCalendarDays(TODAY_ISO, 10);
const FAR_DATE = addCalendarDays(TODAY_ISO, 200);

const BASE_VEHICLE: Vehicle = {
  id: 'veh-home-1',
  brand: 'Honda',
  model: 'Civic Touring',
  year: 2022,
  fuelType: 'gasolina',
  plate: 'ABC1D23',
  currentOdometerKm: 50000,
  lastOdometerDate: FIFTEEN_DAYS_AGO,
  estimatedMonthlyKm: 1500,
  isActive: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: FIFTEEN_DAYS_AGO,
};

const SAMPLE_ITEMS: MaintenanceItem[] = [
  {
    id: 'm-overdue',
    vehicleId: 'veh-home-1',
    title: 'Troca de óleo do motor',
    category: 'motor',
    kind: 'preventive',
    intervalKm: 10000,
    intervalMonths: 12,
    nextDueKm: 49800,
    nextDueDate: PAST_DATE,
    priority: 'critical',
    source: 'ai_fipe',
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'm-upcoming',
    vehicleId: 'veh-home-1',
    title: 'IPVA',
    category: 'documento',
    kind: 'document',
    intervalMonths: 12,
    nextDueDate: SOON_DATE,
    priority: 'critical',
    source: 'manual',
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'm-ok',
    vehicleId: 'veh-home-1',
    title: 'Velas de ignição',
    category: 'motor',
    kind: 'preventive',
    intervalKm: 30000,
    intervalMonths: 36,
    nextDueKm: 80000,
    nextDueDate: FAR_DATE,
    priority: 'recommended',
    source: 'template',
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

const SAMPLE_EXPENSES: Expense[] = [
  {
    id: 'e-curr',
    vehicleId: 'veh-home-1',
    date: TODAY_ISO,
    category: 'combustivel',
    amount: 300,
    odometerKm: 50000,
    description: 'Posto Shell',
    fuelDetails: {
      liters: 50,
      pricePerLiter: 6,
      fuelType: 'gasolina',
      fullTank: true,
    },
    attachments: [],
    createdAt: '2026-12-09T08:00:00Z',
    updatedAt: '2026-12-09T08:00:00Z',
  },
  {
    id: 'e-prev',
    vehicleId: 'veh-home-1',
    date: FIFTEEN_DAYS_AGO,
    category: 'combustivel',
    amount: 240,
    odometerKm: 49400,
    description: 'Posto Ipiranga',
    fuelDetails: {
      liters: 40,
      pricePerLiter: 6,
      fuelType: 'gasolina',
      fullTank: true,
    },
    attachments: [],
    createdAt: '2026-11-24T08:00:00Z',
    updatedAt: '2026-11-24T08:00:00Z',
  },
];

function renderHome(refreshMock = vi.fn().mockResolvedValue(undefined)) {
  const authValue: AuthContextValue = {
    user: {
      uid: 'owner-uid-8',
      email: 'dono@revisa.app',
      displayName: null,
    },
    loading: false,
    error: null,
    isConfigured: true,
    signIn: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(undefined),
    clearError: vi.fn(),
  };

  const vehicleValue: VehicleContextValue = {
    activeVehicle: BASE_VEHICLE,
    maintenanceItems: SAMPLE_ITEMS,
    maintenanceLogs: [],
    expenses: SAMPLE_EXPENSES,
    odometerReadings: [],
    settings: DEFAULT_OWNER_SETTINGS,
    loading: false,
    error: null,
    refresh: refreshMock,
    hydrateAfterOnboarding: vi.fn(),
  };

  return {
    refreshMock,
    ...render(
      <ThemeProvider>
        <AuthProvider valueOverride={authValue}>
          <VehicleProvider valueOverride={vehicleValue}>
            <MemoryRouter initialEntries={['/']}>
              <AppRoutes />
            </MemoryRouter>
          </VehicleProvider>
        </AuthProvider>
      </ThemeProvider>,
    ),
  };
}

describe('Passo 8 — Tela Início (Painel de Saúde do Carro) & Central de Alertas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateVehicle.mockResolvedValue(undefined);
    mockAddOdometerReading.mockResolvedValue({ id: 'odo-new' });
    mockCreateExpense.mockResolvedValue({ id: 'exp-new' });
    mockCreateMaintenanceItem.mockResolvedValue({ id: 'item-new' });
    mockCreateMaintenanceLog.mockResolvedValue({ id: 'log-new' });
    mockUpdateMaintenanceItem.mockResolvedValue(undefined);
  });

  it('exibe odômetro real + projetado, semáforo, central de alertas e resumo financeiro do mês + último km/L', () => {
    renderHome();

    expect(screen.getByText('50.000 km')).toBeInTheDocument();
    expect(screen.getByText(/km estimados/i)).toBeInTheDocument();

    // Central de alertas mostra os itens prioritários (atrasado + próximo)
    expect(screen.getByText('Troca de óleo do motor')).toBeInTheDocument();
    expect(screen.getByText('IPVA')).toBeInTheDocument();
    expect(screen.queryByText('Velas de ignição')).not.toBeInTheDocument();

    // Resumo financeiro do mês + último km/L (600 km / 50 L = 12,00 km/L)
    expect(screen.getByText('Posto Shell')).toBeInTheDocument();
    expect(screen.getAllByText(/12,00 km\/L/).length).toBeGreaterThanOrEqual(1);
  });

  it('atualiza o odômetro em 1 toque pelo QuickOdometerModal e persiste no Firestore', async () => {
    const user = userEvent.setup();
    const { refreshMock } = renderHome();

    await user.click(screen.getByRole('button', { name: /atualizar odômetro/i }));
    const dialog = screen.getByRole('dialog');

    const kmInput = within(dialog).getByLabelText(/quilometragem atual no painel/i);
    await user.clear(kmInput);
    await user.type(kmInput, '51200');
    await user.click(within(dialog).getByRole('button', { name: /\+500 km/i }));
    expect(kmInput).toHaveValue(51700);

    await user.click(
      within(dialog).getByRole('button', { name: /salvar odômetro/i }),
    );

    expect(mockUpdateVehicle).toHaveBeenCalledWith(
      'owner-uid-8',
      'veh-home-1',
      expect.objectContaining({ currentOdometerKm: 51700 }),
    );
    expect(mockAddOdometerReading).toHaveBeenCalledWith(
      'owner-uid-8',
      expect.objectContaining({
        vehicleId: 'veh-home-1',
        odometerKm: 51700,
        source: 'manual',
      }),
    );
    expect(refreshMock).toHaveBeenCalled();
  });

  it('abre atalhos rápidos (+ Abastecer, + Gasto, + Revisão) e conclusão rápida de alerta direto na Home', async () => {
    const user = userEvent.setup();
    renderHome();

    // + Abastecer
    await user.click(screen.getByRole('button', { name: /\+ abastecer/i }));
    expect(
      within(screen.getByRole('dialog')).getByRole('heading', {
        name: /registrar abastecimento/i,
      }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /fechar modal/i }));

    // + Gasto
    await user.click(screen.getByRole('button', { name: /\+ gasto/i }));
    expect(
      within(screen.getByRole('dialog')).getByRole('heading', {
        name: /novo gasto do veículo/i,
      }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /fechar modal/i }));

    // + Revisão
    await user.click(screen.getByRole('button', { name: /\+ revisão/i }));
    expect(
      within(screen.getByRole('dialog')).getByRole('heading', {
        name: /novo item de manutenção/i,
      }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /fechar modal/i }));

    // Concluir alerta direto da Central de Alertas
    await user.click(screen.getByRole('button', { name: /^concluir$/i }));
    expect(
      within(screen.getByRole('dialog')).getByRole('heading', {
        name: /concluir revisão/i,
      }),
    ).toBeInTheDocument();
  });

  it('ao clicar no card Atrasados do semáforo abre Revisões já filtrado em Atrasados', async () => {
    const user = userEvent.setup();
    renderHome();

    await user.click(screen.getByRole('link', { name: /atrasados/i }));
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /revisões e documentos/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: /atrasados/i }),
    ).toHaveAttribute('aria-selected', 'true');
  });

  it('reflete estado de saúde no Hero Cockpit e valida odômetro vazio no QuickOdometerModal', async () => {
    const user = userEvent.setup();
    renderHome();

    const hero = screen.getByRole('region', {
      name: /painel do veículo ativo/i,
    });
    expect(hero).toHaveAttribute('data-health-status', 'overdue');
    // 1 ok + 1 upcoming*0.5 em 3 itens = 50%
    expect(hero).toHaveAttribute('data-health-score', '50');

    await user.click(screen.getByRole('button', { name: /atualizar odômetro/i }));
    const dialog = screen.getByRole('dialog');
    const kmInput = within(dialog).getByLabelText(/quilometragem atual no painel/i);
    await user.clear(kmInput);
    await user.click(
      within(dialog).getByRole('button', { name: /salvar odômetro/i }),
    );
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      /informe uma quilometragem válida/i,
    );
  });
});
