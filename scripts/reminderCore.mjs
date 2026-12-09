const MS_PER_DAY = 86_400_000;
const DAYS_PER_MONTH = 30.4375;
const HISTORY_WINDOW_DAYS = 180;
const MIN_SPAN_DAYS = 7;
const MAX_REASONABLE_DAILY_KM = 600;

export const UPCOMING_COOLDOWN_DAYS = 7;
export const OVERDUE_COOLDOWN_DAYS = 3;

export function toUtcMidnight(input) {
  if (input instanceof Date) {
    return new Date(
      Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate()),
    );
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(input).trim());
  if (match) {
    return new Date(
      Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
    );
  }
  const parsed = new Date(input);
  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()),
  );
}

export function formatIsoDate(input) {
  const d = toUtcMidnight(input);
  const y = String(d.getUTCFullYear()).padStart(4, '0');
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function diffCalendarDays(from, to) {
  return Math.round(
    (toUtcMidnight(to).getTime() - toUtcMidnight(from).getTime()) / MS_PER_DAY,
  );
}

/**
 * Projeta o odômetro atual usando a mesma regra de média ponderada por recência
 * do odometerEngine.ts do frontend.
 */
export function projectOdometerKm(vehicle, readings = [], referenceDate = new Date()) {
  const todayIso = formatIsoDate(referenceDate);
  const byDate = new Map();

  for (const pt of [
    ...readings,
    {
      odometerKm: vehicle.currentOdometerKm,
      date: vehicle.lastOdometerDate || todayIso,
    },
  ]) {
    const km = Number(pt.odometerKm);
    if (!Number.isFinite(km) || km < 0 || !pt.date) continue;
    const iso = formatIsoDate(pt.date);
    if (diffCalendarDays(iso, todayIso) < 0) continue;
    const existing = byDate.get(iso);
    if (existing === undefined || km > existing) {
      byDate.set(iso, Math.round(km));
    }
  }

  const points = Array.from(byDate.entries())
    .map(([date, odometerKm]) => ({ date, odometerKm }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const anchor =
    points.length > 0
      ? points[points.length - 1]
      : { odometerKm: Math.max(0, Math.round(vehicle.currentOdometerKm || 0)), date: todayIso };

  const fallbackMonthly =
    Number.isFinite(vehicle.estimatedMonthlyKm) && vehicle.estimatedMonthlyKm > 0
      ? vehicle.estimatedMonthlyKm
      : 1000;

  let kmPerDay = fallbackMonthly / DAYS_PER_MONTH;

  const recentWindowPoints = points.filter(
    (pt) => diffCalendarDays(pt.date, todayIso) <= HISTORY_WINDOW_DAYS,
  );
  const workingSet = recentWindowPoints.length >= 2 ? recentWindowPoints : points;

  if (workingSet.length >= 2) {
    let weightedSum = 0;
    let totalWeight = 0;
    let totalDays = 0;
    let prev = workingSet[0];

    for (let i = 1; i < workingSet.length; i += 1) {
      const curr = workingSet[i];
      const deltaDays = diffCalendarDays(prev.date, curr.date);
      const deltaKm = curr.odometerKm - prev.odometerKm;
      if (deltaDays <= 0 || deltaKm < 0) continue;
      const daily = deltaKm / deltaDays;
      if (daily > MAX_REASONABLE_DAILY_KM) continue;

      const ageDays = Math.max(0, diffCalendarDays(curr.date, todayIso));
      const weight = deltaDays * (1 / (1 + ageDays / 60));
      weightedSum += daily * weight;
      totalWeight += weight;
      totalDays += deltaDays;
      prev = curr;
    }

    if (totalDays >= MIN_SPAN_DAYS && totalWeight > 0) {
      kmPerDay = Math.max(0, Math.min(MAX_REASONABLE_DAILY_KM, weightedSum / totalWeight));
    }
  }

  const daysElapsed = Math.max(0, diffCalendarDays(anchor.date, todayIso));
  return {
    realKm: anchor.odometerKm,
    projectedKm: anchor.odometerKm + Math.round(kmPerDay * daysElapsed),
    daysElapsed,
    kmPerDay,
  };
}

/**
 * Avalia os itens ativos pela regra "km ou data, o que vier primeiro" e retorna
 * apenas itens em estado 'overdue' ou 'upcoming', ordenados por urgência.
 */
export function evaluateDueAlerts(
  items,
  {
    projectedKm,
    referenceDate = new Date(),
    alertLeadKm = 1000,
    alertLeadDays = 30,
  },
) {
  const todayIso = formatIsoDate(referenceDate);
  const alerts = [];

  for (const item of items) {
    if (item.isActive === false) continue;

    const remainingKm =
      typeof item.nextDueKm === 'number' && Number.isFinite(item.nextDueKm)
        ? Math.round(item.nextDueKm) - Math.round(projectedKm)
        : null;

    const remainingDays = item.nextDueDate
      ? diffCalendarDays(todayIso, item.nextDueDate)
      : null;

    const kmStatus =
      remainingKm === null
        ? null
        : remainingKm <= 0
          ? 'overdue'
          : remainingKm <= alertLeadKm
            ? 'upcoming'
            : 'ok';

    const dateStatus =
      remainingDays === null
        ? null
        : remainingDays < 0
          ? 'overdue'
          : remainingDays <= alertLeadDays
            ? 'upcoming'
            : 'ok';

    let status = 'ok';
    if (kmStatus === 'overdue' || dateStatus === 'overdue') {
      status = 'overdue';
    } else if (kmStatus === 'upcoming' || dateStatus === 'upcoming') {
      status = 'upcoming';
    }

    if (status === 'ok') continue;

    const reasons = [];
    if (remainingKm !== null) {
      if (remainingKm <= 0) {
        reasons.push(
          remainingKm === 0
            ? 'atingiu a km prevista'
            : `atrasado há ${Math.abs(remainingKm).toLocaleString('pt-BR')} km`,
        );
      } else if (kmStatus === 'upcoming') {
        reasons.push(`faltam ${remainingKm.toLocaleString('pt-BR')} km`);
      }
    }
    if (remainingDays !== null) {
      if (remainingDays < 0) {
        reasons.push(`venceu há ${Math.abs(remainingDays)} dia(s)`);
      } else if (remainingDays === 0) {
        reasons.push('vence hoje');
      } else if (dateStatus === 'upcoming') {
        reasons.push(`faltam ${remainingDays} dia(s)`);
      }
    }

    alerts.push({
      itemId: item.id,
      title: item.title,
      kind: item.kind || 'preventive',
      status,
      remainingKm,
      remainingDays,
      reasonText: reasons.join(' • ') || 'atenção recomendada',
    });
  }

  return alerts.sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === 'overdue' ? -1 : 1;
    }
    const aDays = a.remainingDays ?? 99999;
    const bDays = b.remainingDays ?? 99999;
    return aDays - bDays;
  });
}

/**
 * Deduplicação de lembretes usando o histórico `notificationLogs` do Firestore:
 * - Item 'upcoming': reenvia somente após 7 dias (mas envia na hora se escalar para 'overdue').
 * - Item 'overdue': reenvia somente após 3 dias para evitar spam diário.
 */
export function shouldSendNotification(
  alert,
  notificationLogs = [],
  referenceDate = new Date(),
) {
  const todayIso = formatIsoDate(referenceDate);
  const matchingLogs = notificationLogs
    .filter((log) => log.itemId === alert.itemId && log.sentAt)
    .sort((a, b) => String(b.sentAt).localeCompare(String(a.sentAt)));

  if (matchingLogs.length === 0) return true;

  const latest = matchingLogs[0];
  // Se escalou de 'upcoming' para 'overdue', notifica imediatamente!
  if (latest.statusAtSend === 'upcoming' && alert.status === 'overdue') {
    return true;
  }

  const daysSinceLast = diffCalendarDays(latest.sentAt, todayIso);
  const cooldown =
    alert.status === 'overdue' ? OVERDUE_COOLDOWN_DAYS : UPCOMING_COOLDOWN_DAYS;

  return daysSinceLast >= cooldown;
}

export function buildPushNotificationPayload(vehicle, alertsToSend) {
  const overdueCount = alertsToSend.filter((a) => a.status === 'overdue').length;
  const upcomingCount = alertsToSend.length - overdueCount;
  const carName = vehicle.nickname || `${vehicle.brand} ${vehicle.model}`;

  let title = `Revisa • ${carName}`;
  if (overdueCount > 0) {
    title = `Revisa: ${overdueCount} alerta(s) atrasado(s) (${carName})`;
  } else if (upcomingCount > 0) {
    title = `Revisa: ${upcomingCount} revisão(ões) próxima(s) (${carName})`;
  }

  const previewLines = alertsToSend
    .slice(0, 3)
    .map((a) => `• ${a.title} (${a.reasonText})`);
  if (alertsToSend.length > 3) {
    previewLines.push(`+ ${alertsToSend.length - 3} outro(s) item(ns)`);
  }

  return {
    title,
    body: previewLines.join('\n'),
    url: '/revisoes',
    tag: `revisa-daily-${vehicle.id}`,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
  };
}

export function normalizeVapidSubject(
  rawSubject,
  fallbackUrl = 'https://revisa-d8704.web.app',
) {
  const cleaned = String(rawSubject || '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim();

  if (!cleaned) {
    return fallbackUrl;
  }

  if (/^mailto:/i.test(cleaned)) {
    return `mailto:${cleaned.slice(7).trim()}`;
  }

  if (/^https?:\/\//i.test(cleaned)) {
    return cleaned;
  }

  if (cleaned.includes('@') && !/\s/.test(cleaned)) {
    return `mailto:${cleaned}`;
  }

  try {
    const asUrl = new URL(`https://${cleaned}`);
    if (asUrl.hostname.includes('.')) {
      return asUrl.origin;
    }
  } catch {
    // Cai no fallback válido
  }

  return fallbackUrl;
}

export function buildEmailHtml(
  vehicle,
  alertsToSend,
  appUrl = 'https://revisa-d8704.web.app',
) {
  const carName = `${vehicle.brand} ${vehicle.model} (${vehicle.year})`;
  const rows = alertsToSend
    .map((a) => {
      const badgeColor = a.status === 'overdue' ? '#be123c' : '#b45309';
      const badgeLabel = a.status === 'overdue' ? 'ATRASADO' : 'PRÓXIMO';
      return `<li style="margin-bottom:10px;line-height:1.45;">
        <strong style="color:${badgeColor};">[${badgeLabel}]</strong>
        <strong>${a.title}</strong> — ${a.reasonText}
      </li>`;
    })
    .join('');

  return `<!doctype html>
<html lang="pt-BR">
  <body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f2f2f7;padding:24px;color:#0f172a;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;padding:24px;border:1px solid #e2e8f0;">
      <h2 style="margin:0 0 8px;color:#0f766e;">Revisa — Lembretes do seu veículo</h2>
      <p style="margin:0 0 16px;color:#475569;font-size:14px;">Resumo diário para <strong>${carName}</strong>:</p>
      <ul style="padding-left:18px;margin:0 0 20px;font-size:14px;">${rows}</ul>
      <a href="${appUrl}/revisoes" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:10px;font-size:14px;">
        Abrir plano no Revisa
      </a>
    </div>
  </body>
</html>`;
}
