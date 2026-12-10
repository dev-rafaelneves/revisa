import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import {
  DEFAULT_OWNER_SETTINGS,
  type MaintenanceItem,
  type OdometerReading,
  type Vehicle,
} from '../src/domain/types';

const mockCreateVehicle = vi.fn();
const mockAddOdometerReading = vi.fn();
const mockBatchCreateMaintenanceItems = vi.fn();
const mockSaveOwnerSettings = vi.fn();
const mockGenerateMaintenancePlanWithAI = vi.fn();

const mockListFipeBrands = vi.fn();
const mockListFipeModels = vi.fn();
const mockListFipeYears = vi.fn();
const mockGetFipeVehicleDetail = vi.fn();

vi.mock('../src/services/firestoreRepo', () => ({
  getOwnerSettings: vi.fn().mockResolvedValue(DEFAULT_OWNER_SETTINGS),
  saveOwnerSettings: (...args: unknown[]) => mockSaveOwnerSettings(...args),
  createVehicle: (...args: unknown[]) => mockCreateVehicle(...args),
  addOdometerReading: (...args: unknown[]) => mockAddOdometerReading(...args),
  batchCreateMaintenanceItems: (...args: unknown[]) =>
    mockBatchCreateMaintenanceItems(...args),
}));

vi.mock('../src/services/fipeService', () => ({
  listFipeBrands: () => mockListFipeBrands(),
  listFipeModels: (brandId: string) => mockListFipeModels(brandId),
  listFipeYears: (brandId: string, modelId: string) =>
    mockListFipeYears(brandId, modelId),
  getFipeVehicleDetail: (brandId: string, modelId: string, yearId: string) =>
    mockGetFipeVehicleDetail(brandId, modelId, yearId),
}));

vi.mock('../src/services/geminiService', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('../src/services/geminiService')>();
  return {
    ...original,
    generateMaintenancePlanWithAI: (...args: unknown[]) =>
      mockGenerateMaintenancePlanWithAI(...args),
  };
});

import { AppRoutes } from '../src/App';
import { AuthProvider, type AuthContextValue } from '../src/context/AuthContext';
import { ThemeProvider } from '../src/context/ThemeContext';
import {
  VehicleProvider,
  type VehicleContextValue,
} from '../src/context/VehicleContext';

function OnboardingHarness({ initialPath = '/' }: { initialPath?: string }) {
  const [activeVehicle, setActiveVehicle] = useState<Vehicle | null>(null);
  const [maintenanceItems, setMaintenanceItems] = useState<MaintenanceItem[]>(
    [],
  );
  const [odometerReadings, setOdometerReadings] = useState<OdometerReading[]>(
    [],
  );

  const authValue: AuthContextValue = {
    user: {
      uid: 'owner-uid-onboarding',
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
    activeVehicle,
    maintenanceItems,
    maintenanceLogs: [],
    expenses: [],
    odometerReadings,
    settings: { ...DEFAULT_OWNER_SETTINGS, geminiApiKey: 'AIzaSyFakeKey12345' },
    loading: false,
    error: null,
    refresh: vi.fn().mockResolvedValue(undefined),
    hydrateAfterOnboarding: (payload) => {
      setActiveVehicle(payload.vehicle);
      setMaintenanceItems(payload.items);
      setOdometerReadings(payload.readings);
    },
  };

  return (
    <ThemeProvider>
      <AuthProvider valueOverride={authValue}>
        <VehicleProvider valueOverride={vehicleValue}>
          <MemoryRouter initialEntries={[initialPath]}>
            <AppRoutes />
          </MemoryRouter>
        </VehicleProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

describe('Passo 5 — Onboarding do Veículo (FIPE + Odômetro/Docs + Plano IA/Curado)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListFipeBrands.mockResolvedValue([
      { codigo: '25', nome: 'Honda' },
      { codigo: '56', nome: 'Toyota' },
    ]);
    mockListFipeModels.mockResolvedValue([
      { codigo: 7900, nome: 'CIVIC Sedan Touring 1.5 Turbo Aut.' },
    ]);
    mockListFipeYears.mockResolvedValue([
      { codigo: '2021-1', nome: '2021 Gasolina' },
    ]);
    mockGetFipeVehicleDetail.mockResolvedValue({
      brand: 'Honda',
      model: 'CIVIC Sedan Touring 1.5 Turbo Aut.',
      year: 2021,
      fuelLabel: 'Gasolina',
      fuelType: 'gasolina',
      transmission: 'automatico',
      fipeCode: '014093-7',
      priceFormatted: 'R$ 154.200,00',
      referenceMonth: 'dezembro de 2026',
    });

    mockCreateVehicle.mockImplementation(
      async (_uid: string, input: Omit<Vehicle, 'id' | 'createdAt' | 'updatedAt'>) => ({
        ...input,
        id: 'veh-created-1',
        createdAt: '2026-12-09T08:00:00Z',
        updatedAt: '2026-12-09T08:00:00Z',
      }),
    );

    mockAddOdometerReading.mockImplementation(
      async (_uid: string, input: Omit<OdometerReading, 'id' | 'createdAt'>) => ({
        ...input,
        id: 'odo-1',
        createdAt: '2026-12-09T08:00:00Z',
      }),
    );

    mockBatchCreateMaintenanceItems.mockImplementation(
      async (
        _uid: string,
        items: Array<Omit<MaintenanceItem, 'id' | 'createdAt' | 'updatedAt'>>,
      ) =>
        items.map((item, idx) => ({
          ...item,
          id: `item-${idx + 1}`,
          createdAt: '2026-12-09T08:00:00Z',
          updatedAt: '2026-12-09T08:00:00Z',
        })),
    );
  });

  it('redireciona 1º acesso sem veículo para /onboarding e conclui fluxo FIPE + Gemini IA até a Home', async () => {
    const user = userEvent.setup();
    mockGenerateMaintenancePlanWithAI.mockResolvedValue({
      model: 'gemini-2.5-flash',
      items: [
        {
          vehicleId: '__draft__',
          title: 'Troca de óleo 0W20 sintético',
          category: 'motor',
          kind: 'preventive',
          intervalKm: 10000,
          intervalMonths: 12,
          nextDueKm: 50000,
          nextDueDate: '2027-12-09',
          priority: 'critical',
          source: 'ai_fipe',
          isActive: true,
        },
      ],
    });

    render(<OnboardingHarness initialPath="/" />);

    // Redirecionado automaticamente para Onboarding Passo 1
    expect(
      await screen.findByText(/qual é o seu carro\?/i),
    ).toBeInTheDocument();

    // Seleciona Marca -> Modelo -> Ano via Tabela FIPE
    await waitFor(() =>
      expect(screen.getByRole('option', { name: 'Honda' })).toBeInTheDocument(),
    );
    await user.selectOptions(screen.getByLabelText(/marca \(fipe\)/i), '25');

    await waitFor(() =>
      expect(
        screen.getByRole('option', {
          name: 'CIVIC Sedan Touring 1.5 Turbo Aut.',
        }),
      ).toBeInTheDocument(),
    );
    await user.selectOptions(screen.getByLabelText(/modelo \(fipe\)/i), '7900');

    await waitFor(() =>
      expect(
        screen.getByRole('option', { name: '2021 Gasolina' }),
      ).toBeInTheDocument(),
    );
    await user.selectOptions(
      screen.getByLabelText(/ano \/ combustível \(fipe\)/i),
      '2021-1',
    );

    expect(await screen.findByText('R$ 154.200,00')).toBeInTheDocument();

    // Avança para Passo 2
    await user.click(
      screen.getByRole('button', { name: /continuar para odômetro/i }),
    );
    expect(
      screen.getByText(/quilometragem e vencimentos fixos/i),
    ).toBeInTheDocument();

    // Validação de odômetro obrigatório
    await user.click(
      screen.getByRole('button', { name: /montar plano de revisões/i }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      /informe a quilometragem atual/i,
    );

    // Preenche odômetro, preset 1.500 km e data de IPVA
    await user.type(screen.getByLabelText(/odômetro atual/i), '45000');
    await user.click(screen.getByRole('button', { name: /1\.500 km/i }));
    await user.type(screen.getByLabelText(/vencimento do ipva/i), '2027-01-20');

    // Avança para Passo 3
    await user.click(
      screen.getByRole('button', { name: /montar plano de revisões/i }),
    );
    expect(
      screen.getByText(/personalizar plano com ia/i),
    ).toBeInTheDocument();

    // Gera com Gemini IA
    await user.click(
      screen.getByRole('button', { name: /gerar plano com gemini ia/i }),
    );
    expect(
      await screen.findByText('Troca de óleo 0W20 sintético'),
    ).toBeInTheDocument();
    expect(screen.getByText(/modelo gemini-2\.5-flash/i)).toBeInTheDocument();
    // 1 item IA + 4 documentos fixos (Seguro, IPVA, Licenciamento, CNH) = 5 itens
    expect(screen.getByText(/5 de 5 selecionados/i)).toBeInTheDocument();

    // Conclui e salva no Firestore
    await user.click(
      screen.getByRole('button', { name: /concluir e entrar no revisa/i }),
    );

    // Cai direto na Home com o carro real cadastrado
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /saúde do seu veículo/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: /Honda CIVIC Sedan Touring 1\.5 Turbo Aut\./i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('45.000 km')).toBeInTheDocument();

    // Confirma persistência completa no Firestore
    expect(mockCreateVehicle).toHaveBeenCalledWith(
      'owner-uid-onboarding',
      expect.objectContaining({
        brand: 'Honda',
        year: 2021,
        currentOdometerKm: 45000,
        estimatedMonthlyKm: 1500,
      }),
    );
    expect(mockAddOdometerReading).toHaveBeenCalledWith(
      'owner-uid-onboarding',
      expect.objectContaining({
        vehicleId: 'veh-created-1',
        odometerKm: 45000,
        source: 'manual',
      }),
    );
    expect(mockBatchCreateMaintenanceItems).toHaveBeenCalledWith(
      'owner-uid-onboarding',
      expect.arrayContaining([
        expect.objectContaining({
          vehicleId: 'veh-created-1',
          title: 'Troca de óleo 0W20 sintético',
        }),
        expect.objectContaining({
          vehicleId: 'veh-created-1',
          title: 'IPVA',
          nextDueDate: '2027-01-20',
        }),
      ]),
    );
  });

  it('permite fallback manual quando FIPE não é usada e salva usando plano curado sem IA', async () => {
    const user = userEvent.setup();
    render(<OnboardingHarness initialPath="/onboarding" />);

    await user.click(screen.getByRole('button', { name: /preencher manual/i }));
    await user.type(screen.getByLabelText(/^marca$/i), 'BYD');
    await user.type(screen.getByLabelText(/^modelo$/i), 'Dolphin GS');
    await user.selectOptions(screen.getByLabelText(/combustível/i), 'eletrico');

    await user.click(
      screen.getByRole('button', { name: /continuar para odômetro/i }),
    );
    await user.type(screen.getByLabelText(/odômetro atual/i), '12000');
    await user.click(
      screen.getByRole('button', { name: /montar plano de revisões/i }),
    );

    // Plano curado para elétrico não deve incluir troca de óleo
    expect(
      screen.queryByText(/troca de óleo e filtro do motor/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/inspeção de pastilhas e discos de freio/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /concluir e entrar no revisa/i }),
    );

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: /BYD Dolphin GS/i,
      }),
    ).toBeInTheDocument();
    expect(mockGenerateMaintenancePlanWithAI).not.toHaveBeenCalled();
  });

  it('suporta estado reativo na lateral Cockpit e Drag & Drop / remoção do PDF no Passo 3', async () => {
    const user = userEvent.setup();
    render(<OnboardingHarness initialPath="/onboarding" />);

    const sidebar = screen.getByLabelText(
      /resumo ao vivo da configuração do veículo/i,
    );
    expect(sidebar).toHaveAttribute('data-onboarding-state', 'idle');

    // Tenta avançar sem preencher veículo -> sidebar entra em estado de erro
    await user.click(
      screen.getByRole('button', { name: /continuar para odômetro/i }),
    );
    expect(sidebar).toHaveAttribute('data-onboarding-state', 'error');

    // Preenche manual -> sidebar vai para ready
    await user.click(screen.getByRole('button', { name: /preencher manual/i }));
    await user.type(screen.getByLabelText(/^marca$/i), 'Fiat');
    await user.type(screen.getByLabelText(/^modelo$/i), 'Pulse Turbo');
    expect(sidebar).toHaveAttribute('data-onboarding-state', 'ready');

    // Avança para Passo 2 e depois Passo 3
    await user.click(
      screen.getByRole('button', { name: /continuar para odômetro/i }),
    );
    await user.type(screen.getByLabelText(/odômetro atual/i), '22000');
    await user.click(
      screen.getByRole('button', { name: /montar plano de revisões/i }),
    );

    // Drag & Drop de PDF válido no dropzone do Passo 3
    const dropzone = screen.getByTestId('pdf-dropzone');
    const pdfFile = new File(['%PDF-1.4 fake manual'], 'manual-pulse.pdf', {
      type: 'application/pdf',
    });
    fireEvent.dragOver(dropzone, { dataTransfer: { files: [pdfFile] } });
    expect(
      screen.getByText(/solte o pdf do manual aqui/i),
    ).toBeInTheDocument();

    fireEvent.drop(dropzone, { dataTransfer: { files: [pdfFile] } });
    expect(screen.getByText('manual-pulse.pdf')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /extrair do manual pdf com ia/i }),
    ).toBeInTheDocument();

    // Remove o PDF anexado pelo botão de remoção rápida
    await user.click(
      screen.getByRole('button', { name: /remover pdf anexado/i }),
    );
    expect(screen.queryByText('manual-pulse.pdf')).not.toBeInTheDocument();
  });
});
