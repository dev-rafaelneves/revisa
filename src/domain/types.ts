import type { ThemePreference } from '../context/theme';

export interface DriveFileRef {
  driveFileId: string;
  name: string;
  mimeType: string;
  webViewLink: string;
  sizeBytes?: number;
  uploadedAt: string;
}

export interface DriveFolderIds {
  root: string;
  manuals: string;
  receipts: string;
}

export interface OwnerSettings {
  theme: ThemePreference;
  alertLeadDays: number;
  alertLeadKm: number;
  geminiApiKey?: string;
  preferredGeminiModel?: string;
  driveFolderIds?: DriveFolderIds;
  driveConnectedEmail?: string;
  pushEnabled: boolean;
  updatedAt: string;
}

export const DEFAULT_OWNER_SETTINGS: OwnerSettings = {
  theme: 'system',
  alertLeadDays: 30,
  alertLeadKm: 1000,
  pushEnabled: false,
  updatedAt: '',
};

export type FuelType =
  | 'flex'
  | 'gasolina'
  | 'etanol'
  | 'diesel'
  | 'gnv'
  | 'hibrido'
  | 'eletrico';

export type TransmissionType =
  | 'manual'
  | 'automatico'
  | 'cvt'
  | 'automatizado';

export interface Vehicle {
  id: string;
  fipeBrandId?: string;
  fipeModelId?: string;
  fipeYearId?: string;
  brand: string;
  model: string;
  year: number;
  fuelType: FuelType;
  engine?: string;
  transmission?: TransmissionType;
  plate?: string;
  nickname?: string;
  currentOdometerKm: number;
  lastOdometerDate: string;
  estimatedMonthlyKm: number;
  manualFile?: DriveFileRef;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type OdometerReadingSource = 'manual' | 'fuel' | 'maintenance';

export interface OdometerReading {
  id: string;
  vehicleId: string;
  odometerKm: number;
  date: string;
  source: OdometerReadingSource;
  referenceId?: string;
  createdAt: string;
}

export type MaintenanceCategory =
  | 'motor'
  | 'freios'
  | 'pneus'
  | 'eletrica'
  | 'fluidos'
  | 'suspensao'
  | 'ar'
  | 'documento'
  | 'outros';

export type MaintenanceKind = 'preventive' | 'document';
export type MaintenancePriority = 'critical' | 'recommended' | 'optional';
export type MaintenanceSource = 'ai_fipe' | 'ai_pdf' | 'manual' | 'template';

export interface MaintenanceItem {
  id: string;
  vehicleId: string;
  title: string;
  category: MaintenanceCategory;
  kind: MaintenanceKind;
  intervalKm?: number;
  intervalMonths?: number;
  lastDoneKm?: number;
  lastDoneDate?: string;
  nextDueKm?: number;
  nextDueDate?: string;
  priority: MaintenancePriority;
  notes?: string;
  source: MaintenanceSource;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MaintenanceLog {
  id: string;
  vehicleId: string;
  itemId: string;
  itemTitle: string;
  date: string;
  odometerKm: number;
  cost?: number;
  workshop?: string;
  notes?: string;
  expenseId?: string;
  attachments: DriveFileRef[];
  createdAt: string;
}

export type ExpenseCategory =
  | 'combustivel'
  | 'manutencao'
  | 'seguro'
  | 'ipva'
  | 'licenciamento'
  | 'estacionamento_pedagio'
  | 'lavagem'
  | 'outros';

export interface FuelExpenseDetails {
  liters: number;
  pricePerLiter: number;
  fuelType: FuelType;
  fullTank: boolean;
  computedKmPerLiter?: number;
}

export interface Expense {
  id: string;
  vehicleId: string;
  date: string;
  category: ExpenseCategory;
  amount: number;
  odometerKm?: number;
  description?: string;
  fuelDetails?: FuelExpenseDetails;
  attachments: DriveFileRef[];
  createdAt: string;
  updatedAt: string;
}

export type CopilotRole = 'user' | 'assistant';

export interface CopilotMessage {
  id: string;
  vehicleId: string;
  role: CopilotRole;
  content: string;
  imagePreviewDataUrl?: string;
  attachment?: DriveFileRef;
  modelUsed?: string;
  createdAt: string;
}

export interface PushSubscriptionRecord {
  id: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  deviceLabel: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationLog {
  id: string;
  itemId: string;
  statusAtSend: 'upcoming' | 'overdue';
  sentAt: string;
  channels: Array<'web_push' | 'email' | 'in_app'>;
}

export type UserCollectionName =
  | 'settings'
  | 'vehicles'
  | 'odometerReadings'
  | 'maintenanceItems'
  | 'maintenanceLogs'
  | 'expenses'
  | 'copilotMessages'
  | 'pushSubscriptions'
  | 'notificationLogs';
