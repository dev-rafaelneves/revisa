import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error Módulo ESM puro do script Node.js de cron
import * as reminderCore from '../scripts/reminderCore.mjs';

describe('Passo 10 — Automação Diária (scripts/reminderCore.mjs & GitHub Actions)', () => {
  it('projeta quilometragem e avalia alertas overdue/upcoming corretamente', () => {
    const vehicle = {
      id: 'veh-1',
      brand: 'Honda',
      model: 'Civic',
      year: 2022,
      currentOdometerKm: 49500,
      lastOdometerDate: '2026-11-29',
      estimatedMonthlyKm: 1500,
    };

    const projection = reminderCore.projectOdometerKm(
      vehicle,
      [
        { date: '2026-10-30', odometerKm: 48000 },
        { date: '2026-11-29', odometerKm: 49500 }, // 50 km/dia exatos
      ],
      '2026-12-09', // +10 dias => +500 km => 50.000 km
    );

    expect(projection.realKm).toBe(49500);
    expect(projection.projectedKm).toBe(50000);

    const alerts = reminderCore.evaluateDueAlerts(
      [
        {
          id: 'i-overdue',
          title: 'Troca de óleo',
          kind: 'preventive',
          nextDueKm: 49900,
          nextDueDate: '2027-03-01',
          isActive: true,
        },
        {
          id: 'i-upcoming',
          title: 'IPVA',
          kind: 'document',
          nextDueDate: '2026-12-25',
          isActive: true,
        },
        {
          id: 'i-ok',
          title: 'Velas',
          kind: 'preventive',
          nextDueKm: 75000,
          nextDueDate: '2028-01-01',
          isActive: true,
        },
      ],
      {
        projectedKm: projection.projectedKm,
        referenceDate: '2026-12-09',
        alertLeadKm: 1000,
        alertLeadDays: 30,
      },
    );

    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toMatchObject({ itemId: 'i-overdue', status: 'overdue' });
    expect(alerts[1]).toMatchObject({ itemId: 'i-upcoming', status: 'upcoming' });
  });

  it('aplica deduplicação inteligente (7d upcoming, 3d overdue, imediato ao escalar)', () => {
    const upcomingAlert = { itemId: 'a1', status: 'upcoming' };
    const overdueAlert = { itemId: 'a1', status: 'overdue' };

    // Sem histórico => envia
    expect(
      reminderCore.shouldSendNotification(upcomingAlert, [], '2026-12-09'),
    ).toBe(true);

    // Upcoming enviado há 3 dias => pula (cooldown 7 dias)
    expect(
      reminderCore.shouldSendNotification(
        upcomingAlert,
        [{ itemId: 'a1', statusAtSend: 'upcoming', sentAt: '2026-12-06T11:00:00Z' }],
        '2026-12-09',
      ),
    ).toBe(false);

    // Upcoming enviado há 7 dias => reenvia
    expect(
      reminderCore.shouldSendNotification(
        upcomingAlert,
        [{ itemId: 'a1', statusAtSend: 'upcoming', sentAt: '2026-12-02T11:00:00Z' }],
        '2026-12-09',
      ),
    ).toBe(true);

    // Escalou de upcoming (ontem) para overdue (hoje) => envia imediatamente!
    expect(
      reminderCore.shouldSendNotification(
        overdueAlert,
        [{ itemId: 'a1', statusAtSend: 'upcoming', sentAt: '2026-12-08T11:00:00Z' }],
        '2026-12-09',
      ),
    ).toBe(true);

    // Overdue enviado há 2 dias => pula (cooldown 3 dias)
    expect(
      reminderCore.shouldSendNotification(
        overdueAlert,
        [{ itemId: 'a1', statusAtSend: 'overdue', sentAt: '2026-12-07T11:00:00Z' }],
        '2026-12-09',
      ),
    ).toBe(false);

    // Overdue enviado há 3 dias => reenvia
    expect(
      reminderCore.shouldSendNotification(
        overdueAlert,
        [{ itemId: 'a1', statusAtSend: 'overdue', sentAt: '2026-12-06T11:00:00Z' }],
        '2026-12-09',
      ),
    ).toBe(true);
  });

  it('monta payload Web Push + HTML de e-mail e verifica artefatos de workflow e SETUP.md', () => {
    const vehicle = {
      id: 'veh-1',
      brand: 'Honda',
      model: 'Civic',
      year: 2022,
    };
    const alerts = [
      {
        itemId: 'i1',
        title: 'Troca de óleo',
        status: 'overdue',
        reasonText: 'atrasado há 200 km',
      },
    ];

    const push = reminderCore.buildPushNotificationPayload(vehicle, alerts);
    expect(push.title).toContain('1 alerta(s) atrasado(s)');
    expect(push.body).toContain('Troca de óleo');
    expect(push.url).toBe('/revisoes');

    const html = reminderCore.buildEmailHtml(
      vehicle,
      alerts,
      'https://revisa-d8704.web.app',
    );
    expect(html).toContain('ATRASADO');
    expect(html).toContain('https://revisa-d8704.web.app/revisoes');

    const root = process.cwd();
    const workflow = fs.readFileSync(
      path.join(root, '.github/workflows/daily-reminders.yml'),
      'utf-8',
    );
    expect(workflow).toContain("cron: '0 11 * * *'");
    expect(workflow).toContain('VAPID_PRIVATE_KEY');
    expect(workflow).toContain('RESEND_API_KEY');
    expect(workflow).toContain('node scripts/daily-reminders.mjs');

    const setupDoc = fs.readFileSync(path.join(root, 'SETUP.md'), 'utf-8');
    expect(setupDoc).toContain('npx web-push generate-vapid-keys');
    expect(setupDoc).toContain('FIREBASE_SERVICE_ACCOUNT_JSON');
  });

  it('normaliza VAPID_SUBJECT para URL válida (mailto: ou https://) evitando falha no web-push', () => {
    expect(
      reminderCore.normalizeVapidSubject('rafael.neves@gmail.com'),
    ).toBe('mailto:rafael.neves@gmail.com');
    expect(
      reminderCore.normalizeVapidSubject('mailto:rafael.neves@gmail.com'),
    ).toBe('mailto:rafael.neves@gmail.com');
    expect(
      reminderCore.normalizeVapidSubject('https://revisa-d8704.web.app'),
    ).toBe('https://revisa-d8704.web.app');
    expect(
      reminderCore.normalizeVapidSubject(''),
    ).toBe('https://revisa-d8704.web.app');
    expect(
      reminderCore.normalizeVapidSubject('valor invalido sem email'),
    ).toBe('https://revisa-d8704.web.app');
  });
});
