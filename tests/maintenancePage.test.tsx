import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import {
  DEFAULT_OWNER_SETTINGS,
  type MaintenanceItem,
  type MaintenanceLog,
  type Vehicle,
} from '../src/domain/types';

const mockCreateExpense = vi.fn();
const mockCreateMaintenanceLog = vi.fn();
const mockCreateMaintenanceItem = vi.fn();
const mockBatchCreateMaintenanceItems = vi.fn();
const mockUpdateMaintenanceItem = vi.fn();
const mockDeleteMaintenanceItem = vi.fn();
const mockUpdateVehicle = vi.fn();
const mockAddOdometerReading = vi.fn();
const mockSaveOwnerSettings = vi.fn();
const mockUploadFileToDrive = vi.fn();
const mockGenerateMaintenancePlanWithAI = vi.fn();

vi.mock('../src/services/firestoreRepo', () => ({
  getOwnerSettings: vi.fn().mockResolvedValue(DEFAULT_OWNER_SETTINGS),
  saveOwnerSettings: (...args: unknown[]) => mockSaveOwnerSettings(...args),
  createExpense: (...args: unknown[]) => mockCreateExpense(...args),
  createMaintenanceLog: (...args: unknown[]) => mockCreateMaintenanceLog(...args),
  createMaintenanceItem: (...args: unknown[]) =>
    mockCreateMaintenanceItem(...args),
  batchCreateMaintenanceItems: (...args: unknown[]) =>
    mockBatchCreateMaintenanceItems(...args),
  updateMaintenanceItem: (...args: unknown[]) =>
    mockUpdateMaintenanceItem(...args),
  deleteMaintenanceItem: (...args: unknown[]) =>
    mockDeleteMaintenanceItem(...args),
  updateVehicle: (...args: unknown[]) => mockUpdateVehicle(...args),
  addOdometerReading: (...args: unknown[]) => mockAddOdometerReading(...args),
}));

vi.mock('../src/services/googleDriveService', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('../src/services/googleDriveService')>();
  return {
    ...original,
    getCachedDriveSession: () => ({
      accessToken: 'drive-token-live',
      expiresAtMs: Date.now() + 300_000,
    }),
    uploadFileToDrive: (...args: unknown[]) => mockUploadFileToDrive(...args),
  };
});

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

const BASE_VEHICLE: Vehicle = {
  id: 'veh-1',
  brand: 'Honda',
  model: 'Civic Touring',
  year: 2022,
  fuelType: 'gasolina',
  transmission: 'cvt',
  currentOdometerKm: 50000,
  lastOdometerDate: '2026-12-09',
  estimatedMonthlyKm: 1000,
  isActive: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-12-09T00:00:00Z',
};

const SAMPLE_ITEMS: MaintenanceItem[] = [
  {
    id: 'item-overdue',
    vehicleId: 'veh-1',
    title: 'Troca de óleo e filtro',
    category: 'motor',
    kind: 'preventive',
    intervalKm: 10000,
    intervalMonths: 12,
    lastDoneKm: 39000,
    lastDoneDate: '2025-12-01',
    nextDueKm: 49500,
    nextDueDate: '2026-12-01',
    priority: 'critical',
    source: 'ai_fipe',
    isActive: true,
    createdAt: '2025-12-01T00:00:00Z',
    updatedAt: '2025-12-01T00:00:00Z',
  },
  {
    id: 'item-upcoming',
    vehicleId: 'veh-1',
    title: 'Alinhamento e balanceamento',
    category: 'pneus',
    kind: 'preventive',
    intervalKm: 10000,
    intervalMonths: 6,
    nextDueKm: 50600,
    nextDueDate: '2027-04-01',
    priority: 'recommended',
    source: 'template',
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'item-doc',
    vehicleId: 'veh-1',
    title: 'IPVA',
    category: 'documento',
    kind: 'document',
    intervalMonths: 12,
    nextDueDate: '2027-08-15',
    priority: 'critical',
    source: 'manual',
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

const SAMPLE_LOGS: MaintenanceLog[] = [
  {
    id: 'log-1',
    vehicleId: 'veh-1',
    itemId: 'item-overdue',
    itemTitle: 'Troca de óleo e filtro',
    date: '2025-12-01',
    odometerKm: 39000,
    cost: 350,
    workshop: 'Oficina Central',
    attachments: [
      {
        driveFileId: 'drive-nf-1',
        name: 'nf-oleo.pdf',
        mimeType: 'application/pdf',
        webViewLink: 'https://drive.google.com/file/d/drive-nf-1/view',
        uploadedAt: '2025-12-01T12:00:00Z',
      },
    ],
    createdAt: '2025-12-01T12:00:00Z',
  },
];

function renderMaintenancePage(refreshMock = vi.fn().mockResolvedValue(undefined)) {
  const authValue: AuthContextValue = {
    user: {
      uid: 'owner-uid-6',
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
    maintenanceLogs: SAMPLE_LOGS,
    expenses: [],
    odometerReadings: [],
    settings: {
      ...DEFAULT_OWNER_SETTINGS,
      geminiApiKey: 'AIzaSyFakeKey123456',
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
            <MemoryRouter initialEntries={['/revisoes']}>
              <AppRoutes />
            </MemoryRouter>
          </VehicleProvider>
        </AuthProvider>
      </ThemeProvider>,
    ),
  };
}

describe('Passo 6 — Módulo de Revisões & Plano de Manutenção Interativo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateExpense.mockResolvedValue({ id: 'exp-new-1' });
    mockCreateMaintenanceLog.mockResolvedValue({ id: 'log-new-1' });
    mockCreateMaintenanceItem.mockResolvedValue({ id: 'item-new-1' });
    mockBatchCreateMaintenanceItems.mockResolvedValue([]);
    mockUpdateMaintenanceItem.mockResolvedValue(undefined);
    mockDeleteMaintenanceItem.mockResolvedValue(undefined);
    mockUpdateVehicle.mockResolvedValue(undefined);
    mockAddOdometerReading.mockResolvedValue({ id: 'odo-new-1' });
    mockUploadFileToDrive.mockResolvedValue({
      driveFileId: 'drive-nf-99',
      name: 'nf-oficina.pdf',
      mimeType: 'application/pdf',
      webViewLink: 'https://drive.google.com/file/d/drive-nf-99/view',
      uploadedAt: '2026-12-09T09:00:00Z',
    });
  });

  it('exibe filtros com contagens, barras de progresso duplas e histórico com link da NF', async () => {
    const user = userEvent.setup();
    renderMaintenancePage();

    expect(
      screen.getByRole('heading', { level: 1, name: /revisões e documentos/i }),
    ).toBeInTheDocument();

    // Barras de progresso (km e data) presentes
    expect(
      screen.getByRole('progressbar', {
        name: /progresso de quilometragem de troca de óleo e filtro/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', {
        name: /progresso de prazo de troca de óleo e filtro/i,
      }),
    ).toBeInTheDocument();

    // Filtra por Documentos -> só aparece IPVA
    await user.click(screen.getByRole('tab', { name: /documentos/i }));
    expect(screen.getByText('IPVA')).toBeInTheDocument();
    expect(
      screen.queryByText('Alinhamento e balanceamento'),
    ).not.toBeInTheDocument();

    // Filtra por Próximos -> aparece Alinhamento
    await user.click(screen.getByRole('tab', { name: /próximos/i }));
    expect(screen.getByText('Alinhamento e balanceamento')).toBeInTheDocument();
    expect(screen.queryByText('IPVA')).not.toBeInTheDocument();

    // Histórico renderizado com link para NF no Google Drive
    expect(screen.getByText(/Oficina Central/i)).toBeInTheDocument();
    const nfLink = screen.getByRole('link', { name: /nf/i });
    expect(nfLink).toHaveAttribute(
      'href',
      'https://drive.google.com/file/d/drive-nf-1/view',
    );
  });

  it('conclui revisão: atualiza odômetro, recalcula próximo ciclo, lança gasto e sobe NF ao Drive', async () => {
    const user = userEvent.setup();
    const { refreshMock } = renderMaintenancePage();

    const completeButtons = screen.getAllByRole('button', {
      name: /concluir revisão/i,
    });
    await user.click(completeButtons[0]);

    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByRole('heading', { name: /concluir revisão/i }),
    ).toBeInTheDocument();

    const kmInput = within(dialog).getByLabelText(/odômetro atual/i);
    await user.clear(kmInput);
    await user.type(kmInput, '50500');

    await user.type(within(dialog).getByLabelText(/valor pago/i), '420');
    await user.type(
      within(dialog).getByLabelText(/oficina \/ seguradora/i),
      'AutoTech',
    );

    const fileInput = dialog.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const nfFile = new File(['PDF-NF'], 'nf-oficina.pdf', {
      type: 'application/pdf',
    });
    await user.upload(fileInput, nfFile);

    await user.click(
      within(dialog).getByRole('button', { name: /confirmar conclusão/i }),
    );

    expect(mockUploadFileToDrive).toHaveBeenCalledWith(
      expect.objectContaining({
        target: 'receipts',
        accessToken: 'drive-token-live',
      }),
    );
    expect(mockCreateExpense).toHaveBeenCalledWith(
      'owner-uid-6',
      expect.objectContaining({
        category: 'manutencao',
        amount: 420,
        odometerKm: 50500,
      }),
    );
    expect(mockCreateMaintenanceLog).toHaveBeenCalledWith(
      'owner-uid-6',
      expect.objectContaining({
        itemId: 'item-overdue',
        odometerKm: 50500,
        expenseId: 'exp-new-1',
      }),
    );
    expect(mockUpdateMaintenanceItem).toHaveBeenCalledWith(
      'owner-uid-6',
      'item-overdue',
      expect.objectContaining({
        lastDoneKm: 50500,
        nextDueKm: 60500,
      }),
    );
    expect(mockUpdateVehicle).toHaveBeenCalledWith(
      'owner-uid-6',
      'veh-1',
      expect.objectContaining({ currentOdometerKm: 50500 }),
    );
    expect(mockAddOdometerReading).toHaveBeenCalledWith(
      'owner-uid-6',
      expect.objectContaining({
        odometerKm: 50500,
        source: 'maintenance',
      }),
    );
    expect(refreshMock).toHaveBeenCalled();
  });

  it('permite criar item manual, editar item existente e excluir item', async () => {
    const user = userEvent.setup();
    renderMaintenancePage();

    // Criar novo item
    await user.click(screen.getByRole('button', { name: /novo item/i }));
    const createDialog = screen.getByRole('dialog');
    await user.type(
      within(createDialog).getByLabelText(/nome do item/i),
      'Troca de palhetas',
    );
    await user.click(
      within(createDialog).getByRole('button', { name: /adicionar ao plano/i }),
    );
    expect(mockCreateMaintenanceItem).toHaveBeenCalledWith(
      'owner-uid-6',
      expect.objectContaining({
        title: 'Troca de palhetas',
        source: 'manual',
      }),
    );

    // Editar item
    await user.click(
      screen.getByRole('button', { name: /editar alinhamento e balanceamento/i }),
    );
    const editDialog = screen.getByRole('dialog');
    const titleInput = within(editDialog).getByLabelText(/nome do item/i);
    await user.clear(titleInput);
    await user.type(titleInput, 'Geometria 3D e rodízio');
    await user.click(
      within(editDialog).getByRole('button', { name: /salvar alterações/i }),
    );
    expect(mockUpdateMaintenanceItem).toHaveBeenCalledWith(
      'owner-uid-6',
      'item-upcoming',
      expect.objectContaining({ title: 'Geometria 3D e rodízio' }),
    );

    // Excluir item
    await user.click(
      screen.getByRole('button', { name: /excluir ipva/i }),
    );
    const deleteDialog = screen.getByRole('dialog');
    await user.click(
      within(deleteDialog).getByRole('button', { name: /^excluir$/i }),
    );
    expect(mockDeleteMaintenanceItem).toHaveBeenCalledWith(
      'owner-uid-6',
      'item-doc',
    );
  });

  it('extrai revisões do PDF do Manual com IA e aplica ao plano', async () => {
    const user = userEvent.setup();
    mockGenerateMaintenancePlanWithAI.mockResolvedValue({
      model: 'gemini-2.5-flash',
      items: [
        {
          vehicleId: 'veh-1',
          title: 'Troca de fluido CVT Honda HCF-2',
          category: 'fluidos',
          kind: 'preventive',
          intervalKm: 40000,
          intervalMonths: 24,
          nextDueKm: 80000,
          nextDueDate: '2028-12-09',
          priority: 'critical',
          source: 'ai_pdf',
          isActive: true,
        },
      ],
    });

    renderMaintenancePage();

    await user.click(
      screen.getByRole('button', { name: /pdf do manual \(ia\)/i }),
    );
    const dialog = screen.getByRole('dialog');

    const pdfInput = dialog.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const manualPdf = new File(['%PDF-1.4 manual'], 'manual-civic.pdf', {
      type: 'application/pdf',
    });
    await user.upload(pdfInput, manualPdf);

    await user.click(
      within(dialog).getByRole('button', { name: /extrair revisões do pdf/i }),
    );

    expect(
      await within(dialog).findByText('Troca de fluido CVT Honda HCF-2'),
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: /aplicar ao meu plano/i }),
    );

    expect(mockGenerateMaintenancePlanWithAI).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: 'AIzaSyFakeKey123456',
        manualPdfBase64: expect.any(String),
      }),
    );
    expect(mockBatchCreateMaintenanceItems).toHaveBeenCalledWith(
      'owner-uid-6',
      expect.arrayContaining([
        expect.objectContaining({ title: 'Troca de fluido CVT Honda HCF-2' }),
      ]),
    );
  });

  it('limpa busca em 1 toque e suporta Drag & Drop e remoção do PDF no modal de manual', async () => {
    const user = userEvent.setup();
    renderMaintenancePage();

    const searchInput = screen.getByLabelText(/buscar revisão ou documento/i);
    await user.type(searchInput, 'IPVA');
    expect(screen.queryByText('Alinhamento e balanceamento')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /limpar busca/i }));
    expect(searchInput).toHaveValue('');
    expect(screen.getByText('Alinhamento e balanceamento')).toBeInTheDocument();

    // Drag & Drop no modal de PDF do Manual
    await user.click(
      screen.getByRole('button', { name: /pdf do manual \(ia\)/i }),
    );
    const dialog = screen.getByRole('dialog');
    const dropzone = within(dialog).getByTestId('manual-pdf-dropzone');
    const pdfFile = new File(['%PDF-1.4 manual'], 'manual-drop.pdf', {
      type: 'application/pdf',
    });

    fireEvent.dragOver(dropzone, { dataTransfer: { files: [pdfFile] } });
    expect(
      within(dialog).getByText(/solte o pdf do manual aqui/i),
    ).toBeInTheDocument();

    fireEvent.drop(dropzone, { dataTransfer: { files: [pdfFile] } });
    expect(within(dialog).getByText('manual-drop.pdf')).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: /remover pdf selecionado/i }),
    );
    expect(within(dialog).queryByText('manual-drop.pdf')).not.toBeInTheDocument();
  });
});
