import type { OdometerReading, Vehicle } from './types';
import {
  addCalendarDays,
  diffCalendarDays,
  formatIsoDate,
} from './dateUtils';

export const DAYS_PER_MONTH = 30.4375;
export const DEFAULT_MONTHLY_KM = 1000;
export const HISTORY_WINDOW_DAYS = 180;
export const MIN_SPAN_DAYS = 7;
export const ESTIMATE_BADGE_THRESHOLD_DAYS = 3;
export const MAX_REASONABLE_DAILY_KM = 600;

export interface OdometerPoint {
  odometerKm: number;
  date: string;
}

export interface MonthlyKmRateResult {
  monthlyKm: number;
  kmPerDay: number;
  source: 'calculated' | 'fallback';
  sampleSegments: number;
}

export interface OdometerProjection {
  realKm: number;
  lastReadingDate: string;
  daysSinceLastReading: number;
  estimatedMonthlyKm: number;
  kmPerDay: number;
  projectedKm: number;
  isProjected: boolean;
  rateSource: 'calculated' | 'fallback';
}

function sanitizeFallbackMonthlyKm(fallback?: number): number {
  if (typeof fallback !== 'number' || !Number.isFinite(fallback) || fallback < 0) {
    return DEFAULT_MONTHLY_KM;
  }
  return Math.round(fallback);
}

/**
 * Normaliza leituras: remove valores inválidos, agrupa múltiplas leituras no
 * mesmo dia mantendo o maior odômetro e ordena cronologicamente.
 */
export function normalizeOdometerPoints(
  readings: ReadonlyArray<Pick<OdometerReading, 'odometerKm' | 'date'>>,
): OdometerPoint[] {
  const byDate = new Map<string, number>();

  for (const r of readings) {
    if (
      typeof r.odometerKm !== 'number' ||
      !Number.isFinite(r.odometerKm) ||
      r.odometerKm < 0
    ) {
      continue;
    }

    let iso: string;
    try {
      iso = formatIsoDate(r.date);
    } catch {
      continue;
    }

    const existing = byDate.get(iso);
    if (existing === undefined || r.odometerKm > existing) {
      byDate.set(iso, Math.round(r.odometerKm));
    }
  }

  return Array.from(byDate.entries())
    .map(([date, odometerKm]) => ({ date, odometerKm }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Calcula a média ponderada de km/mês dando maior peso a leituras recentes e
 * intervalos mais representativos. Faz fallback seguro quando há poucos dados.
 */
export function calculateWeightedMonthlyKm(
  readings: ReadonlyArray<Pick<OdometerReading, 'odometerKm' | 'date'>>,
  fallbackMonthlyKm: number = DEFAULT_MONTHLY_KM,
  referenceDate: Date | string = new Date(),
): MonthlyKmRateResult {
  const safeFallback = sanitizeFallbackMonthlyKm(fallbackMonthlyKm);
  const todayIso = formatIsoDate(referenceDate);
  const normalized = normalizeOdometerPoints(readings).filter(
    (pt) => diffCalendarDays(pt.date, todayIso) >= 0,
  );

  const windowStartIso = addCalendarDays(todayIso, -HISTORY_WINDOW_DAYS);
  const windowed = normalized.filter((pt) => pt.date >= windowStartIso);
  const workingSet = windowed.length >= 2 ? windowed : normalized;

  if (workingSet.length < 2) {
    return {
      monthlyKm: safeFallback,
      kmPerDay: safeFallback / DAYS_PER_MONTH,
      source: 'fallback',
      sampleSegments: 0,
    };
  }

  let weightedRateSum = 0;
  let totalWeight = 0;
  let totalValidDays = 0;
  let validSegments = 0;

  let prev = workingSet[0];
  for (let i = 1; i < workingSet.length; i++) {
    const curr = workingSet[i];
    const deltaDays = diffCalendarDays(prev.date, curr.date);
    const deltaKm = curr.odometerKm - prev.odometerKm;

    // Ignora retrocesso de odômetro ou erro grosseiro de digitação
    if (deltaDays <= 0 || deltaKm < 0) {
      continue;
    }

    const segmentDailyKm = deltaKm / deltaDays;
    if (segmentDailyKm > MAX_REASONABLE_DAILY_KM) {
      // Atualiza âncora apenas se o intervalo for grande; evita contaminar média
      continue;
    }

    const ageDays = Math.max(0, diffCalendarDays(curr.date, todayIso));
    const recencyFactor = 1 / (1 + ageDays / 60);
    const weight = deltaDays * recencyFactor;

    weightedRateSum += segmentDailyKm * weight;
    totalWeight += weight;
    totalValidDays += deltaDays;
    validSegments += 1;
    prev = curr;
  }

  if (validSegments === 0 || totalValidDays < MIN_SPAN_DAYS || totalWeight <= 0) {
    return {
      monthlyKm: safeFallback,
      kmPerDay: safeFallback / DAYS_PER_MONTH,
      source: 'fallback',
      sampleSegments: 0,
    };
  }

  const kmPerDay = Math.max(
    0,
    Math.min(MAX_REASONABLE_DAILY_KM, weightedRateSum / totalWeight),
  );
  const monthlyKm = Math.round(kmPerDay * DAYS_PER_MONTH);

  return {
    monthlyKm,
    kmPerDay,
    source: 'calculated',
    sampleSegments: validSegments,
  };
}

/**
 * Projeta a quilometragem atual estimada do veículo com base na última leitura
 * real e na taxa ponderada de uso diário.
 */
export function projectCurrentOdometer(
  vehicle: Pick<
    Vehicle,
    'currentOdometerKm' | 'lastOdometerDate' | 'estimatedMonthlyKm'
  >,
  readings: ReadonlyArray<Pick<OdometerReading, 'odometerKm' | 'date'>> = [],
  referenceDate: Date | string = new Date(),
): OdometerProjection {
  const todayIso = formatIsoDate(referenceDate);

  const combinedPoints = normalizeOdometerPoints([
    ...readings,
    {
      odometerKm: vehicle.currentOdometerKm,
      date: vehicle.lastOdometerDate,
    },
  ]);

  const anchor: OdometerPoint =
    combinedPoints.length > 0
      ? combinedPoints[combinedPoints.length - 1]
      : {
          odometerKm: Math.max(0, Math.round(vehicle.currentOdometerKm || 0)),
          date: todayIso,
        };

  const rate = calculateWeightedMonthlyKm(
    combinedPoints,
    vehicle.estimatedMonthlyKm,
    todayIso,
  );

  const daysSinceLastReading = Math.max(
    0,
    diffCalendarDays(anchor.date, todayIso),
  );
  const deltaProjected = Math.round(rate.kmPerDay * daysSinceLastReading);
  const projectedKm = Math.max(anchor.odometerKm, anchor.odometerKm + deltaProjected);
  const isProjected =
    daysSinceLastReading >= ESTIMATE_BADGE_THRESHOLD_DAYS &&
    projectedKm > anchor.odometerKm;

  return {
    realKm: anchor.odometerKm,
    lastReadingDate: anchor.date,
    daysSinceLastReading,
    estimatedMonthlyKm: rate.monthlyKm,
    kmPerDay: rate.kmPerDay,
    projectedKm,
    isProjected,
    rateSource: rate.source,
  };
}

/**
 * Estima em qual data o veículo atingirá `targetKm` mantendo o ritmo atual.
 * Retorna `null` se já atingiu/ultrapassou ou se o ritmo diário for zero.
 */
export function estimateDateForTargetKm(
  currentKm: number,
  targetKm: number,
  kmPerDay: number,
  referenceDate: Date | string = new Date(),
): string | null {
  const remainingKm = targetKm - currentKm;
  if (remainingKm <= 0 || !Number.isFinite(kmPerDay) || kmPerDay <= 0) {
    return null;
  }
  const estimatedDays = Math.ceil(remainingKm / kmPerDay);
  return addCalendarDays(referenceDate, estimatedDays);
}
