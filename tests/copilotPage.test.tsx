import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { addCalendarDays, formatIsoDate } from '../src/domain/dateUtils';
import {
  DEFAULT_OWNER_SETTINGS,
  type CopilotMessage,
  type Expense,
  type MaintenanceItem,
  type MaintenanceLog,
  type Vehicle,
} from '../src/domain/types';

const mockListCopilotMessages = vi.fn();
const mockAddCopilotMessage = vi.fn();
const mockClearCopilotMessages = vi.fn();
const mockAskMechanicalCopilot = vi.fn();

vi.mock('../src/services/firestoreRepo', () => ({
  getOwnerSettings: vi.fn().mockResolvedValue(DEFAULT_OWNER_SETTINGS),
  saveOwnerSettings: vi.fn().mockResolvedValue(DEFAULT_OWNER_SETTINGS),
  listCopilotMessages: (...args: unknown[]) => mockListCopilotMessages(...args),
  addCopilotMessage: (...args: unknown[]) => mockAddCopilotMessage(...args),
  clearCopilotMessages: (...args: unknown[]) =>
    mockClearCopilotMessages(...args),
}));

vi.mock('../src/services/geminiService', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('../src/services/geminiService')>();
  return {
    ...original,
    askMechanicalCopilot: (...args: unknown[]) =>
      mockAskMechanicalCopilot(...args),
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
const PAST_DATE = addCalendarDays(TODAY_ISO, -5);
const SOON_DATE = addCalendarDays(TODAY_ISO, 10);

const BASE_VEHICLE: Vehicle = {
  id: 'veh-cop-1',
  brand: 'Honda',
  model: 'Civic Touring',
  year: 2022,
  fuelType: 'gasolina',
  transmission: 'cvt',
  currentOdometerKm: 52000,
  lastOdometerDate: TODAY_ISO,
  estimatedMonthlyKm: 1200,
  isActive: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: TODAY_ISO,
};

const SAMPLE_ITEMS: MaintenanceItem[] = [
  {
    id: 'm-1',
    vehicleId: 'veh-cop-1',
    title: 'Troca de óleo 0W20',
    category: 'motor',
    kind: 'preventive',
    intervalKm: 10000,
    intervalMonths: 12,
    nextDueKm: 51500,
    nextDueDate: PAST_DATE,
    priority: 'critical',
    source: 'ai_fipe',
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'm-2',
    vehicleId: 'veh-cop-1',
    title: 'Alinhamento e balanceamento',
    category: 'pneus',
    kind: 'preventive',
    intervalKm: 10000,
    intervalMonths: 6,
    nextDueKm: 52500,
    nextDueDate: SOON_DATE,
    priority: 'recommended',
    source: 'template',
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

const SAMPLE_LOGS: MaintenanceLog[] = [
  {
    id: 'log-1',
    vehicleId: 'veh-cop-1',
    itemId: 'm-1',
    itemTitle: 'Revisão de 40.000 km',
    date: '2026-06-15',
    odometerKm: 41000,
    cost: 890,
    attachments: [],
    createdAt: '2026-06-15T12:00:00Z',
  },
];

const SAMPLE_EXPENSES: Expense[] = [
  {
    id: 'exp-1',
    vehicleId: 'veh-cop-1',
    date: TODAY_ISO,
    category: 'combustivel',
    amount: 280,
    odometerKm: 52000,
    description: 'Posto Shell',
    fuelDetails: {
      liters: 45,
      pricePerLiter: 6.22,
      fuelType: 'gasolina',
      fullTank: true,
      computedKmPerLiter: 11.8,
    },
    attachments: [],
    createdAt: '2026-12-09T08:00:00Z',
    updatedAt: '2026-12-09T08:00:00Z',
  },
];

function renderCopilot(geminiApiKey = 'AIzaSyCopilotKey123456') {
  const authValue: AuthContextValue = {
    user: {
      uid: 'owner-uid-9',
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
    expenses: SAMPLE_EXPENSES,
    odometerReadings: [],
    settings: {
      ...DEFAULT_OWNER_SETTINGS,
      geminiApiKey,
    },
    loading: false,
    error: null,
    refresh: vi.fn().mockResolvedValue(undefined),
    hydrateAfterOnboarding: vi.fn(),
  };

  return render(
    <ThemeProvider>
      <AuthProvider valueOverride={authValue}>
        <VehicleProvider valueOverride={vehicleValue}>
          <MemoryRouter initialEntries={['/copiloto']}>
            <AppRoutes />
          </MemoryRouter>
        </VehicleProvider>
      </AuthProvider>
    </ThemeProvider>,
  );
}

describe('Passo 9 — Copiloto Mecânico com IA (Texto + Fotos Contextualizados)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListCopilotMessages.mockResolvedValue([]);
    let msgSeq = 0;
    mockAddCopilotMessage.mockImplementation(
      async (_uid: string, input: Omit<CopilotMessage, 'id' | 'createdAt'>) => {
        msgSeq += 1;
        return {
          ...input,
          id: `msg-${msgSeq}`,
          createdAt: '2026-12-09T09:05:00Z',
        };
      },
    );
    mockClearCopilotMessages.mockResolvedValue(2);
  });

  it('injeta contexto completo do carro ao clicar em chip sugerido, persiste no Firestore e mostra modelo Gemini usado', async () => {
    const user = userEvent.setup();
    mockAskMechanicalCopilot.mockResolvedValue({
      text: '### Riscos de atrasar o óleo\n- O óleo **0W20** perde viscosidade.\n- Agende a troca o quanto antes.',
      model: 'gemini-2.5-flash-lite',
      isTruncated: false,
    });

    renderCopilot();

    // Foco direto no chat (sem faixa de contexto nem aviso de segurança ocupando espaço)
    expect(await screen.findByText(/como posso ajudar/i)).toBeInTheDocument();
    expect(
      screen.queryByText(/contexto enviado automaticamente/i),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/aviso de segurança mecânica/i),
    ).not.toBeInTheDocument();

    // Clica no chip contextualizado sobre o item atrasado
    const overdueChip = screen.getByRole('button', {
      name: /quais os riscos de atrasar "troca de óleo 0w20"/i,
    });
    await user.click(overdueChip);

    expect(
      await screen.findByText(/Riscos de atrasar o óleo/i),
    ).toBeInTheDocument();
    expect(screen.getByText('gemini-2.5-flash-lite')).toBeInTheDocument();

    // Verifica contexto real injetado no prompt
    expect(mockAskMechanicalCopilot).toHaveBeenCalledWith(
      expect.objectContaining({
        apiKey: 'AIzaSyCopilotKey123456',
        context: expect.objectContaining({
          vehicleLabel: 'Honda Civic Touring (cvt)',
          year: 2022,
          realOdometerKm: 52000,
          overdueItems: [expect.stringContaining('Troca de óleo 0W20')],
          upcomingItems: [
            expect.stringContaining('Alinhamento e balanceamento'),
          ],
          recentServices: expect.arrayContaining([
            expect.stringContaining('Revisão de 40.000 km'),
            expect.stringContaining('Posto Shell'),
          ]),
        }),
      }),
    );

    // Persiste tanto a pergunta quanto a resposta no Firestore
    expect(mockAddCopilotMessage).toHaveBeenCalledTimes(2);
    expect(mockAddCopilotMessage).toHaveBeenNthCalledWith(
      2,
      'owner-uid-9',
      expect.objectContaining({
        role: 'assistant',
        modelUsed: 'gemini-2.5-flash-lite',
      }),
    );
  });

  it('permite anexar foto do painel/orçamento, envia imagem ao Gemini e salva miniatura', async () => {
    const user = userEvent.setup();
    mockAskMechanicalCopilot.mockResolvedValue({
      text: 'Essa luz amarela de motor indica alerta de injeção eletrônica.',
      model: 'gemini-2.5-flash',
      isTruncated: false,
    });

    renderCopilot();
    await screen.findByText(/como posso ajudar/i);

    const galleryInput = screen.getByLabelText(/anexar foto da galeria/i);
    const photoFile = new File(['FAKE-JPEG-BYTES'], 'painel.jpg', {
      type: 'image/jpeg',
    });
    await user.upload(galleryInput, photoFile);

    expect(await screen.findByText('painel.jpg')).toBeInTheDocument();

    await user.type(
      screen.getByLabelText(/mensagem para o copiloto mecânico/i),
      'Que luz é essa no meu painel?',
    );
    await user.click(screen.getByRole('button', { name: /enviar mensagem/i }));

    expect(
      await screen.findByText(/alerta de injeção eletrônica/i),
    ).toBeInTheDocument();

    expect(mockAskMechanicalCopilot).toHaveBeenCalledWith(
      expect.objectContaining({
        userMessage: 'Que luz é essa no meu painel?',
        image: expect.objectContaining({
          mimeType: 'image/jpeg',
          base64Data: expect.any(String),
        }),
      }),
    );
    expect(mockAddCopilotMessage).toHaveBeenNthCalledWith(
      1,
      'owner-uid-9',
      expect.objectContaining({
        role: 'user',
        imagePreviewDataUrl: expect.stringContaining('data:image/jpeg;base64,'),
      }),
    );
  });

  it('carrega histórico salvo do Firestore, limpa conversa e avisa quando falta chave Gemini', async () => {
    const user = userEvent.setup();
    mockListCopilotMessages.mockResolvedValue([
      {
        id: 'old-1',
        vehicleId: 'veh-cop-1',
        role: 'user',
        content: 'Pergunta anterior',
        createdAt: '2026-12-08T10:00:00Z',
      },
      {
        id: 'old-2',
        vehicleId: 'veh-cop-1',
        role: 'assistant',
        content: 'Resposta anterior salva',
        modelUsed: 'gemini-2.5-flash',
        createdAt: '2026-12-08T10:00:05Z',
      },
    ]);

    renderCopilot('');

    expect(await screen.findByText('Resposta anterior salva')).toBeInTheDocument();
    expect(
      screen.getByText(/chave da api gemini não configurada/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^limpar$/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: /limpar histórico/i }),
    );

    expect(mockClearCopilotMessages).toHaveBeenCalledWith(
      'owner-uid-9',
      'veh-cop-1',
    );
    expect(
      await screen.findByText(/como posso ajudar/i),
    ).toBeInTheDocument();
  });

  it('copia resposta da IA com feedback visual e aceita Drag & Drop de foto no chat', async () => {
    const user = userEvent.setup();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    mockListCopilotMessages.mockResolvedValue([
      {
        id: 'ai-copy-1',
        vehicleId: 'veh-cop-1',
        role: 'assistant',
        content: 'Verifique a calibragem dos pneus: 32 PSI.',
        modelUsed: 'gemini-3.6-flash',
        createdAt: '2026-12-09T10:00:00Z',
      },
    ]);

    renderCopilot();

    expect(
      await screen.findByText(/Verifique a calibragem dos pneus/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /copiar resposta/i }));
    expect(writeTextMock).toHaveBeenCalledWith(
      'Verifique a calibragem dos pneus: 32 PSI.',
    );
    expect(
      screen.getByRole('button', { name: /resposta copiada/i }),
    ).toBeInTheDocument();

    // Drag & Drop de foto no card do chat
    const chatCard = screen.getByTestId('copilot-chat-card');
    const photoFile = new File(['IMG-DATA'], 'pneu-dianteiro.jpg', {
      type: 'image/jpeg',
    });

    fireEvent.dragOver(chatCard, { dataTransfer: { files: [photoFile] } });
    expect(
      screen.getByText(/solte a foto para analisar com o copiloto/i),
    ).toBeInTheDocument();

    fireEvent.drop(chatCard, { dataTransfer: { files: [photoFile] } });
    expect(await screen.findByText('pneu-dianteiro.jpg')).toBeInTheDocument();
  });
});
