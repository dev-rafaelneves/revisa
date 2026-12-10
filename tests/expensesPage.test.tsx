import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { formatIsoDate, addMonthsSafe } from '../src/domain/dateUtils';
import {
  DEFAULT_OWNER_SETTINGS,
  type Expense,
  type Vehicle,
} from '../src/domain/types';

const mockCreateExpense = vi.fn();
const mockUpdateExpense = vi.fn();
const mockDeleteExpense = vi.fn();
const mockUpdateVehicle = vi.fn();
const mockAddOdometerReading = vi.fn();
const mockSaveOwnerSettings = vi.fn();
const mockUploadFileToDrive = vi.fn();

vi.mock('../src/services/firestoreRepo', () => ({
  getOwnerSettings: vi.fn().mockResolvedValue(DEFAULT_OWNER_SETTINGS),
  saveOwnerSettings: (...args: unknown[]) => mockSaveOwnerSettings(...args),
  createExpense: (...args: unknown[]) => mockCreateExpense(...args),
  updateExpense: (...args: unknown[]) => mockUpdateExpense(...args),
  deleteExpense: (...args: unknown[]) => mockDeleteExpense(...args),
  updateVehicle: (...args: unknown[]) => mockUpdateVehicle(...args),
  addOdometerReading: (...args: unknown[]) => mockAddOdometerReading(...args),
}));

vi.mock('../src/services/googleDriveService', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('../src/services/googleDriveService')>();
  return {
    ...original,
    getCachedDriveSession: () => ({
      accessToken: 'drive-token-expenses',
      expiresAtMs: Date.now() + 300_000,
    }),
    uploadFileToDrive: (...args: unknown[]) => mockUploadFileToDrive(...args),
  };
});

import { AppRoutes } from '../src/App';
import { AuthProvider, type AuthContextValue } from '../src/context/AuthContext';
import { ThemeProvider } from '../src/context/ThemeContext';
import {
  VehicleProvider,
  type VehicleContextValue,
} from '../src/context/VehicleContext';

const TODAY_ISO = formatIsoDate(new Date());
const TWO_MONTHS_AGO = addMonthsSafe(TODAY_ISO, -2);
const EIGHT_MONTHS_AGO = addMonthsSafe(TODAY_ISO, -8);

const BASE_VEHICLE: Vehicle = {
  id: 'veh-exp-1',
  brand: 'Toyota',
  model: 'Corolla XEi',
  year: 2022,
  fuelType: 'flex',
  transmission: 'cvt',
  currentOdometerKm: 40500,
  lastOdometerDate: TODAY_ISO,
  estimatedMonthlyKm: 1000,
  isActive: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-12-09T00:00:00Z',
};

const SAMPLE_EXPENSES: Expense[] = [
  {
    id: 'exp-curr-fuel',
    vehicleId: 'veh-exp-1',
    date: TODAY_ISO,
    category: 'combustivel',
    amount: 300,
    odometerKm: 40500,
    description: 'Posto Shell Centro',
    fuelDetails: {
      liters: 50,
      pricePerLiter: 6,
      fuelType: 'gasolina',
      fullTank: true,
    },
    attachments: [
      {
        driveFileId: 'drive-rec-1',
        name: 'cupom-shell.jpg',
        mimeType: 'image/jpeg',
        webViewLink: 'https://drive.google.com/file/d/drive-rec-1/view',
        uploadedAt: '2026-12-09T08:00:00Z',
      },
    ],
    createdAt: '2026-12-09T08:00:00Z',
    updatedAt: '2026-12-09T08:00:00Z',
  },
  {
    id: 'exp-2m-fuel',
    vehicleId: 'veh-exp-1',
    date: TWO_MONTHS_AGO,
    category: 'combustivel',
    amount: 240,
    odometerKm: 39900,
    description: 'Posto Ipiranga Baseline',
    fuelDetails: {
      liters: 40,
      pricePerLiter: 6,
      fuelType: 'gasolina',
      fullTank: true,
    },
    attachments: [],
    createdAt: '2026-10-09T08:00:00Z',
    updatedAt: '2026-10-09T08:00:00Z',
  },
  {
    id: 'exp-8m-ipva',
    vehicleId: 'veh-exp-1',
    date: EIGHT_MONTHS_AGO,
    category: 'ipva',
    amount: 1800,
    description: 'IPVA Cota Única',
    attachments: [],
    createdAt: '2026-04-09T08:00:00Z',
    updatedAt: '2026-04-09T08:00:00Z',
  },
];

function renderExpensesPage(
  refreshMock = vi.fn().mockResolvedValue(undefined),
  initialPath = '/gastos',
) {
  const authValue: AuthContextValue = {
    user: {
      uid: 'owner-uid-7',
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
    maintenanceItems: [],
    maintenanceLogs: [],
    expenses: SAMPLE_EXPENSES,
    odometerReadings: [],
    settings: {
      ...DEFAULT_OWNER_SETTINGS,
      driveFolderIds: {
        root: 'f-root',
        manuals: 'f-manuals',
        receipts: 'f-receipts',
      },
    },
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
            <MemoryRouter initialEntries={[initialPath]}>
              <AppRoutes />
            </MemoryRouter>
          </VehicleProvider>
        </AuthProvider>
      </ThemeProvider>,
    ),
  };
}

describe('Passo 7 — Controle de Gastos, Consumo (km/L) & Dashboard Financeiro', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateExpense.mockResolvedValue({ id: 'exp-created-1' });
    mockUpdateExpense.mockResolvedValue(undefined);
    mockDeleteExpense.mockResolvedValue(undefined);
    mockUpdateVehicle.mockResolvedValue(undefined);
    mockAddOdometerReading.mockResolvedValue({ id: 'odo-fuel-1' });
    mockUploadFileToDrive.mockResolvedValue({
      driveFileId: 'drive-rec-new',
      name: 'cupom-novo.jpg',
      mimeType: 'image/jpeg',
      webViewLink: 'https://drive.google.com/file/d/drive-rec-new/view',
      uploadedAt: '2026-12-09T09:00:00Z',
    });
  });

  it('atualiza KPIs, km/L, R$/km e lista instantaneamente ao trocar de período e exibe comprovante no Drive', async () => {
    const user = userEvent.setup();
    renderExpensesPage();

    // Período Mensal: apenas R$ 300,00 (mas km/L usa baseline de 2 meses atrás => 600 km / 50 L = 12,00 km/L)
    expect(screen.getByText('Posto Shell Centro')).toBeInTheDocument();
    expect(screen.queryByText('IPVA Cota Única')).not.toBeInTheDocument();
    expect(screen.getAllByText(/12,00 km\/L/).length).toBeGreaterThanOrEqual(2);

    const receiptLink = screen.getByRole('link', { name: /comprovante/i });
    expect(receiptLink).toHaveAttribute(
      'href',
      'https://drive.google.com/file/d/drive-rec-1/view',
    );

    // Troca para Trimestral: entra o Posto Ipiranga Baseline (600 km rodados => R$ 540 / 600 km = R$ 0,90/km)
    await user.click(screen.getByRole('tab', { name: 'Trimestral' }));
    expect(screen.getByText('Posto Ipiranga Baseline')).toBeInTheDocument();
    expect(screen.getByText(/R\$\s*0,90\/km/)).toBeInTheDocument();

    // Troca para Anual: entra o IPVA Cota Única (total R$ 2.340,00)
    await user.click(screen.getByRole('tab', { name: 'Anual' }));
    expect(screen.getByText('IPVA Cota Única')).toBeInTheDocument();

    // Filtra por categoria IPVA
    await user.selectOptions(
      screen.getByLabelText(/filtrar por categoria/i),
      'ipva',
    );
    expect(screen.getByText('IPVA Cota Única')).toBeInTheDocument();
    expect(screen.queryByText('Posto Shell Centro')).not.toBeInTheDocument();
  });

  it('registra abastecimento: calcula total e km/L em tempo real, atualiza odômetro e sobe comprovante no Drive', async () => {
    const user = userEvent.setup();
    const { refreshMock } = renderExpensesPage();

    await user.click(screen.getByRole('button', { name: /^abastecer$/i }));
    const dialog = screen.getByRole('dialog');

    // Preenche litros (40) e preço/L (6.25) => valor total auto = 250.00
    await user.type(within(dialog).getByLabelText(/litros/i), '40');
    await user.type(within(dialog).getByLabelText(/preço\/l/i), '6.25');
    expect(within(dialog).getByLabelText(/valor total/i)).toHaveValue(250);

    // Atualiza odômetro para 41000 (+500 km desde 40500 / 40 L = 12,50 km/L)
    const odoInput = within(dialog).getByLabelText(/odômetro/i);
    await user.clear(odoInput);
    await user.type(odoInput, '41000');

    expect(
      within(dialog).getByText(/consumo calculado deste ciclo:\s*12,50 km\/l/i),
    ).toBeInTheDocument();

    // Anexa comprovante para subir em Revisa/Comprovantes/
    const fileInput = dialog.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    await user.upload(
      fileInput,
      new File(['IMG'], 'cupom-novo.jpg', { type: 'image/jpeg' }),
    );

    await user.click(
      within(dialog).getByRole('button', { name: /salvar lançamento/i }),
    );

    expect(mockUploadFileToDrive).toHaveBeenCalledWith(
      expect.objectContaining({
        target: 'receipts',
        accessToken: 'drive-token-expenses',
      }),
    );
    expect(mockCreateExpense).toHaveBeenCalledWith(
      'owner-uid-7',
      expect.objectContaining({
        category: 'combustivel',
        amount: 250,
        odometerKm: 41000,
        fuelDetails: expect.objectContaining({
          liters: 40,
          pricePerLiter: 6.25,
          fullTank: true,
          computedKmPerLiter: 12.5,
        }),
      }),
    );
    expect(mockUpdateVehicle).toHaveBeenCalledWith(
      'owner-uid-7',
      'veh-exp-1',
      expect.objectContaining({ currentOdometerKm: 41000 }),
    );
    expect(mockAddOdometerReading).toHaveBeenCalledWith(
      'owner-uid-7',
      expect.objectContaining({
        odometerKm: 41000,
        source: 'fuel',
      }),
    );
    expect(refreshMock).toHaveBeenCalled();
  });

  it('permite editar e excluir um lançamento existente', async () => {
    const user = userEvent.setup();
    renderExpensesPage();

    await user.click(
      screen.getByRole('button', { name: /editar gasto posto shell centro/i }),
    );
    const editDialog = screen.getByRole('dialog');
    const descInput = within(editDialog).getByLabelText(/descrição/i);
    await user.clear(descInput);
    await user.type(descInput, 'Posto Shell V-Power');
    await user.click(
      within(editDialog).getByRole('button', { name: /salvar alterações/i }),
    );
    expect(mockUpdateExpense).toHaveBeenCalledWith(
      'owner-uid-7',
      'exp-curr-fuel',
      expect.objectContaining({ description: 'Posto Shell V-Power' }),
    );

    await user.click(
      screen.getByRole('button', { name: /excluir gasto posto shell centro/i }),
    );
    const deleteDialog = screen.getByRole('dialog');
    await user.click(
      within(deleteDialog).getByRole('button', { name: /^excluir$/i }),
    );
    expect(mockDeleteExpense).toHaveBeenCalledWith(
      'owner-uid-7',
      'exp-curr-fuel',
    );
  });

  it('desliza o seletor de período, limpa busca em 1 toque e suporta Drag & Drop no comprovante', async () => {
    const user = userEvent.setup();
    renderExpensesPage();

    const indicator = screen.getByTestId('period-active-indicator');
    expect(indicator).toHaveAttribute('data-active-index', '0');

    await user.click(screen.getByRole('tab', { name: 'Anual' }));
    expect(indicator).toHaveAttribute('data-active-index', '3');
    expect(indicator).toHaveStyle({ transform: 'translateX(300%)' });

    // Busca + limpeza em 1 toque
    const searchInput = screen.getByLabelText(/buscar lançamento/i);
    await user.type(searchInput, 'IPVA');
    expect(screen.queryByText('Posto Shell Centro')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /limpar busca/i }));
    expect(searchInput).toHaveValue('');
    expect(screen.getByText('Posto Shell Centro')).toBeInTheDocument();

    // Drag & Drop + remoção rápida no dropzone do comprovante
    await user.click(screen.getByRole('button', { name: /^abastecer$/i }));
    const dialog = screen.getByRole('dialog');
    const dropzone = within(dialog).getByTestId('expense-receipt-dropzone');
    const receiptFile = new File(['JPG'], 'cupom-drop.jpg', {
      type: 'image/jpeg',
    });

    fireEvent.dragOver(dropzone, { dataTransfer: { files: [receiptFile] } });
    expect(
      within(dialog).getByText(/solte o comprovante ou cupom aqui/i),
    ).toBeInTheDocument();

    fireEvent.drop(dropzone, { dataTransfer: { files: [receiptFile] } });
    expect(within(dialog).getByText('cupom-drop.jpg')).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', {
        name: /remover comprovante selecionado/i,
      }),
    );
    expect(
      within(dialog).queryByText('cupom-drop.jpg'),
    ).not.toBeInTheDocument();
  });
});
