import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { DEFAULT_OWNER_SETTINGS } from '../src/domain/types';

vi.mock('../src/services/firestoreRepo', () => ({
  getOwnerSettings: vi.fn().mockResolvedValue(DEFAULT_OWNER_SETTINGS),
  saveOwnerSettings: vi.fn().mockResolvedValue(DEFAULT_OWNER_SETTINGS),
  listCopilotMessages: vi.fn().mockResolvedValue([]),
  addCopilotMessage: vi.fn(),
  clearCopilotMessages: vi.fn().mockResolvedValue(0),
}));

import { AppRoutes } from '../src/App';
import { AuthProvider, type AuthContextValue } from '../src/context/AuthContext';
import { ThemeProvider } from '../src/context/ThemeContext';
import {
  VehicleProvider,
  type VehicleContextValue,
} from '../src/context/VehicleContext';

function createVehicleMock(): VehicleContextValue {
  return {
    activeVehicle: {
      id: 'veh-test-1',
      brand: 'Honda',
      model: 'Civic Touring',
      year: 2022,
      fuelType: 'gasolina',
      currentOdometerKm: 42000,
      lastOdometerDate: '2026-12-08',
      estimatedMonthlyKm: 1200,
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    maintenanceItems: [],
    maintenanceLogs: [],
    expenses: [],
    odometerReadings: [],
    settings: DEFAULT_OWNER_SETTINGS,
    loading: false,
    error: null,
    refresh: vi.fn().mockResolvedValue(undefined),
    hydrateAfterOnboarding: vi.fn(),
  };
}

function createAuthenticatedMock(): AuthContextValue {
  return {
    user: {
      uid: 'owner-uid-123',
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
}

function renderAt(
  initialEntry = '/',
  authOverride = createAuthenticatedMock(),
  vehicleOverride = createVehicleMock(),
) {
  return {
    authOverride,
    vehicleOverride,
    ...render(
      <ThemeProvider>
        <AuthProvider valueOverride={authOverride}>
          <VehicleProvider valueOverride={vehicleOverride}>
            <MemoryRouter initialEntries={[initialEntry]}>
              <AppRoutes />
            </MemoryRouter>
          </VehicleProvider>
        </AuthProvider>
      </ThemeProvider>,
    ),
  };
}

describe('AppShell responsivo e navegação entre as 5 abas', () => {
  it('renderiza as 5 abas na navegação lateral e na barra inferior', () => {
    renderAt('/');

    const desktopNav = screen.getByRole('complementary', {
      name: /navegação principal/i,
    });
    const mobileNav = screen.getByRole('navigation', {
      name: /navegação inferior/i,
    });

    expect(within(desktopNav).getAllByRole('link')).toHaveLength(5);
    expect(within(mobileNav).getAllByRole('link')).toHaveLength(5);
    expect(
      screen.getByRole('heading', { level: 1, name: /saúde do seu veículo/i }),
    ).toBeInTheDocument();
  });

  it('navega entre todas as 5 abas atualizando conteúdo e aria-current', async () => {
    const user = userEvent.setup();
    renderAt('/');

    const mobileNav = screen.getByRole('navigation', {
      name: /navegação inferior/i,
    });

    // Aba 2: Revisões
    await user.click(within(mobileNav).getByRole('link', { name: 'Revisões' }));
    expect(
      screen.getByRole('heading', { level: 1, name: /revisões e documentos/i }),
    ).toBeInTheDocument();
    expect(
      within(mobileNav).getByRole('link', { name: 'Revisões' }),
    ).toHaveAttribute('aria-current', 'page');

    // Aba 3: Gastos
    await user.click(within(mobileNav).getByRole('link', { name: 'Gastos' }));
    expect(
      screen.getByRole('heading', { level: 1, name: /controle de gastos/i }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Anual' }));
    expect(screen.getByRole('tab', { name: 'Anual' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    // Aba 4: Copiloto IA
    await user.click(within(mobileNav).getByRole('link', { name: 'Copiloto' }));
    expect(
      screen.getByRole('heading', { level: 1, name: /copiloto mecânico/i }),
    ).toBeInTheDocument();

    // Aba 5: Ajustes
    await user.click(within(mobileNav).getByRole('link', { name: 'Ajustes' }));
    expect(
      screen.getByRole('heading', { level: 1, name: /ajustes do revisa/i }),
    ).toBeInTheDocument();

    // Volta para Início
    await user.click(within(mobileNav).getByRole('link', { name: 'Início' }));
    expect(
      screen.getByRole('heading', { level: 1, name: /saúde do seu veículo/i }),
    ).toBeInTheDocument();
  });

  it('redireciona rotas desconhecidas para a página inicial', () => {
    renderAt('/rota-inexistente');
    expect(
      screen.getByRole('heading', { level: 1, name: /saúde do seu veículo/i }),
    ).toBeInTheDocument();
  });

  it('alterna tema pelo botão rápido do cabeçalho mobile', async () => {
    const user = userEvent.setup();
    renderAt('/');

    const toggleBtn = screen.getByRole('button', {
      name: /alternar para tema escuro/i,
    });
    await user.click(toggleBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    const lightBtn = screen.getByRole('button', {
      name: /alternar para tema claro/i,
    });
    await user.click(lightBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('renderiza modais via portal no document.body acima da barra inferior mobile', async () => {
    const user = userEvent.setup();
    renderAt('/gastos');

    await user.click(screen.getByRole('button', { name: /^abastecer$/i }));
    const dialog = screen.getByRole('dialog');

    expect(dialog.parentElement).toBe(document.body);
    expect(document.body.style.overflow).toBe('hidden');

    await user.click(within(dialog).getByRole('button', { name: /fechar modal/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
  });

  it('desliza indicadores da sidebar e do dock mobile e eleva o cabeçalho ao rolar', async () => {
    const user = userEvent.setup();
    renderAt('/');

    const sidebarIndicator = screen.getByTestId('sidebar-active-indicator');
    const mobileIndicator = screen.getByTestId('mobile-dock-indicator');
    expect(sidebarIndicator).toHaveAttribute('data-active-index', '0');
    expect(mobileIndicator).toHaveAttribute('data-active-index', '0');

    const mobileNav = screen.getByRole('navigation', {
      name: /navegação inferior/i,
    });
    await user.click(within(mobileNav).getByRole('link', { name: 'Copiloto' }));
    expect(sidebarIndicator).toHaveAttribute('data-active-index', '3');
    expect(mobileIndicator).toHaveAttribute('data-active-index', '3');
    expect(mobileIndicator).toHaveStyle({ transform: 'translateX(300%)' });

    const header = document.querySelector('header');
    expect(header).toHaveAttribute('data-scrolled', 'false');

    Object.defineProperty(window, 'scrollY', {
      value: 48,
      writable: true,
      configurable: true,
    });
    fireEvent.scroll(window);
    expect(header).toHaveAttribute('data-scrolled', 'true');
  });
});
