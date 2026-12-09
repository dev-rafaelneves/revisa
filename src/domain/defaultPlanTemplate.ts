import type {
  FuelType,
  MaintenanceCategory,
  MaintenanceKind,
  MaintenancePriority,
  TransmissionType,
} from './types';
import type { CreateMaintenanceItemInput } from '../services/firestoreRepo';
import { addMonthsSafe, formatIsoDate } from './dateUtils';

export interface MaintenanceTemplateEntry {
  key: string;
  title: string;
  category: MaintenanceCategory;
  kind: MaintenanceKind;
  intervalKm?: number;
  intervalMonths?: number;
  priority: MaintenancePriority;
  notes: string;
  /** Se definido, só inclui para os combustíveis listados */
  onlyFuels?: FuelType[];
  /** Se definido, exclui para os combustíveis listados */
  excludeFuels?: FuelType[];
  /** Se definido, só inclui para os câmbios listados */
  onlyTransmissions?: TransmissionType[];
}

export const CURATED_MAINTENANCE_TEMPLATES: ReadonlyArray<MaintenanceTemplateEntry> =
  [
    {
      key: 'engine_oil',
      title: 'Troca de óleo e filtro do motor',
      category: 'motor',
      kind: 'preventive',
      intervalKm: 10000,
      intervalMonths: 12,
      priority: 'critical',
      notes:
        'Use sempre a viscosidade e especificação indicadas no manual do proprietário.',
      excludeFuels: ['eletrico'],
    },
    {
      key: 'air_filter',
      title: 'Filtro de ar do motor',
      category: 'motor',
      kind: 'preventive',
      intervalKm: 10000,
      intervalMonths: 12,
      priority: 'recommended',
      notes:
        'Verifique antes se roda frequentemente em estradas de terra ou trânsito pesado.',
      excludeFuels: ['eletrico'],
    },
    {
      key: 'fuel_filter',
      title: 'Filtro de combustível',
      category: 'motor',
      kind: 'preventive',
      intervalKm: 10000,
      intervalMonths: 12,
      priority: 'recommended',
      notes:
        'Protege bicos injetores e bomba contra impurezas do combustível.',
      excludeFuels: ['eletrico'],
    },
    {
      key: 'cabin_filter',
      title: 'Filtro de cabine (ar-condicionado)',
      category: 'ar',
      kind: 'preventive',
      intervalKm: 10000,
      intervalMonths: 12,
      priority: 'optional',
      notes: 'Mantém a qualidade do ar interno e o fluxo do ar-condicionado.',
    },
    {
      key: 'alignment_tires',
      title: 'Alinhamento, balanceamento e rodízio de pneus',
      category: 'pneus',
      kind: 'preventive',
      intervalKm: 10000,
      intervalMonths: 6,
      priority: 'recommended',
      notes:
        'Evita desgaste irregular dos pneus e melhora estabilidade e consumo.',
    },
    {
      key: 'brake_pads',
      title: 'Inspeção de pastilhas e discos de freio',
      category: 'freios',
      kind: 'preventive',
      intervalKm: 10000,
      intervalMonths: 12,
      priority: 'critical',
      notes:
        'Verifique espessura das pastilhas, lonas traseiras e sinais de vibração.',
    },
    {
      key: 'brake_fluid',
      title: 'Troca do fluido de freio',
      category: 'fluidos',
      kind: 'preventive',
      intervalKm: 20000,
      intervalMonths: 24,
      priority: 'critical',
      notes:
        'O fluido absorve umidade com o tempo e perde eficiência em frenagens fortes.',
    },
    {
      key: 'spark_plugs',
      title: 'Velas de ignição',
      category: 'motor',
      kind: 'preventive',
      intervalKm: 30000,
      intervalMonths: 36,
      priority: 'recommended',
      notes:
        'Velas gastas aumentam consumo de combustível e dificultam a partida.',
      excludeFuels: ['diesel', 'eletrico'],
    },
    {
      key: 'coolant_fluid',
      title: 'Fluido de arrefecimento (radiador)',
      category: 'fluidos',
      kind: 'preventive',
      intervalKm: 40000,
      intervalMonths: 24,
      priority: 'recommended',
      notes:
        'Previne superaquecimento e corrosão interna do sistema de arrefecimento.',
    },
    {
      key: 'timing_belt',
      title: 'Correia dentada / correia de acessórios',
      category: 'motor',
      kind: 'preventive',
      intervalKm: 50000,
      intervalMonths: 48,
      priority: 'critical',
      notes:
        'Confirme no manual se o motor usa correia dentada ou corrente de comando.',
      excludeFuels: ['eletrico'],
    },
    {
      key: 'transmission_fluid',
      title: 'Fluido da transmissão automática / CVT',
      category: 'fluidos',
      kind: 'preventive',
      intervalKm: 60000,
      intervalMonths: 48,
      priority: 'recommended',
      notes:
        'Mesmo quando indicado como longa duração, a inspeção preventiva evita reparos caros.',
      onlyTransmissions: ['automatico', 'cvt', 'automatizado'],
    },
    {
      key: 'battery_electrical',
      title: 'Teste de bateria 12V e alternador',
      category: 'eletrica',
      kind: 'preventive',
      intervalKm: 30000,
      intervalMonths: 24,
      priority: 'recommended',
      notes: 'Checagem rápida da carga evita ficar parado inesperadamente.',
    },
    {
      key: 'suspension_shocks',
      title: 'Inspeção de amortecedores, buchas e suspensão',
      category: 'suspensao',
      kind: 'preventive',
      intervalKm: 40000,
      intervalMonths: 36,
      priority: 'recommended',
      notes: 'Avalie vazamentos nos amortecedores, folgas e ruídos em buracos.',
    },
  ];

export interface DocumentDueDatesInput {
  seguro?: string;
  ipva?: string;
  licenciamento?: string;
  cnh?: string;
}

export interface BuildDefaultPlanParams {
  vehicleId: string;
  currentOdometerKm: number;
  referenceDate?: Date | string;
  fuelType?: FuelType;
  transmission?: TransmissionType;
  documentDates?: DocumentDueDatesInput;
  includeDocuments?: boolean;
}

/**
 * Calcula o próximo marco de quilometragem alinhado ao intervalo de fábrica
 * (ex: carro com 45.000 km e intervalo de 10.000 km => próximo marco 50.000 km).
 */
export function computeNextMilestoneKm(
  currentOdometerKm: number,
  intervalKm: number,
): number {
  const safeKm = Math.max(0, Math.round(currentOdometerKm));
  const safeInterval = Math.max(1, Math.round(intervalKm));
  if (safeKm === 0) return safeInterval;
  return Math.ceil((safeKm + 1) / safeInterval) * safeInterval;
}

/**
 * Gera o plano de manutenção preventivo curado (fallback sem IA) adaptado ao
 * combustível e câmbio do veículo + vencimentos fixos (Seguro, IPVA, Licenciamento e CNH).
 */
export function buildDefaultMaintenancePlan(
  params: BuildDefaultPlanParams,
): CreateMaintenanceItemInput[] {
  const todayIso = formatIsoDate(params.referenceDate ?? new Date());
  const safeKm = Math.max(0, Math.round(params.currentOdometerKm));
  const fuelType = params.fuelType ?? 'flex';
  const transmission = params.transmission;
  const includeDocuments = params.includeDocuments ?? true;

  const preventiveItems: CreateMaintenanceItemInput[] =
    CURATED_MAINTENANCE_TEMPLATES.filter((tpl) => {
      if (tpl.excludeFuels?.includes(fuelType)) return false;
      if (tpl.onlyFuels && !tpl.onlyFuels.includes(fuelType)) return false;
      if (
        tpl.onlyTransmissions &&
        (!transmission || !tpl.onlyTransmissions.includes(transmission))
      ) {
        return false;
      }
      return true;
    }).map((tpl) => ({
      vehicleId: params.vehicleId,
      title: tpl.title,
      category: tpl.category,
      kind: tpl.kind,
      intervalKm: tpl.intervalKm,
      intervalMonths: tpl.intervalMonths,
      nextDueKm: tpl.intervalKm
        ? computeNextMilestoneKm(safeKm, tpl.intervalKm)
        : undefined,
      nextDueDate: tpl.intervalMonths
        ? addMonthsSafe(todayIso, tpl.intervalMonths)
        : undefined,
      priority: tpl.priority,
      notes: tpl.notes,
      source: 'template',
      isActive: true,
    }));

  if (!includeDocuments) {
    return preventiveItems;
  }

  const docs = params.documentDates ?? {};
  const documentItems: CreateMaintenanceItemInput[] = [
    {
      vehicleId: params.vehicleId,
      title: 'Renovação do Seguro',
      category: 'documento',
      kind: 'document',
      intervalMonths: 12,
      nextDueDate: docs.seguro
        ? formatIsoDate(docs.seguro)
        : addMonthsSafe(todayIso, 12),
      priority: 'critical',
      notes: 'Compare cotações com 30 dias de antecedência antes do vencimento.',
      source: 'template',
      isActive: true,
    },
    {
      vehicleId: params.vehicleId,
      title: 'IPVA',
      category: 'documento',
      kind: 'document',
      intervalMonths: 12,
      nextDueDate: docs.ipva
        ? formatIsoDate(docs.ipva)
        : addMonthsSafe(todayIso, 12),
      priority: 'critical',
      notes: 'Verifique desconto de cota única ou calendário de parcelamento do Detran/SEFAZ.',
      source: 'template',
      isActive: true,
    },
    {
      vehicleId: params.vehicleId,
      title: 'Licenciamento anual (CRLV)',
      category: 'documento',
      kind: 'document',
      intervalMonths: 12,
      nextDueDate: docs.licenciamento
        ? formatIsoDate(docs.licenciamento)
        : addMonthsSafe(todayIso, 12),
      priority: 'critical',
      notes: 'Mantenha o CRLV-e atualizado na Carteira Digital de Trânsito.',
      source: 'template',
      isActive: true,
    },
    {
      vehicleId: params.vehicleId,
      title: 'Renovação da CNH',
      category: 'documento',
      kind: 'document',
      intervalMonths: 120,
      nextDueDate: docs.cnh
        ? formatIsoDate(docs.cnh)
        : addMonthsSafe(todayIso, 60),
      priority: 'recommended',
      notes: 'Agende o exame médico antes do vencimento para evitar multa.',
      source: 'template',
      isActive: true,
    },
  ];

  return [...preventiveItems, ...documentItems];
}
