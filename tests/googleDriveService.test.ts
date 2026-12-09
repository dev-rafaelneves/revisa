import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DriveAuthExpiredError,
  buildDriveViewUrl,
  clearCachedDriveSession,
  connectGoogleDrive,
  deleteDriveFile,
  disconnectGoogleDrive,
  downloadDriveFileAsBase64,
  ensureRevisaFolders,
  getCachedDriveSession,
  isGoogleDriveConfigured,
  sanitizeDriveFileName,
  setCachedDriveSession,
  uploadFileToDrive,
} from '../src/services/googleDriveService';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('googleDriveService — GIS drive.file, pastas Revisa e upload', () => {
  beforeEach(() => {
    clearCachedDriveSession();
  });

  afterEach(() => {
    delete window.google;
  });

  it('valida helpers de URL, sanitização de nome e expiração de sessão', () => {
    expect(buildDriveViewUrl('file_123')).toBe(
      'https://drive.google.com/file/d/file_123/view',
    );
    expect(sanitizeDriveFileName('Nota/Fiscal: Óleo*2026?.pdf')).toBe(
      'Nota_Fiscal_ Óleo_2026_.pdf',
    );
    expect(isGoogleDriveConfigured('')).toBe(false);
    expect(isGoogleDriveConfigured('12345.apps.googleusercontent.com')).toBe(
      true,
    );

    const now = 1_000_000;
    setCachedDriveSession({ accessToken: 'tok-valid', expiresAtMs: now + 120_000 });
    expect(getCachedDriveSession(now)?.accessToken).toBe('tok-valid');

    // Dentro da margem de 60s considera expirado
    setCachedDriveSession({ accessToken: 'tok-soon', expiresAtMs: now + 30_000 });
    expect(getCachedDriveSession(now)).toBeNull();
  });

  it('cria automaticamente Revisa/, Revisa/Manuais/ e Revisa/Comprovantes/ quando não existem', async () => {
    let createdCount = 0;
    const mockFetch = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        const method = init?.method ?? 'GET';
        if (method === 'GET') {
          return jsonResponse({ files: [] });
        }
        const body = JSON.parse(String(init?.body)) as {
          name: string;
          parents?: string[];
        };
        createdCount += 1;
        if (body.name === 'Revisa') return jsonResponse({ id: 'folder-root' });
        if (body.name === 'Manuais') {
          expect(body.parents).toEqual(['folder-root']);
          return jsonResponse({ id: 'folder-manuals' });
        }
        if (body.name === 'Comprovantes') {
          expect(body.parents).toEqual(['folder-root']);
          return jsonResponse({ id: 'folder-receipts' });
        }
        return jsonResponse({ id: `other-${createdCount}` });
      },
    );

    const folders = await ensureRevisaFolders(
      'access-token-1',
      mockFetch as unknown as typeof fetch,
    );

    expect(folders).toEqual({
      root: 'folder-root',
      manuals: 'folder-manuals',
      receipts: 'folder-receipts',
    });
    expect(createdCount).toBe(3);
  });

  it('reutiliza pastas existentes sem duplicar no Google Drive', async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const q = new URL(String(input)).searchParams.get('q') ?? '';
      if (q.includes("name = 'Revisa'")) {
        return jsonResponse({ files: [{ id: 'existing-root' }] });
      }
      if (q.includes("name = 'Manuais'")) {
        return jsonResponse({ files: [{ id: 'existing-manuals' }] });
      }
      if (q.includes("name = 'Comprovantes'")) {
        return jsonResponse({ files: [{ id: 'existing-receipts' }] });
      }
      throw new Error(`Unexpected request: ${String(input)}`);
    });

    const folders = await ensureRevisaFolders(
      'access-token-1',
      mockFetch as unknown as typeof fetch,
    );

    expect(folders).toEqual({
      root: 'existing-root',
      manuals: 'existing-manuals',
      receipts: 'existing-receipts',
    });
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  it('faz upload multipart para Revisa/Comprovantes/ e retorna DriveFileRef completo', async () => {
    let capturedHeaders = new Headers();
    let capturedBody = '';
    const mockFetch = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedHeaders = new Headers(init?.headers);
        capturedBody = String(init?.body ?? '');
        return jsonResponse({
          id: 'drive-file-99',
          name: 'nota-posto.jpg',
          mimeType: 'image/jpeg',
          size: '1234',
        });
      },
    );

    const blob = new Blob(['fake-image-bytes'], { type: 'image/jpeg' });
    const ref = await uploadFileToDrive({
      accessToken: 'tok-upload',
      file: blob,
      fileName: 'nota-posto.jpg',
      target: 'receipts',
      folders: {
        root: 'f-root',
        manuals: 'f-manuals',
        receipts: 'f-receipts',
      },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(capturedHeaders.get('Authorization')).toBe('Bearer tok-upload');
    expect(capturedHeaders.get('Content-Type')).toContain('multipart/related');
    expect(capturedBody).toContain('"parents":["f-receipts"]');
    expect(capturedBody).toContain('nota-posto.jpg');

    expect(ref).toMatchObject({
      driveFileId: 'drive-file-99',
      name: 'nota-posto.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1234,
      webViewLink: 'https://drive.google.com/file/d/drive-file-99/view',
    });
  });

  it('lança DriveAuthExpiredError e limpa sessão em HTTP 401', async () => {
    setCachedDriveSession({
      accessToken: 'expired-tok',
      expiresAtMs: Date.now() + 300_000,
    });
    const mockFetch = vi.fn(async () => jsonResponse({}, 401));

    await expect(
      ensureRevisaFolders('expired-tok', mockFetch as unknown as typeof fetch),
    ).rejects.toBeInstanceOf(DriveAuthExpiredError);

    expect(getCachedDriveSession()).toBeNull();
  });

  it('executa fluxo completo connectGoogleDrive, download base64, delete e disconnect', async () => {
    const revokeSpy = vi.fn((_token: string, done?: () => void) => done?.());

    window.google = {
      accounts: {
        oauth2: {
          initTokenClient: (config) => ({
            requestAccessToken: () => {
              config.callback({
                access_token: 'gis-live-token',
                expires_in: 3600,
              });
            },
          }),
          revoke: revokeSpy,
        },
      },
    };

    const mockFetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const parsedUrl = new URL(String(input));
        const q = parsedUrl.searchParams.get('q') ?? '';
        const method = init?.method ?? 'GET';
        if (parsedUrl.pathname.includes('/about')) {
          return jsonResponse({ user: { emailAddress: 'dono@gmail.com' } });
        }
        if (method === 'GET' && q.includes("name = 'Revisa'")) {
          return jsonResponse({ files: [{ id: 'r1' }] });
        }
        if (method === 'GET' && q.includes("name = 'Manuais'")) {
          return jsonResponse({ files: [{ id: 'm1' }] });
        }
        if (method === 'GET' && q.includes("name = 'Comprovantes'")) {
          return jsonResponse({ files: [{ id: 'c1' }] });
        }
        if (parsedUrl.searchParams.get('alt') === 'media') {
          return new Response('PDFDATA', {
            status: 200,
            headers: { 'Content-Type': 'application/pdf' },
          });
        }
        if (method === 'DELETE') {
          return new Response(null, { status: 204 });
        }
        return jsonResponse({}, 404);
      },
    );

    const connected = await connectGoogleDrive({
      clientId: 'client-123.apps.googleusercontent.com',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(connected.email).toBe('dono@gmail.com');
    expect(connected.folders).toEqual({
      root: 'r1',
      manuals: 'm1',
      receipts: 'c1',
    });

    const b64 = await downloadDriveFileAsBase64(
      'manual-id',
      connected.session.accessToken,
      mockFetch as unknown as typeof fetch,
    );
    expect(b64).toBe(btoa('PDFDATA'));

    await deleteDriveFile(
      'manual-id',
      connected.session.accessToken,
      mockFetch as unknown as typeof fetch,
    );

    await disconnectGoogleDrive();
    expect(revokeSpy).toHaveBeenCalledWith('gis-live-token', expect.any(Function));
    expect(getCachedDriveSession()).toBeNull();
  });
});
