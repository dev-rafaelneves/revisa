import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { getFirebaseAuth, isFirebaseConfigured } from '../services/firebase';
import {
  isAllowedOwnerEmail,
  mapFirebaseAuthError,
  signInOwnerWithEmail,
  signOutOwner,
} from '../services/authService';

export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
}

export interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  error: string | null;
  isConfigured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toAuthUser(user: User | null): AuthUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
  };
}

interface AuthProviderProps {
  children: ReactNode;
  /** Permite injetar estado de autenticação em testes automatizados */
  valueOverride?: AuthContextValue;
}

export function AuthProvider({ children, valueOverride }: AuthProviderProps) {
  const configured = isFirebaseConfigured();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(() =>
    valueOverride ? valueOverride.loading : configured,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (valueOverride) return;

    const auth = getFirebaseAuth();
    if (!auth) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(
      auth,
      (firebaseUser) => {
        if (firebaseUser && !isAllowedOwnerEmail(firebaseUser.email)) {
          void signOutOwner(auth);
          setUser(null);
          setError(
            'Acesso restrito: este e-mail não está autorizado a usar este aplicativo.',
          );
          setLoading(false);
          return;
        }
        setUser(toAuthUser(firebaseUser));
        setLoading(false);
      },
      (authError) => {
        setError(mapFirebaseAuthError(authError));
        setLoading(false);
      },
    );

    return unsubscribe;
  }, [valueOverride]);

  const signIn = useCallback(async (email: string, password: string) => {
    setError(null);
    try {
      const firebaseUser = await signInOwnerWithEmail(email, password);
      setUser(toAuthUser(firebaseUser));
    } catch (err) {
      const message = mapFirebaseAuthError(err);
      setError(message);
      throw new Error(message);
    }
  }, []);

  const logout = useCallback(async () => {
    setError(null);
    await signOutOwner();
    setUser(null);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () =>
      valueOverride ?? {
        user,
        loading,
        error,
        isConfigured: configured,
        signIn,
        logout,
        clearError,
      },
    [valueOverride, user, loading, error, configured, signIn, logout, clearError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de <AuthProvider>.');
  }
  return ctx;
}
