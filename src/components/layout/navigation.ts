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
  code: string;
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
    code: '01',
    path: '/',
    label: 'Início',
    shortLabel: 'Início',
    description: 'Saúde do veículo, odômetro e alertas prioritários',
    icon: Home,
  },
  {
    id: 'maintenance',
    code: '02',
    path: '/revisoes',
    label: 'Revisões',
    shortLabel: 'Revisões',
    description: 'Plano preventivo por km/data e vencimentos de documentos',
    icon: Wrench,
  },
  {
    id: 'expenses',
    code: '03',
    path: '/gastos',
    label: 'Gastos',
    shortLabel: 'Gastos',
    description: 'Despesas, consumo km/L, R$/km e comprovantes no Drive',
    icon: Wallet,
  },
  {
    id: 'copilot',
    code: '04',
    path: '/copiloto',
    label: 'Copiloto IA',
    shortLabel: 'Copiloto',
    description: 'Assistente mecânico contextualizado com análise de fotos',
    icon: Sparkles,
    isAi: true,
  },
  {
    id: 'settings',
    code: '05',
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
