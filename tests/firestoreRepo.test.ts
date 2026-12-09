import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Firestore } from 'firebase/firestore';

const mockAddDoc = vi.fn();
const mockCollection = vi.fn((_db: unknown, ...segments: string[]) => ({
  path: segments.join('/'),
}));
const mockDeleteDoc = vi.fn();
const mockDoc = vi.fn((...args: unknown[]) => {
  if (args.length === 1) {
    return { id: 'generated-batch-id', parent: args[0] };
  }
  const [, ...segments] = args as [unknown, ...string[]];
  return { id: segments[segments.length - 1], path: segments.join('/') };
});
const mockGetDoc = vi.fn();
const mockGetDocs = vi.fn();
const mockOnSnapshot = vi.fn();
const mockOrderBy = vi.fn((field: string, dir?: string) => ({
  type: 'orderBy',
  field,
  dir,
}));
const mockQuery = vi.fn((colRef: unknown, ...constraints: unknown[]) => ({
  colRef,
  constraints,
}));
const mockSetDoc = vi.fn();
const mockUpdateDoc = vi.fn();
const mockWhere = vi.fn((field: string, op: string, val: unknown) => ({
  type: 'where',
  field,
  op,
  val,
}));
const batchSet = vi.fn();
const batchDelete = vi.fn();
const batchCommit = vi.fn();
const mockWriteBatch = vi.fn(() => ({
  set: batchSet,
  delete: batchDelete,
  commit: batchCommit,
}));

vi.mock('firebase/firestore', () => ({
  addDoc: (...args: unknown[]) => mockAddDoc(...args),
  collection: (...args: [unknown, ...string[]]) => mockCollection(...args),
  deleteDoc: (...args: unknown[]) => mockDeleteDoc(...args),
  doc: (...args: unknown[]) => mockDoc(...args),
  getDoc: (...args: unknown[]) => mockGetDoc(...args),
  getDocs: (...args: unknown[]) => mockGetDocs(...args),
  onSnapshot: (...args: unknown[]) => mockOnSnapshot(...args),
  orderBy: (...args: [string, string?]) => mockOrderBy(...args),
  query: (...args: [unknown, ...unknown[]]) => mockQuery(...args),
  setDoc: (...args: unknown[]) => mockSetDoc(...args),
  updateDoc: (...args: unknown[]) => mockUpdateDoc(...args),
  where: (...args: [string, string, unknown]) => mockWhere(...args),
  writeBatch: () => mockWriteBatch(),
}));

import { DEFAULT_OWNER_SETTINGS } from '../src/domain/types';
import {
  addCopilotMessage,
  addNotificationLog,
  addOdometerReading,
  batchCreateMaintenanceItems,
  clearCopilotMessages,
  createExpense,
  createMaintenanceItem,
  createMaintenanceLog,
  createVehicle,
  deleteExpense,
  deleteMaintenanceItem,
  deleteMaintenanceLog,
  deleteOdometerReading,
  deletePushSubscription,
  deleteVehicle,
  getActiveVehicle,
  getOwnerSettings,
  listCopilotMessages,
  listExpenses,
  listMaintenanceItems,
  listMaintenanceLogs,
  listNotificationLogs,
  listOdometerReadings,
  listPushSubscriptions,
  saveOwnerSettings,
  savePushSubscription,
  stripUndefined,
  subscribeOwnerSettings,
  updateExpense,
  updateMaintenanceItem,
  updateVehicle,
  userCollectionPath,
  userDocPath,
} from '../src/services/firestoreRepo';

const fakeDb = {} as Firestore;
const UID = 'owner-uid-42';
const VEHICLE_ID = 'veh-01';

describe('Repositório tipado do Firestore (firestoreRepo.ts)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAddDoc.mockResolvedValue({ id: 'new-doc-id' });
    mockSetDoc.mockResolvedValue(undefined);
    mockUpdateDoc.mockResolvedValue(undefined);
    mockDeleteDoc.mockResolvedValue(undefined);
    batchCommit.mockResolvedValue(undefined);
  });

  it('stripUndefined remove propriedades undefined recursivamente', () => {
    const cleaned = stripUndefined({
      a: 1,
      b: undefined,
      nested: { x: 'ok', y: undefined },
      list: [{ keep: true, drop: undefined }, undefined],
    });
    expect(cleaned).toEqual({
      a: 1,
      nested: { x: 'ok' },
      list: [{ keep: true }],
    });
  });

  it('monta caminhos sob users/{uid}/... e rejeita UID/ID vazios', () => {
    expect(userCollectionPath(UID, 'vehicles')).toBe(`users/${UID}/vehicles`);
    expect(userDocPath(UID, 'settings', 'preferences')).toBe(
      `users/${UID}/settings/preferences`,
    );
    expect(() => userCollectionPath('   ', 'vehicles')).toThrow();
    expect(() => userDocPath(UID, 'vehicles', '')).toThrow();
  });

  it('settings: retorna defaults quando ausente, salva com merge e assina snapshot', async () => {
    mockGetDoc.mockResolvedValueOnce({ exists: () => false });
    const defaults = await getOwnerSettings(UID, fakeDb);
    expect(defaults).toEqual(DEFAULT_OWNER_SETTINGS);

    mockGetDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ theme: 'dark', alertLeadDays: 45 }),
    });
    const saved = await saveOwnerSettings(
      UID,
      { theme: 'dark', alertLeadDays: 45, geminiApiKey: undefined },
      fakeDb,
    );
    expect(mockSetDoc).toHaveBeenCalledTimes(1);
    const writtenPayload = mockSetDoc.mock.calls[0][1] as Record<
      string,
      unknown
    >;
    expect(writtenPayload).not.toHaveProperty('geminiApiKey');
    expect(saved.theme).toBe('dark');
    expect(saved.alertLeadDays).toBe(45);

    const onData = vi.fn();
    mockOnSnapshot.mockImplementationOnce((_ref, cb) => {
      cb({ exists: () => true, data: () => ({ theme: 'light' }) });
      return () => undefined;
    });
    subscribeOwnerSettings(UID, onData, undefined, fakeDb);
    expect(onData).toHaveBeenCalledWith(
      expect.objectContaining({ theme: 'light', alertLeadKm: 1000 }),
    );
  });

  it('vehicles: cria, busca ativo, atualiza e remove', async () => {
    const created = await createVehicle(
      UID,
      {
        brand: 'Honda',
        model: 'Civic Touring',
        year: 2021,
        fuelType: 'gasolina',
        currentOdometerKm: 42000,
        lastOdometerDate: '2026-12-08',
        estimatedMonthlyKm: 1100,
        isActive: true,
      },
      fakeDb,
    );
    expect(created.id).toBe('new-doc-id');
    expect(mockAddDoc).toHaveBeenCalledWith(
      { path: `users/${UID}/vehicles` },
      expect.objectContaining({ brand: 'Honda', model: 'Civic Touring' }),
    );

    mockGetDocs.mockResolvedValueOnce({
      docs: [
        { id: 'v-inactive', data: () => ({ brand: 'VW', isActive: false }) },
        { id: 'v-active', data: () => ({ brand: 'Honda', isActive: true }) },
      ],
    });
    const active = await getActiveVehicle(UID, fakeDb);
    expect(active?.id).toBe('v-active');

    await updateVehicle(UID, 'v-active', { currentOdometerKm: 43500 }, fakeDb);
    expect(mockUpdateDoc).toHaveBeenCalledTimes(1);

    await deleteVehicle(UID, 'v-active', fakeDb);
    expect(mockDeleteDoc).toHaveBeenCalledWith(
      expect.objectContaining({ path: `users/${UID}/vehicles/v-active` }),
    );
  });

  it('odometerReadings: adiciona, lista por veículo e remove', async () => {
    const reading = await addOdometerReading(
      UID,
      {
        vehicleId: VEHICLE_ID,
        odometerKm: 42500,
        date: '2026-12-08',
        source: 'manual',
      },
      fakeDb,
    );
    expect(reading.id).toBe('new-doc-id');

    mockGetDocs.mockResolvedValueOnce({
      docs: [{ id: 'r1', data: () => ({ odometerKm: 42500 }) }],
    });
    const readings = await listOdometerReadings(UID, VEHICLE_ID, fakeDb);
    expect(readings).toHaveLength(1);

    await deleteOdometerReading(UID, 'r1', fakeDb);
    expect(mockDeleteDoc).toHaveBeenCalledTimes(1);
  });

  it('maintenanceItems e maintenanceLogs: CRUD + criação em lote', async () => {
    const item = await createMaintenanceItem(
      UID,
      {
        vehicleId: VEHICLE_ID,
        title: 'Troca de óleo',
        category: 'motor',
        kind: 'preventive',
        intervalKm: 10000,
        intervalMonths: 12,
        priority: 'critical',
        source: 'ai_fipe',
        isActive: true,
      },
      fakeDb,
    );
    expect(item.id).toBe('new-doc-id');

    const batchItems = await batchCreateMaintenanceItems(
      UID,
      [
        {
          vehicleId: VEHICLE_ID,
          title: 'Filtro de ar',
          category: 'motor',
          kind: 'preventive',
          priority: 'recommended',
          source: 'template',
          isActive: true,
        },
        {
          vehicleId: VEHICLE_ID,
          title: 'IPVA',
          category: 'documento',
          kind: 'document',
          priority: 'critical',
          source: 'manual',
          isActive: true,
        },
      ],
      fakeDb,
    );
    expect(batchItems).toHaveLength(2);
    expect(batchSet).toHaveBeenCalledTimes(2);
    expect(batchCommit).toHaveBeenCalledTimes(1);

    mockGetDocs.mockResolvedValueOnce({
      docs: [{ id: 'm1', data: () => ({ title: 'Troca de óleo' }) }],
    });
    expect(await listMaintenanceItems(UID, VEHICLE_ID, fakeDb)).toHaveLength(1);

    await updateMaintenanceItem(UID, 'm1', { nextDueKm: 52000 }, fakeDb);
    await deleteMaintenanceItem(UID, 'm1', fakeDb);

    const log = await createMaintenanceLog(
      UID,
      {
        vehicleId: VEHICLE_ID,
        itemId: 'm1',
        itemTitle: 'Troca de óleo',
        date: '2026-12-08',
        odometerKm: 42000,
        cost: 380,
        attachments: [],
      },
      fakeDb,
    );
    expect(log.id).toBe('new-doc-id');

    mockGetDocs.mockResolvedValueOnce({
      docs: [{ id: 'l1', data: () => ({ itemTitle: 'Troca de óleo' }) }],
    });
    expect(await listMaintenanceLogs(UID, VEHICLE_ID, fakeDb)).toHaveLength(1);
    await deleteMaintenanceLog(UID, 'l1', fakeDb);
  });

  it('expenses, copilotMessages, pushSubscriptions e notificationLogs: operações completas', async () => {
    const expense = await createExpense(
      UID,
      {
        vehicleId: VEHICLE_ID,
        date: '2026-12-08',
        category: 'combustivel',
        amount: 265.5,
        odometerKm: 42500,
        fuelDetails: {
          liters: 44.25,
          pricePerLiter: 6.0,
          fuelType: 'gasolina',
          fullTank: true,
        },
        attachments: [],
      },
      fakeDb,
    );
    expect(expense.id).toBe('new-doc-id');

    mockGetDocs.mockResolvedValueOnce({
      docs: [{ id: 'e1', data: () => ({ amount: 265.5 }) }],
    });
    expect(await listExpenses(UID, VEHICLE_ID, fakeDb)).toHaveLength(1);
    await updateExpense(UID, 'e1', { amount: 270 }, fakeDb);
    await deleteExpense(UID, 'e1', fakeDb);

    const msg = await addCopilotMessage(
      UID,
      {
        vehicleId: VEHICLE_ID,
        role: 'user',
        content: 'Qual óleo usar no meu Civic?',
      },
      fakeDb,
    );
    expect(msg.id).toBe('new-doc-id');

    mockGetDocs.mockResolvedValueOnce({
      docs: [
        { id: 'c1', data: () => ({ role: 'user', content: 'oi' }) },
        { id: 'c2', data: () => ({ role: 'assistant', content: 'olá' }) },
      ],
    });
    expect(await listCopilotMessages(UID, VEHICLE_ID, fakeDb)).toHaveLength(2);

    mockGetDocs.mockResolvedValueOnce({
      docs: [{ id: 'c1', data: () => ({}) }],
    });
    expect(await clearCopilotMessages(UID, VEHICLE_ID, fakeDb)).toBe(1);
    expect(batchDelete).toHaveBeenCalledTimes(1);

    mockGetDoc.mockResolvedValueOnce({ exists: () => false });
    const sub = await savePushSubscription(
      UID,
      'device-chrome',
      {
        endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
        keys: { p256dh: 'k1', auth: 'k2' },
        deviceLabel: 'Chrome Android',
      },
      fakeDb,
    );
    expect(sub.id).toBe('device-chrome');

    mockGetDocs.mockResolvedValueOnce({
      docs: [{ id: 'device-chrome', data: () => ({ deviceLabel: 'Chrome' }) }],
    });
    expect(await listPushSubscriptions(UID, fakeDb)).toHaveLength(1);
    await deletePushSubscription(UID, 'device-chrome', fakeDb);

    const notif = await addNotificationLog(
      UID,
      {
        itemId: 'm1',
        statusAtSend: 'upcoming',
        sentAt: '2026-12-08T11:00:00Z',
        channels: ['web_push'],
      },
      fakeDb,
    );
    expect(notif.id).toBe('new-doc-id');

    mockGetDocs.mockResolvedValueOnce({
      docs: [{ id: 'n1', data: () => ({ itemId: 'm1' }) }],
    });
    expect(await listNotificationLogs(UID, [], fakeDb)).toHaveLength(1);
  });
});
