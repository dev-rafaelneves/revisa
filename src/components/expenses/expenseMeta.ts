import {
  Droplets,
  FileBadge,
  Fuel,
  Landmark,
  MoreHorizontal,
  ParkingSquare,
  Shield,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { ExpenseCategory } from '../../domain/types';

export interface ExpenseCategoryMeta {
  value: ExpenseCategory;
  label: string;
  shortLabel: string;
  color: string;
  icon: LucideIcon;
}

export const EXPENSE_CATEGORIES: ExpenseCategoryMeta[] = [
  {
    value: 'combustivel',
    label: 'Combustível',
    shortLabel: 'Combustível',
    color: '#0F766E',
    icon: Fuel,
  },
  {
    value: 'manutencao',
    label: 'Manutenção',
    shortLabel: 'Manutenção',
    color: '#4F46E5',
    icon: Wrench,
  },
  {
    value: 'seguro',
    label: 'Seguro',
    shortLabel: 'Seguro',
    color: '#0284C7',
    icon: Shield,
  },
  {
    value: 'ipva',
    label: 'IPVA',
    shortLabel: 'IPVA',
    color: '#D97706',
    icon: Landmark,
  },
  {
    value: 'licenciamento',
    label: 'Licenciamento',
    shortLabel: 'Licenc.',
    color: '#EA580C',
    icon: FileBadge,
  },
  {
    value: 'estacionamento_pedagio',
    label: 'Estacionamento / Pedágio',
    shortLabel: 'Estac./Ped.',
    color: '#7C3AED',
    icon: ParkingSquare,
  },
  {
    value: 'lavagem',
    label: 'Lavagem / Estética',
    shortLabel: 'Lavagem',
    color: '#06B6D4',
    icon: Droplets,
  },
  {
    value: 'outros',
    label: 'Outros',
    shortLabel: 'Outros',
    color: '#64748B',
    icon: MoreHorizontal,
  },
];

export const EXPENSE_CATEGORY_MAP = new Map<ExpenseCategory, ExpenseCategoryMeta>(
  EXPENSE_CATEGORIES.map((c) => [c.value, c]),
);

export function getExpenseCategoryMeta(
  category: ExpenseCategory,
): ExpenseCategoryMeta {
  return (
    EXPENSE_CATEGORY_MAP.get(category) ??
    EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1]
  );
}

export function formatCurrencyBrl(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function formatDatePtBr(iso: string): string {
  const parts = iso.slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}
