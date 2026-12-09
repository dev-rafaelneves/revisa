import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getFirebaseConfig, isFirebaseConfigured } from '../src/services/firebase';

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function readPngDimensions(filePath: string) {
  const buf = fs.readFileSync(filePath);
  expect(buf.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height, size: buf.length };
}

describe('Fundação Firebase, Regras Single-Owner e Ícones PWA', () => {
  it('valida helper de configuração do Firebase', () => {
    const empty = getFirebaseConfig({});
    expect(isFirebaseConfigured(empty)).toBe(false);

    const placeholder = getFirebaseConfig({
      VITE_FIREBASE_API_KEY: 'your_firebase_api_key',
      VITE_FIREBASE_AUTH_DOMAIN: 'x.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'x',
      VITE_FIREBASE_APP_ID: '1:2:web:3',
    });
    expect(isFirebaseConfigured(placeholder)).toBe(false);

    const valid = getFirebaseConfig({
      VITE_FIREBASE_API_KEY: 'AIzaSyTestKey',
      VITE_FIREBASE_AUTH_DOMAIN: 'revisa-d8704.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 'revisa-d8704',
      VITE_FIREBASE_APP_ID: '1:516937143866:web:8b0c1527c368748fcfc703',
    });
    expect(isFirebaseConfigured(valid)).toBe(true);
  });

  it('firebase.json está configurado para SPA estático Spark com headers de SW', () => {
    const raw = fs.readFileSync(
      path.resolve(process.cwd(), 'firebase.json'),
      'utf-8',
    );
    const json = JSON.parse(raw) as {
      hosting: {
        public: string;
        rewrites: Array<{ source: string; destination: string }>;
        headers: Array<{ source: string }>;
      };
      firestore: { rules: string };
    };

    expect(json.hosting.public).toBe('dist');
    expect(json.hosting.rewrites).toContainEqual({
      source: '**',
      destination: '/index.html',
    });
    expect(json.hosting.headers.some((h) => h.source === '/sw.js')).toBe(true);
    expect(json.firestore.rules).toBe('firestore.rules');
  });

  it('firestore.rules aplica controle single-owner e negação padrão', () => {
    const rules = fs.readFileSync(
      path.resolve(process.cwd(), 'firestore.rules'),
      'utf-8',
    );
    expect(rules).toContain('function isSingleOwner(uid)');
    expect(rules).toContain('request.auth.uid == uid');
    expect(rules).toContain('allow read, write: if false;');
  });

  it('todos os ícones PWA existem com assinaturas PNG e dimensões exatas', () => {
    const root = process.cwd();
    expect(fs.existsSync(path.join(root, 'public/favicon.svg'))).toBe(true);

    expect(readPngDimensions(path.join(root, 'public/apple-touch-icon.png'))).toMatchObject({
      width: 180,
      height: 180,
    });
    expect(readPngDimensions(path.join(root, 'public/icons/icon-192.png'))).toMatchObject({
      width: 192,
      height: 192,
    });
    expect(readPngDimensions(path.join(root, 'public/icons/icon-512.png'))).toMatchObject({
      width: 512,
      height: 512,
    });
    expect(
      readPngDimensions(path.join(root, 'public/icons/icon-maskable-512.png')),
    ).toMatchObject({
      width: 512,
      height: 512,
    });
  });
});
