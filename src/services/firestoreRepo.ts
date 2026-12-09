import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
  type QueryConstraint,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_OWNER_SETTINGS,
  type CopilotMessage,
  type Expense,
  type MaintenanceItem,
  type MaintenanceLog,
  type NotificationLog,
  type OdometerReading,
  type OwnerSettings,
  type PushSubscriptionRecord,
  type UserCollectionName,
  type Vehicle,
} from '../domain/types';
import { getFirebaseDb } from './firebase';

export const SETTINGS_DOC_ID = 'preferences';

/**
 * Remove recursivamente chaves com valor `undefined`, pois o Cloud Firestore
 * rejeita propriedades `undefined` em escritas.
 */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefined(item)) as unknown as T;
  }

  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        cleaned[k] = stripUndefined(v);
      }
    }
    return cleaned as T;
  }

  return value;
}

export function userCollectionPath(
  uid: string,
  col: UserCollectionName,
): string {
  const safeUid = uid.trim();
  if (!safeUid) {
    throw new Error('UID do usuário é obrigatório para acessar o Firestore.');
  }
  return `users/${safeUid}/${col}`;
}

export function userDocPath(
  uid: string,
  col: UserCollectionName,
  docId: string,
): string {
  const safeDocId = docId.trim();
  if (!safeDocId) {
    throw new Error('ID do documento é obrigatório.');
  }
  return `${userCollectionPath(uid, col)}/${safeDocId}`;
}

function resolveDb(db?: Firestore | null): Firestore {
  const resolved = db ?? getFirebaseDb();
  if (!resolved) {
    throw new Error(
      'Firebase Firestore não configurado. Verifique o arquivo .env.local.',
    );
  }
  return resolved;
}

function nowIso(): string {
  return new Date().toISOString();
}

function userColRef(db: Firestore, uid: string, col: UserCollectionName) {
  return collection(db, 'users', uid.trim(), col);
}

function userDocRef(
  db: Firestore,
  uid: string,
  col: UserCollectionName,
  docId: string,
) {
  return doc(db, 'users', uid.trim(), col, docId.trim());
}

function mapDoc<T extends { id: string }>(
  id: string,
  data: DocumentData,
): T {
  return { ...(data as Omit<T, 'id'>), id } as T;
}

// ============================================================================
// 1. SETTINGS (users/{uid}/settings/preferences)
// ============================================================================

export async function getOwnerSettings(
  uid: string,
  db?: Firestore,
): Promise<OwnerSettings> {
  const store = resolveDb(db);
  const snap = await getDoc(userDocRef(store, uid, 'settings', SETTINGS_DOC_ID));
  if (!snap.exists()) {
    return { ...DEFAULT_OWNER_SETTINGS };
  }
  return {
    ...DEFAULT_OWNER_SETTINGS,
    ...(snap.data() as Partial<OwnerSettings>),
  };
}

export async function saveOwnerSettings(
  uid: string,
  patch: Partial<OwnerSettings>,
  db?: Firestore,
): Promise<OwnerSettings> {
  const store = resolveDb(db);
  const payload = stripUndefined({
    ...patch,
    updatedAt: nowIso(),
  });
  await setDoc(userDocRef(store, uid, 'settings', SETTINGS_DOC_ID), payload, {
    merge: true,
  });
  return getOwnerSettings(uid, store);
}

export function subscribeOwnerSettings(
  uid: string,
  onData: (settings: OwnerSettings) => void,
  onError?: (error: Error) => void,
  db?: Firestore,
): Unsubscribe {
  const store = resolveDb(db);
  return onSnapshot(
    userDocRef(store, uid, 'settings', SETTINGS_DOC_ID),
    (snap) => {
      if (!snap.exists()) {
        onData({ ...DEFAULT_OWNER_SETTINGS });
        return;
      }
      onData({
        ...DEFAULT_OWNER_SETTINGS,
        ...(snap.data() as Partial<OwnerSettings>),
      });
    },
    (err) => onError?.(err),
  );
}

// ============================================================================
// 2. VEHICLES (users/{uid}/vehicles/{vehicleId})
// ============================================================================

export type CreateVehicleInput = Omit<Vehicle, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateVehicleInput = Partial<Omit<Vehicle, 'id' | 'createdAt'>>;

export async function listVehicles(
  uid: string,
  db?: Firestore,
): Promise<Vehicle[]> {
  const store = resolveDb(db);
  const q = query(
    userColRef(store, uid, 'vehicles'),
    orderBy('createdAt', 'desc'),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapDoc<Vehicle>(d.id, d.data()));
}

export async function getActiveVehicle(
  uid: string,
  db?: Firestore,
): Promise<Vehicle | null> {
  const vehicles = await listVehicles(uid, db);
  return vehicles.find((v) => v.isActive) ?? vehicles[0] ?? null;
}

export async function createVehicle(
  uid: string,
  input: CreateVehicleInput,
  db?: Firestore,
): Promise<Vehicle> {
  const store = resolveDb(db);
  const timestamp = nowIso();
  const payload = stripUndefined({
    ...input,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  const ref = await addDoc(userColRef(store, uid, 'vehicles'), payload);
  return { ...(payload as Omit<Vehicle, 'id'>), id: ref.id };
}

export async function updateVehicle(
  uid: string,
  vehicleId: string,
  patch: UpdateVehicleInput,
  db?: Firestore,
): Promise<void> {
  const store = resolveDb(db);
  await updateDoc(
    userDocRef(store, uid, 'vehicles', vehicleId),
    stripUndefined({
      ...patch,
      updatedAt: nowIso(),
    }),
  );
}

export async function deleteVehicle(
  uid: string,
  vehicleId: string,
  db?: Firestore,
): Promise<void> {
  const store = resolveDb(db);
  await deleteDoc(userDocRef(store, uid, 'vehicles', vehicleId));
}

export function subscribeVehicles(
  uid: string,
  onData: (vehicles: Vehicle[]) => void,
  onError?: (error: Error) => void,
  db?: Firestore,
): Unsubscribe {
  const store = resolveDb(db);
  const q = query(
    userColRef(store, uid, 'vehicles'),
    orderBy('createdAt', 'desc'),
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => mapDoc<Vehicle>(d.id, d.data()))),
    (err) => onError?.(err),
  );
}

// ============================================================================
// 3. ODOMETER READINGS (users/{uid}/odometerReadings/{readingId})
// ============================================================================

export type CreateOdometerReadingInput = Omit<
  OdometerReading,
  'id' | 'createdAt'
>;

export async function listOdometerReadings(
  uid: string,
  vehicleId: string,
  db?: Firestore,
): Promise<OdometerReading[]> {
  const store = resolveDb(db);
  const q = query(
    userColRef(store, uid, 'odometerReadings'),
    where('vehicleId', '==', vehicleId),
    orderBy('date', 'desc'),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapDoc<OdometerReading>(d.id, d.data()));
}

export async function addOdometerReading(
  uid: string,
  input: CreateOdometerReadingInput,
  db?: Firestore,
): Promise<OdometerReading> {
  const store = resolveDb(db);
  const payload = stripUndefined({
    ...input,
    createdAt: nowIso(),
  });
  const ref = await addDoc(userColRef(store, uid, 'odometerReadings'), payload);
  return { ...(payload as Omit<OdometerReading, 'id'>), id: ref.id };
}

export async function deleteOdometerReading(
  uid: string,
  readingId: string,
  db?: Firestore,
): Promise<void> {
  const store = resolveDb(db);
  await deleteDoc(userDocRef(store, uid, 'odometerReadings', readingId));
}

// ============================================================================
// 4. MAINTENANCE ITEMS (users/{uid}/maintenanceItems/{itemId})
// ============================================================================

export type CreateMaintenanceItemInput = Omit<
  MaintenanceItem,
  'id' | 'createdAt' | 'updatedAt'
>;
export type UpdateMaintenanceItemInput = Partial<
  Omit<MaintenanceItem, 'id' | 'createdAt'>
>;

export async function listMaintenanceItems(
  uid: string,
  vehicleId: string,
  db?: Firestore,
): Promise<MaintenanceItem[]> {
  const store = resolveDb(db);
  const q = query(
    userColRef(store, uid, 'maintenanceItems'),
    where('vehicleId', '==', vehicleId),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapDoc<MaintenanceItem>(d.id, d.data()));
}

export async function createMaintenanceItem(
  uid: string,
  input: CreateMaintenanceItemInput,
  db?: Firestore,
): Promise<MaintenanceItem> {
  const store = resolveDb(db);
  const timestamp = nowIso();
  const payload = stripUndefined({
    ...input,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  const ref = await addDoc(
    userColRef(store, uid, 'maintenanceItems'),
    payload,
  );
  return { ...(payload as Omit<MaintenanceItem, 'id'>), id: ref.id };
}

export async function batchCreateMaintenanceItems(
  uid: string,
  items: CreateMaintenanceItemInput[],
  db?: Firestore,
): Promise<MaintenanceItem[]> {
  if (items.length === 0) return [];
  const store = resolveDb(db);
  const batch = writeBatch(store);
  const timestamp = nowIso();
  const colRef = userColRef(store, uid, 'maintenanceItems');
  const created: MaintenanceItem[] = [];

  for (const item of items) {
    const newDocRef = doc(colRef);
    const payload = stripUndefined({
      ...item,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    batch.set(newDocRef, payload);
    created.push({ ...(payload as Omit<MaintenanceItem, 'id'>), id: newDocRef.id });
  }

  await batch.commit();
  return created;
}

export async function updateMaintenanceItem(
  uid: string,
  itemId: string,
  patch: UpdateMaintenanceItemInput,
  db?: Firestore,
): Promise<void> {
  const store = resolveDb(db);
  await updateDoc(
    userDocRef(store, uid, 'maintenanceItems', itemId),
    stripUndefined({
      ...patch,
      updatedAt: nowIso(),
    }),
  );
}

export async function deleteMaintenanceItem(
  uid: string,
  itemId: string,
  db?: Firestore,
): Promise<void> {
  const store = resolveDb(db);
  await deleteDoc(userDocRef(store, uid, 'maintenanceItems', itemId));
}

export function subscribeMaintenanceItems(
  uid: string,
  vehicleId: string,
  onData: (items: MaintenanceItem[]) => void,
  onError?: (error: Error) => void,
  db?: Firestore,
): Unsubscribe {
  const store = resolveDb(db);
  const q = query(
    userColRef(store, uid, 'maintenanceItems'),
    where('vehicleId', '==', vehicleId),
  );
  return onSnapshot(
    q,
    (snap) =>
      onData(snap.docs.map((d) => mapDoc<MaintenanceItem>(d.id, d.data()))),
    (err) => onError?.(err),
  );
}

// ============================================================================
// 5. MAINTENANCE LOGS (users/{uid}/maintenanceLogs/{logId})
// ============================================================================

export type CreateMaintenanceLogInput = Omit<MaintenanceLog, 'id' | 'createdAt'>;

export async function listMaintenanceLogs(
  uid: string,
  vehicleId: string,
  db?: Firestore,
): Promise<MaintenanceLog[]> {
  const store = resolveDb(db);
  const q = query(
    userColRef(store, uid, 'maintenanceLogs'),
    where('vehicleId', '==', vehicleId),
    orderBy('date', 'desc'),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapDoc<MaintenanceLog>(d.id, d.data()));
}

export async function createMaintenanceLog(
  uid: string,
  input: CreateMaintenanceLogInput,
  db?: Firestore,
): Promise<MaintenanceLog> {
  const store = resolveDb(db);
  const payload = stripUndefined({
    ...input,
    attachments: input.attachments ?? [],
    createdAt: nowIso(),
  });
  const ref = await addDoc(userColRef(store, uid, 'maintenanceLogs'), payload);
  return { ...(payload as Omit<MaintenanceLog, 'id'>), id: ref.id };
}

export async function deleteMaintenanceLog(
  uid: string,
  logId: string,
  db?: Firestore,
): Promise<void> {
  const store = resolveDb(db);
  await deleteDoc(userDocRef(store, uid, 'maintenanceLogs', logId));
}

// ============================================================================
// 6. EXPENSES (users/{uid}/expenses/{expenseId})
// ============================================================================

export type CreateExpenseInput = Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>;
export type UpdateExpenseInput = Partial<Omit<Expense, 'id' | 'createdAt'>>;

export async function listExpenses(
  uid: string,
  vehicleId: string,
  db?: Firestore,
): Promise<Expense[]> {
  const store = resolveDb(db);
  const q = query(
    userColRef(store, uid, 'expenses'),
    where('vehicleId', '==', vehicleId),
    orderBy('date', 'desc'),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapDoc<Expense>(d.id, d.data()));
}

export async function createExpense(
  uid: string,
  input: CreateExpenseInput,
  db?: Firestore,
): Promise<Expense> {
  const store = resolveDb(db);
  const timestamp = nowIso();
  const payload = stripUndefined({
    ...input,
    attachments: input.attachments ?? [],
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  const ref = await addDoc(userColRef(store, uid, 'expenses'), payload);
  return { ...(payload as Omit<Expense, 'id'>), id: ref.id };
}

export async function updateExpense(
  uid: string,
  expenseId: string,
  patch: UpdateExpenseInput,
  db?: Firestore,
): Promise<void> {
  const store = resolveDb(db);
  await updateDoc(
    userDocRef(store, uid, 'expenses', expenseId),
    stripUndefined({
      ...patch,
      updatedAt: nowIso(),
    }),
  );
}

export async function deleteExpense(
  uid: string,
  expenseId: string,
  db?: Firestore,
): Promise<void> {
  const store = resolveDb(db);
  await deleteDoc(userDocRef(store, uid, 'expenses', expenseId));
}

export function subscribeExpenses(
  uid: string,
  vehicleId: string,
  onData: (expenses: Expense[]) => void,
  onError?: (error: Error) => void,
  db?: Firestore,
): Unsubscribe {
  const store = resolveDb(db);
  const q = query(
    userColRef(store, uid, 'expenses'),
    where('vehicleId', '==', vehicleId),
    orderBy('date', 'desc'),
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => mapDoc<Expense>(d.id, d.data()))),
    (err) => onError?.(err),
  );
}

// ============================================================================
// 7. COPILOT MESSAGES (users/{uid}/copilotMessages/{messageId})
// ============================================================================

export type CreateCopilotMessageInput = Omit<CopilotMessage, 'id' | 'createdAt'>;

export async function listCopilotMessages(
  uid: string,
  vehicleId: string,
  db?: Firestore,
): Promise<CopilotMessage[]> {
  const store = resolveDb(db);
  const q = query(
    userColRef(store, uid, 'copilotMessages'),
    where('vehicleId', '==', vehicleId),
    orderBy('createdAt', 'asc'),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapDoc<CopilotMessage>(d.id, d.data()));
}

export async function addCopilotMessage(
  uid: string,
  input: CreateCopilotMessageInput,
  db?: Firestore,
): Promise<CopilotMessage> {
  const store = resolveDb(db);
  const payload = stripUndefined({
    ...input,
    createdAt: nowIso(),
  });
  const ref = await addDoc(userColRef(store, uid, 'copilotMessages'), payload);
  return { ...(payload as Omit<CopilotMessage, 'id'>), id: ref.id };
}

export async function clearCopilotMessages(
  uid: string,
  vehicleId: string,
  db?: Firestore,
): Promise<number> {
  const store = resolveDb(db);
  const messages = await listCopilotMessages(uid, vehicleId, store);
  if (messages.length === 0) return 0;

  const batch = writeBatch(store);
  for (const msg of messages) {
    batch.delete(userDocRef(store, uid, 'copilotMessages', msg.id));
  }
  await batch.commit();
  return messages.length;
}

export function subscribeCopilotMessages(
  uid: string,
  vehicleId: string,
  onData: (messages: CopilotMessage[]) => void,
  onError?: (error: Error) => void,
  db?: Firestore,
): Unsubscribe {
  const store = resolveDb(db);
  const q = query(
    userColRef(store, uid, 'copilotMessages'),
    where('vehicleId', '==', vehicleId),
    orderBy('createdAt', 'asc'),
  );
  return onSnapshot(
    q,
    (snap) =>
      onData(snap.docs.map((d) => mapDoc<CopilotMessage>(d.id, d.data()))),
    (err) => onError?.(err),
  );
}

// ============================================================================
// 8. PUSH SUBSCRIPTIONS (users/{uid}/pushSubscriptions/{subId})
// ============================================================================

export type SavePushSubscriptionInput = Omit<
  PushSubscriptionRecord,
  'id' | 'createdAt' | 'updatedAt'
>;

export async function listPushSubscriptions(
  uid: string,
  db?: Firestore,
): Promise<PushSubscriptionRecord[]> {
  const store = resolveDb(db);
  const snap = await getDocs(userColRef(store, uid, 'pushSubscriptions'));
  return snap.docs.map((d) => mapDoc<PushSubscriptionRecord>(d.id, d.data()));
}

export async function savePushSubscription(
  uid: string,
  subId: string,
  input: SavePushSubscriptionInput,
  db?: Firestore,
): Promise<PushSubscriptionRecord> {
  const store = resolveDb(db);
  const timestamp = nowIso();
  const docRef = userDocRef(store, uid, 'pushSubscriptions', subId);
  const existing = await getDoc(docRef);
  const createdAt =
    existing.exists() && typeof existing.data().createdAt === 'string'
      ? (existing.data().createdAt as string)
      : timestamp;

  const payload = stripUndefined({
    ...input,
    createdAt,
    updatedAt: timestamp,
  });

  await setDoc(docRef, payload, { merge: true });
  return { ...(payload as Omit<PushSubscriptionRecord, 'id'>), id: subId };
}

export async function deletePushSubscription(
  uid: string,
  subId: string,
  db?: Firestore,
): Promise<void> {
  const store = resolveDb(db);
  await deleteDoc(userDocRef(store, uid, 'pushSubscriptions', subId));
}

// ============================================================================
// 9. NOTIFICATION LOGS (users/{uid}/notificationLogs/{logId})
// ============================================================================

export type CreateNotificationLogInput = Omit<NotificationLog, 'id'>;

export async function listNotificationLogs(
  uid: string,
  constraints: QueryConstraint[] = [],
  db?: Firestore,
): Promise<NotificationLog[]> {
  const store = resolveDb(db);
  const q =
    constraints.length > 0
      ? query(userColRef(store, uid, 'notificationLogs'), ...constraints)
      : query(
          userColRef(store, uid, 'notificationLogs'),
          orderBy('sentAt', 'desc'),
        );
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapDoc<NotificationLog>(d.id, d.data()));
}

export async function addNotificationLog(
  uid: string,
  input: CreateNotificationLogInput,
  db?: Firestore,
): Promise<NotificationLog> {
  const store = resolveDb(db);
  const payload = stripUndefined(input);
  const ref = await addDoc(userColRef(store, uid, 'notificationLogs'), payload);
  return { ...payload, id: ref.id };
}
