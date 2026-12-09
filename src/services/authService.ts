import {
  signInWithEmailAndPassword,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import { getFirebaseAuth } from './firebase';

export const UNAUTHORIZED_OWNER_CODE = 'revisa/unauthorized-owner';

export class OwnerAuthError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'OwnerAuthError';
    this.code = code;
  }
}

export function getAllowedOwnerEmail(
  env: Record<string, string | undefined> = import.meta.env as Record<
    string,
    string | undefined
  >,
): string {
  return (env.VITE_OWNER_EMAIL ?? '').trim().toLowerCase();
}

export function isAllowedOwnerEmail(
  email: string | null | undefined,
  allowedEmail: string = getAllowedOwnerEmail(),
): boolean {
  if (!allowedEmail) return true;
  if (!email) return false;
  return email.trim().toLowerCase() === allowedEmail.trim().toLowerCase();
}

export function mapFirebaseAuthError(error: unknown): string {
  if (error instanceof OwnerAuthError) {
    return error.message;
  }

  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos. Verifique seus dados e tente novamente.';
    case 'auth/invalid-email':
      return 'Informe um endereço de e-mail válido.';
    case 'auth/user-disabled':
      return 'Esta conta foi desativada no Firebase Auth.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns minutos antes de tentar novamente.';
    case 'auth/network-request-failed':
      return 'Falha de conexão. Verifique sua internet e tente novamente.';
    case UNAUTHORIZED_OWNER_CODE:
      return 'Acesso restrito: este e-mail não está autorizado a usar este aplicativo.';
    default:
      return 'Não foi possível entrar agora. Tente novamente em instantes.';
  }
}

export async function signInOwnerWithEmail(
  email: string,
  password: string,
  authInstance?: Auth | null,
): Promise<User> {
  const trimmedEmail = email.trim();
  if (!trimmedEmail || !password) {
    throw new OwnerAuthError(
      'revisa/missing-credentials',
      'Preencha seu e-mail e sua senha para entrar.',
    );
  }

  if (!isAllowedOwnerEmail(trimmedEmail)) {
    throw new OwnerAuthError(
      UNAUTHORIZED_OWNER_CODE,
      'Acesso restrito: este e-mail não está autorizado a usar este aplicativo.',
    );
  }

  const auth = authInstance ?? getFirebaseAuth();
  if (!auth) {
    throw new OwnerAuthError(
      'revisa/firebase-not-configured',
      'Firebase Auth não está configurado. Verifique as variáveis no .env.local.',
    );
  }

  const credential = await signInWithEmailAndPassword(
    auth,
    trimmedEmail,
    password,
  );

  if (!isAllowedOwnerEmail(credential.user.email)) {
    await signOut(auth);
    throw new OwnerAuthError(
      UNAUTHORIZED_OWNER_CODE,
      'Acesso restrito: esta conta não tem permissão neste Revisa.',
    );
  }

  return credential.user;
}

export async function signOutOwner(authInstance?: Auth | null): Promise<void> {
  const auth = authInstance ?? getFirebaseAuth();
  if (!auth) return;
  await signOut(auth);
}
