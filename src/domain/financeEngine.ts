import type { Expense, ExpenseCategory, OdometerReading } from './types';
import {
  addMonthsSafe,
  formatIsoDate,
  formatYearMonthLabel,
  toUtcMidnight,
  toYearMonthKey,
} from './dateUtils';
import { normalizeOdometerPoints } from './odometerEngine';

export type FinancePeriod = 'mensal' | 'trimestral' | 'semestral' | 'anual';

export const PERIOD_MONTHS: Record<FinancePeriod, number> = {
  mensal: 1,
  trimestral: 3,
  semestral: 6,
  anual: 12,
};

export interface FuelConsumptionEntry {
  expenseId: string;
  date: string;
  odometerKm: number;
  liters: number;
  fullTank: boolean;
  isBaseline: boolean;
  isPartial: boolean;
  distanceKm: number | null;
  totalLitersForSegment: number | null;
  kmPerLiter: number | null;
}

export interface FuelConsumptionSummary {
  entries: FuelConsumptionEntry[];
  averageKmPerLiter: number | null;
  latestKmPerLiter: number | null;
  bestKmPerLiter: number | null;
  totalLiters: number;
  totalDistanceKm: number;
}

export interface CategoryBreakdownItem {
  category: ExpenseCategory;
  total: number;
  percentage: number;
  count: number;
}

export interface MonthlyExpenseBucket {
  yearMonth: string;
  label: string;
  total: number;
  fuel: number;
  maintenance: number;
  other: number;
}

export interface PeriodFinanceSummary {
  period: FinancePeriod;
  months: number;
  startDate: string;
  endDate: string;
  totalAmount: number;
  monthlyAverage: number;
  expenseCount: number;
  distanceKmInPeriod: number | null;
  costPerKm: number | null;
  byCategory: CategoryBreakdownItem[];
  monthlySeries: MonthlyExpenseBucket[];
  fuel: FuelConsumptionSummary;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function getFirstDayOfMonth(input: Date | string): string {
  const d = toUtcMidnight(input);
  const year = String(d.getUTCFullYear()).padStart(4, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}-01`;
}

/**
 * Calcula a série real de consumo (km/L) a partir dos abastecimentos.
 * Suporta abastecimentos parciais intermediários acumulando os litros até o
 * próximo tanque cheio, garantindo média ponderada fisicamente exata.
 */
export function calculateFuelConsumptionSeries(
  expenses: ReadonlyArray<Expense>,
): FuelConsumptionSummary {
  const fuelExpenses = expenses
    .filter(
      (e) =>
        e.category === 'combustivel' &&
        e.fuelDetails !== undefined &&
        Number.isFinite(e.fuelDetails.liters) &&
        e.fuelDetails.liters > 0 &&
        typeof e.odometerKm === 'number' &&
        Number.isFinite(e.odometerKm) &&
        e.odometerKm >= 0,
    )
    .map((e) => ({
      expense: e,
      isoDate: formatIsoDate(e.date),
      odometerKm: Math.round(e.odometerKm!),
      liters: e.fuelDetails!.liters,
      fullTank: Boolean(e.fuelDetails!.fullTank),
    }))
    .sort((a, b) => {
      const dateCmp = a.isoDate.localeCompare(b.isoDate);
      if (dateCmp !== 0) return dateCmp;
      if (a.odometerKm !== b.odometerKm) return a.odometerKm - b.odometerKm;
      return a.expense.createdAt.localeCompare(b.expense.createdAt);
    });

  const entries: FuelConsumptionEntry[] = [];
  let lastFullTankKm: number | null = null;
  let accumulatedLiters = 0;
  let totalDistanceKm = 0;
  let totalMeasuredLiters = 0;
  let totalAllLiters = 0;
  let bestKmPerLiter: number | null = null;
  let latestKmPerLiter: number | null = null;

  for (const item of fuelExpenses) {
    totalAllLiters += item.liters;

    // Antes do primeiro tanque cheio não existe referência inicial
    if (lastFullTankKm === null) {
      if (item.fullTank) {
        lastFullTankKm = item.odometerKm;
        accumulatedLiters = 0;
        entries.push({
          expenseId: item.expense.id,
          date: item.isoDate,
          odometerKm: item.odometerKm,
          liters: round2(item.liters),
          fullTank: true,
          isBaseline: true,
          isPartial: false,
          distanceKm: null,
          totalLitersForSegment: null,
          kmPerLiter: null,
        });
      } else {
        entries.push({
          expenseId: item.expense.id,
          date: item.isoDate,
          odometerKm: item.odometerKm,
          liters: round2(item.liters),
          fullTank: false,
          isBaseline: false,
          isPartial: true,
          distanceKm: null,
          totalLitersForSegment: null,
          kmPerLiter: null,
        });
      }
      continue;
    }

    // Abastecimento parcial após baseline: acumula litros até o próximo tanque cheio
    if (!item.fullTank) {
      accumulatedLiters += item.liters;
      entries.push({
        expenseId: item.expense.id,
        date: item.isoDate,
        odometerKm: item.odometerKm,
        liters: round2(item.liters),
        fullTank: false,
        isBaseline: false,
        isPartial: true,
        distanceKm: null,
        totalLitersForSegment: null,
        kmPerLiter: null,
      });
      continue;
    }

    // Novo tanque cheio: fecha o ciclo desde o tanque cheio anterior
    const distanceKm = item.odometerKm - lastFullTankKm;
    const totalSegmentLiters = accumulatedLiters + item.liters;

    if (distanceKm <= 0 || totalSegmentLiters <= 0) {
      // Odômetro inválido/não crescente: reinicia referência sem contaminar média
      lastFullTankKm = item.odometerKm;
      accumulatedLiters = 0;
      entries.push({
        expenseId: item.expense.id,
        date: item.isoDate,
        odometerKm: item.odometerKm,
        liters: round2(item.liters),
        fullTank: true,
        isBaseline: true,
        isPartial: false,
        distanceKm: null,
        totalLitersForSegment: null,
        kmPerLiter: null,
      });
      continue;
    }

    const kmPerLiter = round2(distanceKm / totalSegmentLiters);
    totalDistanceKm += distanceKm;
    totalMeasuredLiters += totalSegmentLiters;
    latestKmPerLiter = kmPerLiter;
    bestKmPerLiter =
      bestKmPerLiter === null ? kmPerLiter : Math.max(bestKmPerLiter, kmPerLiter);

    entries.push({
      expenseId: item.expense.id,
      date: item.isoDate,
      odometerKm: item.odometerKm,
      liters: round2(item.liters),
      fullTank: true,
      isBaseline: false,
      isPartial: false,
      distanceKm,
      totalLitersForSegment: round2(totalSegmentLiters),
      kmPerLiter,
    });

    lastFullTankKm = item.odometerKm;
    accumulatedLiters = 0;
  }

  const averageKmPerLiter =
    totalDistanceKm > 0 && totalMeasuredLiters > 0
      ? round2(totalDistanceKm / totalMeasuredLiters)
      : null;

  return {
    entries,
    averageKmPerLiter,
    latestKmPerLiter,
    bestKmPerLiter,
    totalLiters: round2(totalAllLiters),
    totalDistanceKm,
  };
}

/**
 * Calcula o km/L esperado para um novo abastecimento antes de gravá-lo no Firestore.
 */
export function computeNewFuelEntryKmPerLiter(
  existingExpenses: ReadonlyArray<Expense>,
  candidate: {
    date: string;
    odometerKm: number;
    liters: number;
    fullTank: boolean;
  },
): number | null {
  if (!candidate.fullTank || candidate.liters <= 0 || candidate.odometerKm < 0) {
    return null;
  }

  const tempId = '__candidate_fuel__';
  const synthetic: Expense = {
    id: tempId,
    vehicleId: existingExpenses[0]?.vehicleId ?? '',
    date: formatIsoDate(candidate.date),
    category: 'combustivel',
    amount: 0,
    odometerKm: candidate.odometerKm,
    fuelDetails: {
      liters: candidate.liters,
      pricePerLiter: 0,
      fuelType: 'flex',
      fullTank: candidate.fullTank,
    },
    attachments: [],
    createdAt: '9999-12-31T23:59:59.999Z',
    updatedAt: '9999-12-31T23:59:59.999Z',
  };

  const summary = calculateFuelConsumptionSeries([...existingExpenses, synthetic]);
  const found = summary.entries.find((e) => e.expenseId === tempId);
  return found?.kmPerLiter ?? null;
}

/**
 * Consolida gastos, médias, distribuição por categoria, série mensal, R$/km e
 * consumo médio (km/L) para a janela escolhida (mensal, trimestral, semestral ou anual).
 */
export function summarizeExpensesByPeriod(
  expenses: ReadonlyArray<Expense>,
  readings: ReadonlyArray<Pick<OdometerReading, 'odometerKm' | 'date'>> = [],
  period: FinancePeriod = 'mensal',
  referenceDate: Date | string = new Date(),
): PeriodFinanceSummary {
  const months = PERIOD_MONTHS[period];
  const endDate = formatIsoDate(referenceDate);
  const currentMonthStart = getFirstDayOfMonth(endDate);
  const startDate = addMonthsSafe(currentMonthStart, -(months - 1));

  // Constrói exatamente `months` buckets mensais cronológicos
  const bucketMap = new Map<string, MonthlyExpenseBucket>();
  for (let i = 0; i < months; i++) {
    const monthDate = addMonthsSafe(startDate, i);
    const ym = toYearMonthKey(monthDate);
    bucketMap.set(ym, {
      yearMonth: ym,
      label: formatYearMonthLabel(ym),
      total: 0,
      fuel: 0,
      maintenance: 0,
      other: 0,
    });
  }

  const inPeriod: Expense[] = [];
  const categoryAcc = new Map<
    ExpenseCategory,
    { total: number; count: number }
  >();
  let totalAmount = 0;

  for (const exp of expenses) {
    if (!Number.isFinite(exp.amount) || exp.amount < 0) continue;
    let expDate: string;
    try {
      expDate = formatIsoDate(exp.date);
    } catch {
      continue;
    }

    if (expDate < startDate || expDate > endDate) continue;

    inPeriod.push(exp);
    totalAmount += exp.amount;

    const currentCat = categoryAcc.get(exp.category) ?? { total: 0, count: 0 };
    currentCat.total += exp.amount;
    currentCat.count += 1;
    categoryAcc.set(exp.category, currentCat);

    const ym = toYearMonthKey(expDate);
    const bucket = bucketMap.get(ym);
    if (bucket) {
      bucket.total = round2(bucket.total + exp.amount);
      if (exp.category === 'combustivel') {
        bucket.fuel = round2(bucket.fuel + exp.amount);
      } else if (exp.category === 'manutencao') {
        bucket.maintenance = round2(bucket.maintenance + exp.amount);
      } else {
        bucket.other = round2(bucket.other + exp.amount);
      }
    }
  }

  const roundedTotal = round2(totalAmount);
  const monthlyAverage = round2(roundedTotal / months);

  const byCategory: CategoryBreakdownItem[] = Array.from(categoryAcc.entries())
    .map(([category, acc]) => ({
      category,
      total: round2(acc.total),
      percentage: roundedTotal > 0 ? round2((acc.total / roundedTotal) * 100) : 0,
      count: acc.count,
    }))
    .sort((a, b) => b.total - a.total);

  // Distância percorrida dentro da janela usando leituras + odômetros de despesas
  const combinedOdometerPoints = normalizeOdometerPoints([
    ...readings,
    ...inPeriod
      .filter(
        (e): e is Expense & { odometerKm: number } =>
          typeof e.odometerKm === 'number' && Number.isFinite(e.odometerKm),
      )
      .map((e) => ({ date: e.date, odometerKm: e.odometerKm })),
  ]).filter((pt) => pt.date >= startDate && pt.date <= endDate);

  let distanceKmInPeriod: number | null = null;
  if (combinedOdometerPoints.length >= 2) {
    const firstKm = combinedOdometerPoints[0].odometerKm;
    const lastKm =
      combinedOdometerPoints[combinedOdometerPoints.length - 1].odometerKm;
    if (lastKm > firstKm) {
      distanceKmInPeriod = lastKm - firstKm;
    }
  }

  const costPerKm =
    distanceKmInPeriod !== null && distanceKmInPeriod > 0
      ? round2(roundedTotal / distanceKmInPeriod)
      : null;

  // Consumo km/L: usa histórico completo para manter baseline anterior ao período,
  // mas filtra o resumo para segmentos fechados dentro da janela selecionada
  const fullFuel = calculateFuelConsumptionSeries(expenses);
  const periodFuelEntries = fullFuel.entries.filter(
    (entry) => entry.date >= startDate && entry.date <= endDate,
  );

  let periodDist = 0;
  let periodMeasuredLiters = 0;
  let periodAllLiters = 0;
  let periodBest: number | null = null;
  let periodLatest: number | null = null;

  for (const entry of periodFuelEntries) {
    periodAllLiters += entry.liters;
    if (
      entry.kmPerLiter !== null &&
      entry.distanceKm !== null &&
      entry.totalLitersForSegment !== null
    ) {
      periodDist += entry.distanceKm;
      periodMeasuredLiters += entry.totalLitersForSegment;
      periodLatest = entry.kmPerLiter;
      periodBest =
        periodBest === null
          ? entry.kmPerLiter
          : Math.max(periodBest, entry.kmPerLiter);
    }
  }

  const fuel: FuelConsumptionSummary = {
    entries: periodFuelEntries,
    averageKmPerLiter:
      periodDist > 0 && periodMeasuredLiters > 0
        ? round2(periodDist / periodMeasuredLiters)
        : null,
    latestKmPerLiter: periodLatest,
    bestKmPerLiter: periodBest,
    totalLiters: round2(periodAllLiters),
    totalDistanceKm: periodDist,
  };

  return {
    period,
    months,
    startDate,
    endDate,
    totalAmount: roundedTotal,
    monthlyAverage,
    expenseCount: inPeriod.length,
    distanceKmInPeriod,
    costPerKm,
    byCategory,
    monthlySeries: Array.from(bucketMap.values()),
    fuel,
  };
}

export function summarizeAllPeriods(
  expenses: ReadonlyArray<Expense>,
  readings: ReadonlyArray<Pick<OdometerReading, 'odometerKm' | 'date'>> = [],
  referenceDate: Date | string = new Date(),
): Record<FinancePeriod, PeriodFinanceSummary> {
  return {
    mensal: summarizeExpensesByPeriod(expenses, readings, 'mensal', referenceDate),
    trimestral: summarizeExpensesByPeriod(
      expenses,
      readings,
      'trimestral',
      referenceDate,
    ),
    semestral: summarizeExpensesByPeriod(
      expenses,
      readings,
      'semestral',
      referenceDate,
    ),
    anual: summarizeExpensesByPeriod(expenses, readings, 'anual', referenceDate),
  };
}
