import {
  Home,
  Settings,
  Sparkles,
  Wallet,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export interface NavTab {
  id: 'home' | 'maintenance' | 'expenses' | 'copilot' | 'settings';
  path: string;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
  isAi?: boolean;
}

export const NAV_TABS: NavTab[] = [
  {
    id: 'home',
    path: '/',
    label: 'Início',
    shortLabel: 'Início',
    description: 'Saúde do veículo, odômetro e alertas prioritários',
    icon: Home,
  },
  {
    id: 'maintenance',
    path: '/revisoes',
    label: 'Revisões',
    shortLabel: 'Revisões',
    description: 'Plano preventivo por km/data e vencimentos de documentos',
    icon: Wrench,
  },
  {
    id: 'expenses',
    path: '/gastos',
    label: 'Gastos',
    shortLabel: 'Gastos',
    description: 'Despesas, consumo km/L, R$/km e comprovantes no Drive',
    icon: Wallet,
  },
  {
    id: 'copilot',
    path: '/copiloto',
    label: 'Copiloto IA',
    shortLabel: 'Copiloto',
    description: 'Assistente mecânico contextualizado com análise de fotos',
    icon: Sparkles,
    isAi: true,
  },
  {
    id: 'settings',
    path: '/ajustes',
    label: 'Ajustes',
    shortLabel: 'Ajustes',
    description: 'Aparência, Gemini IA, Google Drive e notificações Web Push',
    icon: Settings,
  },
];

export function getActiveTab(pathname: string): NavTab {
  if (pathname === '/') return NAV_TABS[0];
  return (
    NAV_TABS.find(
      (tab) => tab.path !== '/' && pathname.startsWith(tab.path),
    ) ?? NAV_TABS[0]
  );
}
