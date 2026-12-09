import type { DriveFileRef, DriveFolderIds } from '../domain/types';
import { blobToBase64 } from './geminiService';

export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const GOOGLE_IDENTITY_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
export const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
export const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';

export const REVISA_ROOT_FOLDER_NAME = 'Revisa';
export const REVISA_MANUALS_FOLDER_NAME = 'Manuais';
export const REVISA_RECEIPTS_FOLDER_NAME = 'Comprovantes';

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GisErrorResponse {
  type?: string;
  message?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleIdentityNamespace {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        prompt?: string;
        callback: (response: GisTokenResponse) => void;
        error_callback?: (error: GisErrorResponse) => void;
      }) => GisTokenClient;
      revoke?: (token: string, done?: () => void) => void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentityNamespace;
  }
}

export class DriveAuthExpiredError extends Error {
  constructor(
    message = 'Sua sessão do Google Drive expirou. Clique em Reconectar Drive para continuar.',
  ) {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

export interface DriveSession {
  accessToken: string;
  expiresAtMs: number;
  email?: string;
}

let cachedSession: DriveSession | null = null;
let gsiScriptPromise: Promise<void> | null = null;

export function getGoogleDriveClientId(
  env: Record<string, string | undefined> = import.meta.env as Record<
    string,
    string | undefined
  >,
): string {
  return (env.VITE_GOOGLE_DRIVE_CLIENT_ID ?? '').trim();
}

export function isGoogleDriveConfigured(
  clientId: string = getGoogleDriveClientId(),
): boolean {
  return clientId.trim().length > 0;
}

export function getCachedDriveSession(nowMs: number = Date.now()): DriveSession | null {
  if (!cachedSession) return null;
  // Margem de segurança de 60 segundos antes da expiração do access_token
  if (cachedSession.expiresAtMs - 60_000 <= nowMs) {
    return null;
  }
  return cachedSession;
}

export function clearCachedDriveSession(): void {
  cachedSession = null;
}

export function setCachedDriveSession(session: DriveSession): void {
  cachedSession = session;
}

export function buildDriveViewUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`;
}

export function sanitizeDriveFileName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, ' ');
  return cleaned || `arquivo-${Date.now()}`;
}

/**
 * Carrega o script do Google Identity Services (GIS) sob demanda de forma idempotente.
 */
export function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(
      new Error('Google Identity Services só está disponível no navegador.'),
    );
  }

  if (window.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve();
  }

  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GOOGLE_IDENTITY_SCRIPT_SRC}"]`,
    );
    if (existing) {
      if (window.google?.accounts?.oauth2?.initTokenClient) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gsiScriptPromise = null;
          reject(
            new Error(
              'Não foi possível carregar o script do Google Identity Services.',
            ),
          );
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GOOGLE_IDENTITY_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiScriptPromise = null;
      reject(
        new Error(
          'Falha ao carregar Google Identity Services. Verifique sua conexão.',
        ),
      );
    };
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

/**
 * Solicita um token OAuth2 client-side restrito ao escopo `drive.file`.
 */
export async function requestGoogleDriveAccessToken(options: {
  clientId?: string;
  prompt?: '' | 'consent' | 'select_account';
} = {}): Promise<DriveSession> {
  const clientId = (options.clientId ?? getGoogleDriveClientId()).trim();
  if (!clientId) {
    throw new Error(
      'VITE_GOOGLE_DRIVE_CLIENT_ID não configurado. Informe seu OAuth Client ID Web no .env.local.',
    );
  }

  await loadGoogleIdentityScript();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2?.initTokenClient) {
    throw new Error(
      'Biblioteca Google Identity Services indisponível neste navegador.',
    );
  }

  const tokenData = await new Promise<{ accessToken: string; expiresInSec: number }>(
    (resolve, reject) => {
      const tokenClient = oauth2.initTokenClient({
        client_id: clientId,
        scope: GOOGLE_DRIVE_SCOPE,
        prompt: options.prompt ?? 'consent',
        callback: (response) => {
          if (response.error || !response.access_token) {
            reject(
              new Error(
                response.error_description ||
                  response.error ||
                  'Autorização com o Google Drive não concluída.',
              ),
            );
            return;
          }
          resolve({
            accessToken: response.access_token,
            expiresInSec: Number(response.expires_in) || 3600,
          });
        },
        error_callback: (err) => {
          reject(
            new Error(
              err.message ||
                'Janela de login do Google fechada antes de concluir a autorização.',
            ),
          );
        },
      });

      tokenClient.requestAccessToken({ prompt: options.prompt ?? 'consent' });
    },
  );

  const session: DriveSession = {
    accessToken: tokenData.accessToken,
    expiresAtMs: Date.now() + tokenData.expiresInSec * 1000,
  };
  cachedSession = session;
  return session;
}

function resolveFetch(fetchImpl?: typeof fetch): typeof fetch {
  if (fetchImpl && fetchImpl !== globalThis.fetch) {
    return fetchImpl;
  }
  return (input, init) => globalThis.fetch(input, init);
}

async function driveFetch(
  url: string,
  accessToken: string,
  init: RequestInit = {},
  fetchImpl?: typeof fetch,
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const performFetch = resolveFetch(fetchImpl);

  const response = await performFetch(url, {
    ...init,
    headers,
  });

  if (response.status === 401) {
    cachedSession = null;
    throw new DriveAuthExpiredError();
  }

  return response;
}

async function readDriveError(response: Response): Promise<string> {
  try {
    const parsed = (await response.json()) as {
      error?: { message?: string };
    };
    if (parsed.error?.message) return parsed.error.message;
  } catch {
    // fallback abaixo
  }
  return `Erro HTTP ${response.status} na API do Google Drive.`;
}

/**
 * Consulta o e-mail da conta Google Drive conectada usando o próprio escopo `drive.file`.
 */
export async function getConnectedDriveUserEmail(
  accessToken: string,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<string | undefined> {
  try {
    const res = await driveFetch(
      `${DRIVE_API_BASE}/about?fields=user(emailAddress)`,
      accessToken,
      { method: 'GET' },
      fetchImpl,
    );
    if (!res.ok) return undefined;
    const data = (await res.json()) as {
      user?: { emailAddress?: string };
    };
    const email = data.user?.emailAddress?.trim();
    if (email && cachedSession && cachedSession.accessToken === accessToken) {
      cachedSession = { ...cachedSession, email };
    }
    return email || undefined;
  } catch {
    return undefined;
  }
}

async function findFolderByName(
  accessToken: string,
  name: string,
  parentId?: string,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<string | null> {
  const escapedName = name.replace(/'/g, "\\'");
  const queryParts = [
    `mimeType = '${DRIVE_FOLDER_MIME}'`,
    `name = '${escapedName}'`,
    'trashed = false',
  ];
  if (parentId) {
    queryParts.push(`'${parentId}' in parents`);
  }

  const params = new URLSearchParams({
    q: queryParts.join(' and '),
    fields: 'files(id,name)',
    pageSize: '1',
    spaces: 'drive',
  });

  const res = await driveFetch(
    `${DRIVE_API_BASE}/files?${params.toString()}`,
    accessToken,
    { method: 'GET' },
    fetchImpl,
  );
  if (!res.ok) {
    throw new Error(await readDriveError(res));
  }

  const data = (await res.json()) as { files?: Array<{ id?: string }> };
  return data.files?.[0]?.id ?? null;
}

async function createFolder(
  accessToken: string,
  name: string,
  parentId?: string,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<string> {
  const metadata: Record<string, unknown> = {
    name,
    mimeType: DRIVE_FOLDER_MIME,
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const res = await driveFetch(
    `${DRIVE_API_BASE}/files?fields=id`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(metadata),
    },
    fetchImpl,
  );

  if (!res.ok) {
    throw new Error(await readDriveError(res));
  }

  const created = (await res.json()) as { id?: string };
  if (!created.id) {
    throw new Error(`Google Drive não retornou o ID da pasta "${name}".`);
  }
  return created.id;
}

async function findOrCreateFolder(
  accessToken: string,
  name: string,
  parentId?: string,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<string> {
  const existing = await findFolderByName(accessToken, name, parentId, fetchImpl);
  if (existing) return existing;
  return createFolder(accessToken, name, parentId, fetchImpl);
}

/**
 * Garante a estrutura de pastas `Revisa/`, `Revisa/Manuais/` e `Revisa/Comprovantes/`
 * no Google Drive pessoal do usuário.
 */
export async function ensureRevisaFolders(
  accessToken: string,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<DriveFolderIds> {
  const root = await findOrCreateFolder(
    accessToken,
    REVISA_ROOT_FOLDER_NAME,
    undefined,
    fetchImpl,
  );
  const [manuals, receipts] = await Promise.all([
    findOrCreateFolder(
      accessToken,
      REVISA_MANUALS_FOLDER_NAME,
      root,
      fetchImpl,
    ),
    findOrCreateFolder(
      accessToken,
      REVISA_RECEIPTS_FOLDER_NAME,
      root,
      fetchImpl,
    ),
  ]);

  return { root, manuals, receipts };
}

/**
 * Fluxo completo de conexão em Ajustes: solicita consentimento `drive.file`,
 * identifica o e-mail conectado e cria/localiza as pastas do Revisa.
 */
export async function connectGoogleDrive(options: {
  clientId?: string;
  prompt?: '' | 'consent' | 'select_account';
  fetchImpl?: typeof fetch;
} = {}): Promise<{
  session: DriveSession;
  email?: string;
  folders: DriveFolderIds;
}> {
  const session = await requestGoogleDriveAccessToken({
    clientId: options.clientId,
    prompt: options.prompt ?? 'consent',
  });
  const [email, folders] = await Promise.all([
    getConnectedDriveUserEmail(session.accessToken, options.fetchImpl),
    ensureRevisaFolders(session.accessToken, options.fetchImpl),
  ]);

  return {
    session: { ...session, email },
    email,
    folders,
  };
}

export async function disconnectGoogleDrive(): Promise<void> {
  const token = cachedSession?.accessToken;
  cachedSession = null;

  if (
    token &&
    typeof window !== 'undefined' &&
    window.google?.accounts?.oauth2?.revoke
  ) {
    await new Promise<void>((resolve) => {
      window.google?.accounts?.oauth2?.revoke?.(token, () => resolve());
    });
  }
}

export type DriveUploadTarget = 'manuals' | 'receipts';

export interface UploadFileToDriveParams {
  accessToken: string;
  file: Blob;
  fileName?: string;
  mimeType?: string;
  target: DriveUploadTarget;
  folders: DriveFolderIds;
  fetchImpl?: typeof fetch;
}

/**
 * Envia comprovante (foto/PDF) ou manual (PDF) para `Revisa/Comprovantes/` ou
 * `Revisa/Manuais/` usando upload multipart da API Drive v3 e retorna `DriveFileRef`.
 */
export async function uploadFileToDrive(
  params: UploadFileToDriveParams,
): Promise<DriveFileRef> {
  const parentId =
    params.target === 'manuals'
      ? params.folders.manuals
      : params.folders.receipts;

  const rawName =
    params.fileName ??
    ('name' in params.file && typeof (params.file as File).name === 'string'
      ? (params.file as File).name
      : `${params.target}-${Date.now()}`);

  const safeName = sanitizeDriveFileName(rawName);
  const mimeType =
    params.mimeType || params.file.type || 'application/octet-stream';

  const metadata = {
    name: safeName,
    mimeType,
    parents: [parentId],
  };

  const boundary = `revisa_boundary_${Date.now().toString(36)}`;
  const base64Data = await blobToBase64(params.file);

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    `Content-Type: ${mimeType}`,
    'Content-Transfer-Encoding: base64',
    '',
    base64Data,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,mimeType,size,webViewLink`,
    params.accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    },
    params.fetchImpl,
  );

  if (!res.ok) {
    throw new Error(await readDriveError(res));
  }

  const uploaded = (await res.json()) as {
    id?: string;
    name?: string;
    mimeType?: string;
    size?: string | number;
    webViewLink?: string;
  };

  if (!uploaded.id) {
    throw new Error('Google Drive não retornou o ID do arquivo enviado.');
  }

  const parsedSize =
    uploaded.size !== undefined ? Number(uploaded.size) : params.file.size;

  return {
    driveFileId: uploaded.id,
    name: uploaded.name ?? safeName,
    mimeType: uploaded.mimeType ?? mimeType,
    webViewLink: uploaded.webViewLink || buildDriveViewUrl(uploaded.id),
    sizeBytes: Number.isFinite(parsedSize) ? parsedSize : undefined,
    uploadedAt: new Date().toISOString(),
  };
}

/**
 * Baixa um arquivo criado pelo Revisa no Google Drive em base64
 * (usado para reprocessar o PDF do manual com o Gemini).
 */
export async function downloadDriveFileAsBase64(
  fileId: string,
  accessToken: string,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<string> {
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`,
    accessToken,
    { method: 'GET' },
    fetchImpl,
  );

  if (!res.ok) {
    throw new Error(await readDriveError(res));
  }

  const buffer = await res.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Remove um arquivo do Google Drive criado pelo Revisa.
 */
export async function deleteDriveFile(
  fileId: string,
  accessToken: string,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<void> {
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`,
    accessToken,
    { method: 'DELETE' },
    fetchImpl,
  );

  if (!res.ok && res.status !== 404) {
    throw new Error(await readDriveError(res));
  }
}
