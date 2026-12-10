import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { DEFAULT_OWNER_SETTINGS } from '../src/domain/types';

vi.mock('../src/services/firestoreRepo', () => ({
  getOwnerSettings: vi.fn().mockResolvedValue(DEFAULT_OWNER_SETTINGS),
  saveOwnerSettings: vi.fn().mockResolvedValue(DEFAULT_OWNER_SETTINGS),
}));

import { AppRoutes } from '../src/App';
import {
  AuthProvider,
  type AuthContextValue,
  type AuthUser,
} from '../src/context/AuthContext';
import { ThemeProvider } from '../src/context/ThemeContext';
import {
  VehicleProvider,
  type VehicleContextValue,
} from '../src/context/VehicleContext';
import {
  OwnerAuthError,
  UNAUTHORIZED_OWNER_CODE,
  isAllowedOwnerEmail,
  mapFirebaseAuthError,
} from '../src/services/authService';

function StatefulAuthHarness({
  initialPath = '/',
  initialUser = null,
  loading = false,
  signInBehavior,
}: {
  initialPath?: string;
  initialUser?: AuthUser | null;
  loading?: boolean;
  signInBehavior?: (email: string, password: string) => Promise<AuthUser>;
}) {
  const [user, setUser] = useState<AuthUser | null>(initialUser);
  const [error, setError] = useState<string | null>(null);

  const value: AuthContextValue = {
    user,
    loading,
    error,
    isConfigured: true,
    signIn: async (email, password) => {
      setError(null);
      if (signInBehavior) {
        try {
          const logged = await signInBehavior(email, password);
          setUser(logged);
        } catch (err) {
          const msg = mapFirebaseAuthError(err);
          setError(msg);
          throw new Error(msg);
        }
        return;
      }
      setUser({ uid: 'owner-uid-001', email, displayName: null });
    },
    logout: async () => {
      setUser(null);
    },
    clearError: () => setError(null),
  };

  const vehicleValue: VehicleContextValue = {
    activeVehicle: {
      id: 'veh-auth-1',
      brand: 'Toyota',
      model: 'Corolla XEi',
      year: 2022,
      fuelType: 'flex',
      currentOdometerKm: 35000,
      lastOdometerDate: '2026-12-08',
      estimatedMonthlyKm: 1000,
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

  return (
    <ThemeProvider>
      <AuthProvider valueOverride={value}>
        <VehicleProvider valueOverride={vehicleValue}>
          <MemoryRouter initialEntries={[initialPath]}>
            <AppRoutes />
          </MemoryRouter>
        </VehicleProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

describe('Autenticação privada, Tela de Login e Guarda de Rotas', () => {
  it('redireciona usuário não autenticado para /login ao tentar abrir rotas protegidas', () => {
    render(<StatefulAuthHarness initialPath="/gastos" />);
    expect(
      screen.getByRole('heading', { level: 1, name: /entrar no revisa/i }),
    ).toBeInTheDocument();
    // Garante que não existe cadastro público
    expect(screen.queryByText(/criar conta/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/cadastr(ar|e-se)/i)).not.toBeInTheDocument();
  });

  it('exibe tela de carregamento enquanto verifica sessão', () => {
    render(<StatefulAuthHarness initialPath="/" loading={true} />);
    expect(screen.getByRole('status')).toHaveTextContent(
      /verificando sua sessão/i,
    );
  });

  it('valida campos vazios, realiza login e redireciona para a rota original', async () => {
    const user = userEvent.setup();
    render(<StatefulAuthHarness initialPath="/gastos" />);

    // Submete vazio
    await user.click(screen.getByRole('button', { name: /^entrar$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      /preencha seu e-mail e sua senha/i,
    );

    // Alterna visualização da senha
    const passwordInput = screen.getByLabelText(/^senha$/i);
    expect(passwordInput).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: /mostrar senha/i }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    // Faz login válido e cai direto na rota protegida original (/gastos)
    await user.type(screen.getByLabelText(/e-mail/i), 'dono@revisa.app');
    await user.type(passwordInput, 'MinhaSenhaForte123');
    await user.click(screen.getByRole('button', { name: /^entrar$/i }));

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /controle de gastos/i,
      }),
    ).toBeInTheDocument();
  });

  it('exibe mensagem amigável em português quando credenciais são inválidas', async () => {
    const user = userEvent.setup();
    render(
      <StatefulAuthHarness
        initialPath="/"
        signInBehavior={async () => {
          throw { code: 'auth/invalid-credential' };
        }}
      />,
    );

    await user.type(screen.getByLabelText(/e-mail/i), 'errado@revisa.app');
    await user.type(screen.getByLabelText(/^senha$/i), '123456');
    await user.click(screen.getByRole('button', { name: /^entrar$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /e-mail ou senha incorretos/i,
    );
  });

  it('permite sair da conta em Ajustes e retorna imediatamente para /login', async () => {
    const user = userEvent.setup();
    render(
      <StatefulAuthHarness
        initialPath="/ajustes"
        initialUser={{
          uid: 'owner-uid-999',
          email: 'dono@revisa.app',
          displayName: null,
        }}
      />,
    );

    expect(screen.getByText('owner-uid-999')).toBeInTheDocument();
    const logoutButtons = screen.getAllByRole('button', {
      name: /sair da conta/i,
    });
    await user.click(logoutButtons[logoutButtons.length - 1]);

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /entrar no revisa/i,
      }),
    ).toBeInTheDocument();
  });

  it('redireciona usuário já autenticado que acessa /login para /', () => {
    render(
      <StatefulAuthHarness
        initialPath="/login"
        initialUser={{
          uid: 'owner-uid-999',
          email: 'dono@revisa.app',
          displayName: null,
        }}
      />,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: /saúde do seu veículo/i }),
    ).toBeInTheDocument();
  });

  it('valida regras single-owner e tradução de erros do Firebase Auth', () => {
    expect(isAllowedOwnerEmail('Dono@Revisa.app', 'dono@revisa.app')).toBe(true);
    expect(isAllowedOwnerEmail('intruso@outro.com', 'dono@revisa.app')).toBe(
      false,
    );
    expect(isAllowedOwnerEmail('qualquer@email.com', '')).toBe(true);

    expect(mapFirebaseAuthError({ code: 'auth/too-many-requests' })).toMatch(
      /muitas tentativas/i,
    );
    expect(mapFirebaseAuthError({ code: 'auth/network-request-failed' })).toMatch(
      /falha de conexão/i,
    );
    expect(
      mapFirebaseAuthError(
        new OwnerAuthError(UNAUTHORIZED_OWNER_CODE, 'Bloqueado.'),
      ),
    ).toBe('Bloqueado.');
    expect(vi.fn()).toBeDefined();
  });

  it('acopla foco, Caps Lock e erro entre formulário de login e painel Cockpit', async () => {
    const user = userEvent.setup();
    render(<StatefulAuthHarness initialPath="/login" />);

    const cockpitAside = screen.getByLabelText(/apresentação do revisa/i);
    expect(cockpitAside).toHaveAttribute('data-cockpit-state', 'idle');

    const emailInput = screen.getByLabelText(/e-mail/i);
    const passwordInput = screen.getByLabelText(/^senha$/i);

    await user.click(emailInput);
    expect(cockpitAside).toHaveAttribute('data-cockpit-state', 'email');
    expect(screen.getByText(/aguardando credenciais/i)).toBeInTheDocument();

    await user.click(passwordInput);
    expect(cockpitAside).toHaveAttribute('data-cockpit-state', 'password');
    expect(screen.getByText(/pronto para ignição/i)).toBeInTheDocument();

    // Simula tecla com CapsLock ativo no campo senha
    fireEvent.keyDown(passwordInput, {
      key: 'A',
      modifierCapsLock: true,
    });
    expect(screen.getByTitle(/caps lock ativado/i)).toBeInTheDocument();

    // Submete vazio e confirma acoplamento de erro no Cockpit
    await user.click(screen.getByRole('button', { name: /^entrar$/i }));
    expect(cockpitAside).toHaveAttribute('data-cockpit-state', 'error');
    expect(screen.getByText(/verificar credenciais/i)).toBeInTheDocument();
  });
});
