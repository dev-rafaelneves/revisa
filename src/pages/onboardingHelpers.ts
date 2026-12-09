import {
  buildDefaultMaintenancePlan,
  type DocumentDueDatesInput,
} from '../domain/defaultPlanTemplate';
import { addMonthsSafe, formatIsoDate } from '../domain/dateUtils';
import type { FuelType, TransmissionType } from '../domain/types';
import type { CreateMaintenanceItemInput } from '../services/firestoreRepo';

export const FUEL_TYPE_OPTIONS: Array<{ value: FuelType; label: string }> = [
  { value: 'flex', label: 'Flex (Gasolina/Etanol)' },
  { value: 'gasolina', label: 'Gasolina' },
  { value: 'etanol', label: 'Etanol' },
  { value: 'diesel', label: 'Diesel' },
  { value: 'hibrido', label: 'Híbrido' },
  { value: 'eletrico', label: 'Elétrico' },
  { value: 'gnv', label: 'GNV' },
];

export const TRANSMISSION_OPTIONS: Array<{
  value: TransmissionType;
  label: string;
}> = [
  { value: 'manual', label: 'Manual' },
  { value: 'automatico', label: 'Automático' },
  { value: 'cvt', label: 'CVT' },
  { value: 'automatizado', label: 'Automatizado' },
];

export const MONTHLY_KM_PRESETS = [
  { km: 500, label: '500 km', hint: 'Urbano leve' },
  { km: 1000, label: '1.000 km', hint: 'Uso misto' },
  { km: 1500, label: '1.500 km', hint: 'Rodoviário' },
  { km: 2500, label: '2.500 km', hint: 'Uso intenso' },
];

export interface DraftPlanItem {
  draftId: string;
  selected: boolean;
  item: CreateMaintenanceItemInput;
}

/**
 * Monta os 4 itens de documentos obrigatórios (Seguro, IPVA, Licenciamento e CNH)
 * usando as datas preenchidas no Passo 2 (ou prazos padrão editáveis).
 */
export function buildFixedDocumentItems(
  vehicleId: string,
  documentDates: DocumentDueDatesInput,
  referenceDate: Date | string = new Date(),
): CreateMaintenanceItemInput[] {
  const todayIso = formatIsoDate(referenceDate);
  return [
    {
      vehicleId,
      title: 'Renovação do Seguro',
      category: 'documento',
      kind: 'document',
      intervalMonths: 12,
      nextDueDate: documentDates.seguro
        ? formatIsoDate(documentDates.seguro)
        : addMonthsSafe(todayIso, 12),
      priority: 'critical',
      notes:
        'Compare cotações com 30 dias de antecedência antes do vencimento.',
      source: 'manual',
      isActive: true,
    },
    {
      vehicleId,
      title: 'IPVA',
      category: 'documento',
      kind: 'document',
      intervalMonths: 12,
      nextDueDate: documentDates.ipva
        ? formatIsoDate(documentDates.ipva)
        : addMonthsSafe(todayIso, 12),
      priority: 'critical',
      notes:
        'Verifique desconto de cota única ou calendário de parcelamento do Detran/SEFAZ.',
      source: 'manual',
      isActive: true,
    },
    {
      vehicleId,
      title: 'Licenciamento anual (CRLV)',
      category: 'documento',
      kind: 'document',
      intervalMonths: 12,
      nextDueDate: documentDates.licenciamento
        ? formatIsoDate(documentDates.licenciamento)
        : addMonthsSafe(todayIso, 12),
      priority: 'critical',
      notes: 'Mantenha o CRLV-e atualizado na Carteira Digital de Trânsito.',
      source: 'manual',
      isActive: true,
    },
    {
      vehicleId,
      title: 'Renovação da CNH',
      category: 'documento',
      kind: 'document',
      intervalMonths: 120,
      nextDueDate: documentDates.cnh
        ? formatIsoDate(documentDates.cnh)
        : addMonthsSafe(todayIso, 60),
      priority: 'recommended',
      notes: 'Agende o exame médico antes do vencimento para evitar multa.',
      source: 'manual',
      isActive: true,
    },
  ];
}

export function buildDraftPlanFromTemplate(params: {
  currentOdometerKm: number;
  fuelType: FuelType;
  transmission?: TransmissionType;
  documentDates: DocumentDueDatesInput;
  referenceDate?: Date | string;
}): DraftPlanItem[] {
  const items = buildDefaultMaintenancePlan({
    vehicleId: '__draft__',
    currentOdometerKm: params.currentOdometerKm,
    fuelType: params.fuelType,
    transmission: params.transmission,
    documentDates: params.documentDates,
    referenceDate: params.referenceDate,
    includeDocuments: true,
  });

  return items.map((item, idx) => ({
    draftId: `tpl-${idx}-${item.title}`,
    selected: true,
    item,
  }));
}

export function buildDraftPlanFromAiItems(
  aiPreventiveItems: CreateMaintenanceItemInput[],
  documentDates: DocumentDueDatesInput,
  referenceDate: Date | string = new Date(),
): DraftPlanItem[] {
  const docs = buildFixedDocumentItems('__draft__', documentDates, referenceDate);
  return [...aiPreventiveItems, ...docs].map((item, idx) => ({
    draftId: `ai-${idx}-${item.title}`,
    selected: true,
    item,
  }));
}
