import {
  deletePushSubscription,
  saveOwnerSettings,
  savePushSubscription,
} from './firestoreRepo';

export function getVapidPublicKey(
  env: Record<string, string | undefined> = import.meta.env as Record<
    string,
    string | undefined
  >,
): string {
  return (env.VITE_VAPID_PUBLIC_KEY ?? '').trim();
}

export function isWebPushConfigured(
  vapidKey: string = getVapidPublicKey(),
): boolean {
  return vapidKey.trim().length > 20;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

/**
 * Converte a chave pública VAPID em Base64 URL-safe para Uint8Array exigido
 * por `pushManager.subscribe({ applicationServerKey })`.
 */
export function urlBase64ToUint8Array(
  base64String: string,
): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const rawData = atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Gera um ID determinístico curto a partir do endpoint do navegador para evitar
 * duplicar inscrições do mesmo aparelho no Firestore.
 */
export function buildDeviceSubscriptionId(endpoint: string): string {
  let hash = 5381;
  for (let i = 0; i < endpoint.length; i += 1) {
    hash = ((hash << 5) + hash + endpoint.charCodeAt(i)) >>> 0;
  }
  return `sub_${hash.toString(36)}`;
}

export function detectDeviceLabel(
  userAgent: string = typeof navigator !== 'undefined'
    ? navigator.userAgent
    : '',
): string {
  const ua = userAgent.toLowerCase();
  const browser = ua.includes('edg/')
    ? 'Edge'
    : ua.includes('chrome') && !ua.includes('edg/')
      ? 'Chrome'
      : ua.includes('firefox')
        ? 'Firefox'
        : ua.includes('safari')
          ? 'Safari'
          : 'Navegador';

  const os = ua.includes('android')
    ? 'Android'
    : ua.includes('iphone') || ua.includes('ipad')
      ? 'iOS'
      : ua.includes('windows')
        ? 'Windows'
        : ua.includes('mac os')
          ? 'macOS'
          : ua.includes('linux')
            ? 'Linux'
            : 'Dispositivo';

  return `${browser} • ${os}`;
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.ready;
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeDeviceToWebPush(
  uid: string,
  vapidPublicKey: string = getVapidPublicKey(),
): Promise<{ subId: string; deviceLabel: string }> {
  if (!isWebPushSupported()) {
    throw new Error(
      'Este navegador não suporta Web Push. No iPhone/iPad, adicione o Revisa à Tela de Início primeiro.',
    );
  }

  if (!isWebPushConfigured(vapidPublicKey)) {
    throw new Error(
      'VITE_VAPID_PUBLIC_KEY não configurada. Gere as chaves VAPID conforme o SETUP.md.',
    );
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      'Permissão de notificações negada no navegador. Libere nas configurações do site para receber alertas.',
    );
  }

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }

  const json = subscription.toJSON();
  const endpoint = json.endpoint ?? subscription.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;

  if (!endpoint || !p256dh || !auth) {
    throw new Error(
      'O navegador não retornou as chaves de criptografia do Web Push.',
    );
  }

  const subId = buildDeviceSubscriptionId(endpoint);
  const deviceLabel = detectDeviceLabel();

  await Promise.all([
    savePushSubscription(uid, subId, {
      endpoint,
      keys: { p256dh, auth },
      deviceLabel,
    }),
    saveOwnerSettings(uid, { pushEnabled: true }),
  ]);

  return { subId, deviceLabel };
}

export async function unsubscribeDeviceFromWebPush(uid: string): Promise<void> {
  const existing = await getCurrentPushSubscription();
  if (existing) {
    const subId = buildDeviceSubscriptionId(existing.endpoint);
    await existing.unsubscribe();
    await deletePushSubscription(uid, subId);
  }
  await saveOwnerSettings(uid, { pushEnabled: false });
}

export async function sendLocalTestNotification(): Promise<void> {
  if (!isWebPushSupported()) {
    throw new Error('Notificações não suportadas neste ambiente.');
  }
  if (Notification.permission !== 'granted') {
    throw new Error('Ative as notificações primeiro para testar.');
  }
  const registration = await navigator.serviceWorker.ready;
  await registration.showNotification('Revisa — Teste de alerta', {
    body: 'Notificações Web Push ativas! Você receberá avisos antes das revisões e vencimentos.',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: 'revisa-test-notification',
    data: { url: '/revisoes' },
  });
}
