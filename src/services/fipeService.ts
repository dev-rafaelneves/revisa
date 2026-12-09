import type { FuelType, TransmissionType } from '../domain/types';

export const FIPE_API_BASE_URL = 'https://parallelum.com.br/fipe/api/v1/carros';

export interface FipeBrand {
  codigo: string;
  nome: string;
}

export interface FipeModel {
  codigo: number;
  nome: string;
}

export interface FipeYear {
  codigo: string;
  nome: string;
}

export interface FipeVehicleDetail {
  brand: string;
  model: string;
  year: number;
  fuelLabel: string;
  fuelType: FuelType;
  transmission?: TransmissionType;
  fipeCode: string;
  priceFormatted: string;
  referenceMonth: string;
}

interface RawFipeModelsResponse {
  modelos?: Array<{ codigo: number | string; nome: string }>;
}

interface RawFipeDetailResponse {
  Marca?: string;
  Modelo?: string;
  AnoModelo?: number;
  Combustivel?: string;
  CodigoFipe?: string;
  Valor?: string;
  MesReferencia?: string;
}

const brandsCache = new Map<string, FipeBrand[]>();
const modelsCache = new Map<string, FipeModel[]>();
const yearsCache = new Map<string, FipeYear[]>();
const detailCache = new Map<string, FipeVehicleDetail>();

export function clearFipeCache(): void {
  brandsCache.clear();
  modelsCache.clear();
  yearsCache.clear();
  detailCache.clear();
}

export function parseFipeYear(
  yearLabel: string,
  yearCode?: string,
  currentYear: number = new Date().getFullYear(),
): number {
  if (yearCode?.startsWith('32000') || /zero\s*km/i.test(yearLabel)) {
    return currentYear;
  }
  const match = /\b(19\d{2}|20\d{2})\b/.exec(yearLabel);
  if (match) {
    return Number(match[1]);
  }
  if (yearCode) {
    const codeMatch = /^(\d{4})/.exec(yearCode);
    if (codeMatch) {
      const parsed = Number(codeMatch[1]);
      if (parsed >= 1950 && parsed <= currentYear + 2) {
        return parsed;
      }
    }
  }
  return currentYear;
}

export function inferFuelTypeFromFipe(
  fuelLabel?: string,
  modelName?: string,
): FuelType {
  const combined = `${fuelLabel ?? ''} ${modelName ?? ''}`.toLowerCase();

  if (
    combined.includes('elétrico') ||
    combined.includes('eletrico') ||
    /\b(ev|bev)\b/.test(combined)
  ) {
    return 'eletrico';
  }
  if (
    combined.includes('híbrido') ||
    combined.includes('hibrido') ||
    combined.includes('hybrid') ||
    combined.includes('phev')
  ) {
    return 'hibrido';
  }
  if (combined.includes('diesel')) {
    return 'diesel';
  }
  if (combined.includes('gnv')) {
    return 'gnv';
  }
  if (combined.includes('flex') || combined.includes('bicomb')) {
    return 'flex';
  }
  if (combined.includes('álcool') || combined.includes('alcool') || combined.includes('etanol')) {
    return 'etanol';
  }
  if (combined.includes('gasolina')) {
    return 'gasolina';
  }
  return 'flex';
}

export function inferTransmissionFromModelName(
  modelName?: string,
): TransmissionType | undefined {
  if (!modelName) return undefined;
  const lower = modelName.toLowerCase();
  if (/\bcvt\b/.test(lower)) return 'cvt';
  if (
    /\b(automatiz|i-motion|dualogic|easytronic|powershift)\b/.test(lower)
  ) {
    return 'automatizado';
  }
  if (
    /\b(aut\.?|autom[aá]tico|at|tiptronic|steptronic|s-tronic|dsg|dct|multitronic|8at|6at|9at)\b/.test(
      lower,
    )
  ) {
    return 'automatico';
  }
  if (/\b(mec\.?|manual|mt)\b/.test(lower)) {
    return 'manual';
  }
  return undefined;
}

function resolveFetch(fetchImpl?: typeof fetch): typeof fetch {
  if (fetchImpl && fetchImpl !== globalThis.fetch) {
    return fetchImpl;
  }
  return (input, init) => globalThis.fetch(input, init);
}

async function fetchFipeJson<T>(
  path: string,
  fetchImpl?: typeof fetch,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  const performFetch = resolveFetch(fetchImpl);

  try {
    const response = await performFetch(`${FIPE_API_BASE_URL}${path}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(
        `Tabela FIPE indisponível no momento (HTTP ${response.status}).`,
      );
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(
        'A consulta à Tabela FIPE demorou demais. Tente novamente ou preencha manualmente.',
      );
    }
    throw err instanceof Error
      ? err
      : new Error('Não foi possível consultar a Tabela FIPE.');
  } finally {
    clearTimeout(timer);
  }
}

export async function listFipeBrands(
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<FipeBrand[]> {
  const cached = brandsCache.get('all');
  if (cached) return cached;

  const data = await fetchFipeJson<FipeBrand[]>('/marcas', fetchImpl);
  const sorted = [...data].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  brandsCache.set('all', sorted);
  return sorted;
}

export async function listFipeModels(
  brandId: string,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<FipeModel[]> {
  const key = brandId.trim();
  const cached = modelsCache.get(key);
  if (cached) return cached;

  const data = await fetchFipeJson<RawFipeModelsResponse>(
    `/marcas/${encodeURIComponent(key)}/modelos`,
    fetchImpl,
  );
  const models: FipeModel[] = (data.modelos ?? [])
    .map((m) => ({ codigo: Number(m.codigo), nome: m.nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  modelsCache.set(key, models);
  return models;
}

export async function listFipeYears(
  brandId: string,
  modelId: string | number,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<FipeYear[]> {
  const key = `${brandId.trim()}:${String(modelId).trim()}`;
  const cached = yearsCache.get(key);
  if (cached) return cached;

  const data = await fetchFipeJson<FipeYear[]>(
    `/marcas/${encodeURIComponent(brandId.trim())}/modelos/${encodeURIComponent(String(modelId).trim())}/anos`,
    fetchImpl,
  );
  yearsCache.set(key, data);
  return data;
}

export async function getFipeVehicleDetail(
  brandId: string,
  modelId: string | number,
  yearId: string,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<FipeVehicleDetail> {
  const key = `${brandId.trim()}:${String(modelId).trim()}:${yearId.trim()}`;
  const cached = detailCache.get(key);
  if (cached) return cached;

  const raw = await fetchFipeJson<RawFipeDetailResponse>(
    `/marcas/${encodeURIComponent(brandId.trim())}/modelos/${encodeURIComponent(String(modelId).trim())}/anos/${encodeURIComponent(yearId.trim())}`,
    fetchImpl,
  );

  const model = raw.Modelo ?? '';
  const fuelLabel = raw.Combustivel ?? '';
  const currentYear = new Date().getFullYear();
  const rawYear = raw.AnoModelo;
  const year =
    typeof rawYear === 'number' && rawYear >= 1950 && rawYear <= currentYear + 2
      ? rawYear
      : parseFipeYear(String(rawYear ?? ''), yearId, currentYear);

  const detail: FipeVehicleDetail = {
    brand: raw.Marca ?? '',
    model,
    year,
    fuelLabel,
    fuelType: inferFuelTypeFromFipe(fuelLabel, model),
    transmission: inferTransmissionFromModelName(model),
    fipeCode: raw.CodigoFipe ?? '',
    priceFormatted: raw.Valor ?? '',
    referenceMonth: raw.MesReferencia ?? '',
  };

  detailCache.set(key, detail);
  return detail;
}
