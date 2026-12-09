import process from 'node:process';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import webpush from 'web-push';
import {
  buildEmailHtml,
  buildPushNotificationPayload,
  evaluateDueAlerts,
  normalizeVapidSubject,
  projectOdometerKm,
  shouldSendNotification,
} from './reminderCore.mjs';

const DRY_RUN =
  process.argv.includes('--dry-run') ||
  String(process.env.DRY_RUN || '').toLowerCase() === 'true';

function initAdminFirestore() {
  const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!rawServiceAccount) {
    throw new Error(
      'Secret FIREBASE_SERVICE_ACCOUNT_JSON não configurado. Veja SETUP.md.',
    );
  }

  const parsed = JSON.parse(rawServiceAccount);
  if (getApps().length === 0) {
    initializeApp({ credential: cert(parsed) });
  }
  return getFirestore();
}

function configureWebPush() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const appUrl =
    process.env.APP_URL?.trim() || 'https://revisa-d8704.web.app';
  const subject = normalizeVapidSubject(process.env.VAPID_SUBJECT, appUrl);

  if (!publicKey || !privateKey) {
    console.warn(
      '[Revisa Cron] VAPID_PUBLIC_KEY ou VAPID_PRIVATE_KEY ausente — Web Push será pulado.',
    );
    return false;
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);
  return true;
}

async function sendOptionalResendEmail(vehicle, alertsToSend) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const to = process.env.REMINDER_EMAIL_TO?.trim();
  if (!apiKey || !to) return false;

  const from =
    process.env.REMINDER_EMAIL_FROM?.trim() || 'Revisa <onboarding@resend.dev>';
  const appUrl =
    process.env.APP_URL?.trim() || 'https://revisa-d8704.web.app';
  const payload = buildPushNotificationPayload(vehicle, alertsToSend);

  if (DRY_RUN) {
    console.log(`[DRY RUN] E-mail opcional seria enviado para ${to}: ${payload.title}`);
    return true;
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: payload.title,
      html: buildEmailHtml(vehicle, alertsToSend, appUrl),
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error(`[Revisa Cron] Falha ao enviar e-mail Resend (${res.status}): ${errText}`);
    return false;
  }

  console.log(`[Revisa Cron] E-mail opcional enviado para ${to}.`);
  return true;
}

async function processUser(db, uid, webPushReady) {
  const userRef = db.collection('users').doc(uid);
  const [settingsSnap, vehiclesSnap, subsSnap, logsSnap] = await Promise.all([
    userRef.collection('settings').doc('preferences').get(),
    userRef.collection('vehicles').get(),
    userRef.collection('pushSubscriptions').get(),
    userRef.collection('notificationLogs').get(),
  ]);

  const settings = settingsSnap.exists ? settingsSnap.data() : {};
  const alertLeadKm = Number(settings?.alertLeadKm) || 1000;
  const alertLeadDays = Number(settings?.alertLeadDays) || 30;

  const vehicles = vehiclesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const activeVehicle = vehicles.find((v) => v.isActive) ?? vehicles[0];

  if (!activeVehicle) {
    console.log(`[Revisa Cron] Usuário ${uid} ainda não possui veículo ativo.`);
    return;
  }

  const [itemsSnap, readingsSnap] = await Promise.all([
    userRef
      .collection('maintenanceItems')
      .where('vehicleId', '==', activeVehicle.id)
      .get(),
    userRef
      .collection('odometerReadings')
      .where('vehicleId', '==', activeVehicle.id)
      .get(),
  ]);

  const items = itemsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const readings = readingsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const existingLogs = logsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  const projection = projectOdometerKm(activeVehicle, readings);
  const dueAlerts = evaluateDueAlerts(items, {
    projectedKm: projection.projectedKm,
    alertLeadKm,
    alertLeadDays,
  });

  const alertsToSend = dueAlerts.filter((alert) =>
    shouldSendNotification(alert, existingLogs),
  );

  console.log(
    `[Revisa Cron] ${activeVehicle.brand} ${activeVehicle.model}: km projetada=${projection.projectedKm}, alertas=${dueAlerts.length}, novos após deduplicação=${alertsToSend.length}`,
  );

  if (alertsToSend.length === 0) return;

  const channelsDelivered = [];
  const pushPayload = buildPushNotificationPayload(activeVehicle, alertsToSend);

  // 1. Web Push VAPID (canal principal)
  if (webPushReady && !subsSnap.empty) {
    let sentPushCount = 0;
    for (const subDoc of subsSnap.docs) {
      const subData = subDoc.data();
      if (!subData?.endpoint || !subData?.keys?.p256dh || !subData?.keys?.auth) {
        continue;
      }

      if (DRY_RUN) {
        console.log(
          `[DRY RUN] Web Push para ${subData.deviceLabel || subDoc.id}: ${pushPayload.title}`,
        );
        sentPushCount += 1;
        continue;
      }

      try {
        await webpush.sendNotification(
          {
            endpoint: subData.endpoint,
            keys: subData.keys,
          },
          JSON.stringify(pushPayload),
        );
        sentPushCount += 1;
      } catch (err) {
        const statusCode = err?.statusCode;
        console.error(
          `[Revisa Cron] Erro Web Push (${subDoc.id}, status ${statusCode ?? 'n/a'}):`,
          err?.message || err,
        );
        // Remove inscrições expiradas/revogadas automaticamente
        if (statusCode === 404 || statusCode === 410) {
          await subDoc.ref.delete();
          console.log(`[Revisa Cron] Inscrição expirada removida: ${subDoc.id}`);
        }
      }
    }

    if (sentPushCount > 0) {
      channelsDelivered.push('web_push');
      console.log(
        `[Revisa Cron] Web Push entregue em ${sentPushCount} dispositivo(s).`,
      );
    }
  }

  // 2. E-mail opcional via Resend (somente se RESEND_API_KEY + REMINDER_EMAIL_TO estiverem definidos)
  const emailSent = await sendOptionalResendEmail(activeVehicle, alertsToSend);
  if (emailSent) {
    channelsDelivered.push('email');
  }

  // 3. Registra logs de deduplicação no Firestore
  if (!DRY_RUN && channelsDelivered.length > 0) {
    const sentAt = new Date().toISOString();
    const batch = db.batch();
    for (const alert of alertsToSend) {
      const logRef = userRef.collection('notificationLogs').doc();
      batch.set(logRef, {
        itemId: alert.itemId,
        statusAtSend: alert.status,
        sentAt,
        channels: channelsDelivered,
      });
    }
    await batch.commit();
    console.log(
      `[Revisa Cron] ${alertsToSend.length} log(s) de deduplicação gravados no Firestore.`,
    );
  }
}

async function main() {
  console.log(
    `[Revisa Cron] Iniciando verificação diária${DRY_RUN ? ' (DRY RUN)' : ''}...`,
  );
  const db = initAdminFirestore();
  const webPushReady = configureWebPush();

  const configuredUid = process.env.OWNER_UID?.trim();
  let uids = [];

  if (configuredUid) {
    uids = [configuredUid];
  } else {
    const userDocs = await db.collection('users').listDocuments();
    uids = userDocs.map((ref) => ref.id);
  }

  if (uids.length === 0) {
    console.log('[Revisa Cron] Nenhum usuário encontrado em users/{uid}.');
    return;
  }

  for (const uid of uids) {
    await processUser(db, uid, webPushReady);
  }

  console.log('[Revisa Cron] Execução concluída com sucesso.');
}

main().catch((err) => {
  console.error('[Revisa Cron] Erro fatal:', err);
  process.exit(1);
});
