import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import {
  DEFAULT_OWNER_SETTINGS,
  type Vehicle,
} from '../src/domain/types';

const mockSaveOwnerSettings = vi.fn();
const mockUpdateVehicle = vi.fn();
const mockTestGeminiConnection = vi.fn();

vi.mock('../src/services/firestoreRepo', () => ({
  getOwnerSettings: vi.fn().mockResolvedValue(DEFAULT_OWNER_SETTINGS),
  saveOwnerSettings: (...args: unknown[]) => mockSaveOwnerSettings(...args),
  updateVehicle: (...args: unknown[]) => mockUpdateVehicle(...args),
  savePushSubscription: vi.fn().mockResolvedValue({}),
  deletePushSubscription: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../src/services/geminiService', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('../src/services/geminiService')>();
  return {
    ...original,
    testGeminiConnection: (...args: unknown[]) =>
      mockTestGeminiConnection(...args),
  };
});

import { AppRoutes } from '../src/App';
import { AuthProvider, type AuthContextValue } from '../src/context/AuthContext';
import { ThemeProvider } from '../src/context/ThemeContext';
import {
  VehicleProvider,
  type VehicleContextValue,
} from '../src/context/VehicleContext';
import {
  buildDeviceSubscriptionId,
  detectDeviceLabel,
  isWebPushConfigured,
  urlBase64ToUint8Array,
} from '../src/services/pushService';

const SAMPLE_VEHICLE: Vehicle = {
  id: 'veh-set-1',
  brand: 'Honda',
  model: 'Civic Touring',
  year: 2022,
  fuelType: 'gasolina',
  transmission: 'cvt',
  plate: 'ABC1D23',
  currentOdometerKm: 48000,
  lastOdometerDate: '2026-12-09',
  estimatedMonthlyKm: 1200,
  manualFile: {
    driveFileId: 'drive-manual-1',
    name: 'manual-civic-2022.pdf',
    mimeType: 'application/pdf',
    webViewLink: 'https://drive.google.com/file/d/drive-manual-1/view',
    uploadedAt: '2026-12-01T10:00:00Z',
  },
  isActive: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-12-09T00:00:00Z',
};

function renderSettings(refreshMock = vi.fn().mockResolvedValue(undefined)) {
  const authValue: AuthContextValue = {
    user: {
      uid: 'owner-uid-10',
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
    activeVehicle: SAMPLE_VEHICLE,
    maintenanceItems: [],
    maintenanceLogs: [],
    expenses: [],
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
            <MemoryRouter initialEntries={['/ajustes']}>
              <AppRoutes />
            </MemoryRouter>
          </VehicleProvider>
        </AuthProvider>
      </ThemeProvider>,
    ),
  };
}

describe('Passo 10 — Web Push Service & Ajustes Completos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSaveOwnerSettings.mockResolvedValue(DEFAULT_OWNER_SETTINGS);
    mockUpdateVehicle.mockResolvedValue(undefined);
    mockTestGeminiConnection.mockResolvedValue({
      success: true,
      model: 'gemini-2.5-flash',
      message: 'Conexão com Gemini validada com sucesso (gemini-2.5-flash)!',
    });
  });

  it('valida helpers puros do serviço Web Push (VAPID base64, ID determinístico e rótulo de dispositivo)', () => {
    const bytes = urlBase64ToUint8Array('SGVsbG8');
    expect(Array.from(bytes)).toEqual([72, 101, 108, 108, 111]);

    const idA = buildDeviceSubscriptionId('https://fcm.googleapis.com/fcm/send/abc');
    const idB = buildDeviceSubscriptionId('https://fcm.googleapis.com/fcm/send/abc');
    const idC = buildDeviceSubscriptionId('https://fcm.googleapis.com/fcm/send/xyz');
    expect(idA).toBe(idB);
    expect(idA).not.toBe(idC);
    expect(idA.startsWith('sub_')).toBe(true);

    expect(
      detectDeviceLabel(
        'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0',
      ),
    ).toBe('Chrome • Android');
    expect(
      detectDeviceLabel(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) Safari/604.1',
      ),
    ).toBe('Safari • iOS');
    expect(isWebPushConfigured('')).toBe(false);
    expect(isWebPushConfigured('BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFg')).toBe(
      true,
    );
  });

  it('permite configurar antecedência de alertas (dias/km), editar veículo e validar chave Gemini em Ajustes', async () => {
    const user = userEvent.setup();
    const { refreshMock } = renderSettings();

    // Link do manual salvo no Drive aparece no card Meu Veículo
    expect(screen.getByRole('link', { name: /abrir no drive/i })).toHaveAttribute(
      'href',
      'https://drive.google.com/file/d/drive-manual-1/view',
    );

    // Salva antecedência de alertas (45 dias / 1500 km)
    const daysInput = screen.getByLabelText(/dias de antecedência/i);
    const kmInput = screen.getByLabelText(/quilometragem de antecedência/i);
    await user.clear(daysInput);
    await user.type(daysInput, '45');
    await user.clear(kmInput);
    await user.type(kmInput, '1500');
    await user.click(
      screen.getByRole('button', { name: /salvar antecedência/i }),
    );

    expect(mockSaveOwnerSettings).toHaveBeenCalledWith(
      'owner-uid-10',
      expect.objectContaining({ alertLeadDays: 45, alertLeadKm: 1500 }),
    );
    expect(refreshMock).toHaveBeenCalled();

    // Edita dados do veículo
    await user.click(
      screen.getByRole('button', { name: /editar dados do veículo/i }),
    );
    const dialog = screen.getByRole('dialog');
    const plateInput = within(dialog).getByLabelText(/placa/i);
    await user.clear(plateInput);
    await user.type(plateInput, 'xyz9k88');
    await user.click(
      within(dialog).getByRole('button', { name: /salvar veículo/i }),
    );

    expect(mockUpdateVehicle).toHaveBeenCalledWith(
      'owner-uid-10',
      'veh-set-1',
      expect.objectContaining({ plate: 'XYZ9K88' }),
    );

    // Configura e testa chave Gemini (padrão BioStats)
    await user.click(
      screen.getByRole('button', { name: /configurar chave da api/i }),
    );
    await user.type(
      screen.getByLabelText(/chave da api do google gemini/i),
      'AIzaSyTestSettings12345',
    );
    await user.click(screen.getByRole('button', { name: /testar conexão/i }));
    expect(
      await screen.findByText(
        /conexão com gemini validada com sucesso \(gemini-2\.5-flash\)/i,
      ),
    ).toBeInTheDocument();
  });

  it('navega pelos tiles interativos de subsistemas e copia UID com feedback', async () => {
    const user = userEvent.setup();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });
    const scrollIntoViewMock = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

    renderSettings();

    await user.click(
      screen.getByRole('button', { name: /ir para gemini ia/i }),
    );
    expect(scrollIntoViewMock).toHaveBeenCalledWith(
      expect.objectContaining({ behavior: 'smooth' }),
    );

    await user.click(screen.getByRole('button', { name: /copiar uid/i }));
    expect(writeTextMock).toHaveBeenCalledWith('owner-uid-10');
    expect(screen.getByRole('button', { name: /copiado/i })).toBeInTheDocument();
  });
});
