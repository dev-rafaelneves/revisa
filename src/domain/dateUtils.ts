const MS_PER_DAY = 86_400_000;

/**
 * Converte string YYYY-MM-DD, ISO completa ou Date em uma Date UTC normalizada
 * às 00:00:00Z, evitando deslocamentos de fuso horário em cálculos de calendário.
 */
export function toUtcMidnight(input: Date | string): Date {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) {
      throw new Error('Data inválida informada.');
    }
    return new Date(
      Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate()),
    );
  }

  const trimmed = input.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      throw new Error(`Data de calendário inválida: "${input}"`);
    }
    return parsed;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Data inválida: "${input}"`);
  }
  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()),
  );
}

/** Formata uma data como YYYY-MM-DD */
export function formatIsoDate(input: Date | string): string {
  const d = toUtcMidnight(input);
  const year = String(d.getUTCFullYear()).padStart(4, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Retorna a diferença inteira em dias de calendário: `to - from`.
 * Positivo se `to` está no futuro em relação a `from`; negativo se no passado.
 */
export function diffCalendarDays(
  from: Date | string,
  to: Date | string,
): number {
  const start = toUtcMidnight(from);
  const end = toUtcMidnight(to);
  return Math.round((end.getTime() - start.getTime()) / MS_PER_DAY);
}

/** Soma dias de calendário a uma data e retorna YYYY-MM-DD */
export function addCalendarDays(input: Date | string, days: number): string {
  const d = toUtcMidnight(input);
  d.setUTCDate(d.getUTCDate() + Math.round(days));
  return formatIsoDate(d);
}

/**
 * Soma meses inteiros preservando o fim do mês corretamente
 * (ex: 2026-01-31 + 1 mês => 2026-02-28; 2024-01-31 + 1 mês => 2024-02-29).
 */
export function addMonthsSafe(input: Date | string, months: number): string {
  const d = toUtcMidnight(input);
  const targetYear = d.getUTCFullYear();
  const targetMonthIndex = d.getUTCMonth() + months;
  const originalDay = d.getUTCDate();

  const firstOfTarget = new Date(Date.UTC(targetYear, targetMonthIndex, 1));
  const lastDayOfTargetMonth = new Date(
    Date.UTC(
      firstOfTarget.getUTCFullYear(),
      firstOfTarget.getUTCMonth() + 1,
      0,
    ),
  ).getUTCDate();

  const clampedDay = Math.min(originalDay, lastDayOfTargetMonth);
  const result = new Date(
    Date.UTC(
      firstOfTarget.getUTCFullYear(),
      firstOfTarget.getUTCMonth(),
      clampedDay,
    ),
  );
  return formatIsoDate(result);
}

/** Retorna chave YYYY-MM para agrupamento mensal */
export function toYearMonthKey(input: Date | string): string {
  return formatIsoDate(input).slice(0, 7);
}

const PT_MONTH_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

/** Formata YYYY-MM como "dez/26" */
export function formatYearMonthLabel(yearMonth: string): string {
  const [yearStr, monthStr] = yearMonth.split('-');
  const monthIdx = Number(monthStr) - 1;
  const label = PT_MONTH_SHORT[monthIdx] ?? monthStr;
  return `${label}/${yearStr.slice(-2)}`;
}
