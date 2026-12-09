# Revisa — Mecânico de Bolso

Aplicativo PWA privado e gratuito para organizar a manutenção preventiva, os lembretes antecipados, os gastos e o acompanhamento inteligente do seu carro — sem precisar decorar prazos ou virar especialista em mecânica.

## Principais funcionalidades

- **Plano de manutenção personalizado**: cronograma preventivo com base no veículo (Tabela FIPE), histórico e PDF do manual via IA, classificando cada item automaticamente em **Atrasado**, **Próximo** ou **Em dia** (*quilometragem ou data, o que vier primeiro*).
- **Odômetro inteligente**: projeção automática da quilometragem atual com base na média ponderada de uso mensal e atualização em 1 toque.
- **Controle de gastos e consumo (km/L)**: lançamentos de combustível, revisões, seguro, IPVA e licenciamento com filtros **Mensal / Trimestral / Semestral / Anual**, cálculo real de km/L (incluindo abastecimentos parciais intermediários), R$/km e gráficos interativos.
- **Copiloto Mecânico com IA**: assistente Gemini (cascata resiliente na família Gemini 3 Flash) contextualizado com os dados reais do veículo e suporte a envio de fotos (luzes do painel, pneus, orçamentos).
- **Documentos no seu Google Drive**: upload direto do PDF do manual e comprovantes/notas fiscais nas pastas `Revisa/Manuais/` e `Revisa/Comprovantes/` via Google Identity Services (`drive.file`).
- **Lembretes diários gratuitos (Web Push)**: notificações push VAPID disparadas automaticamente via GitHub Actions todos os dias às 08:00 BRT, com deduplicação no Firestore.

## Stack

- **Frontend / PWA**: Vite, React 19, TypeScript, Tailwind CSS, `vite-plugin-pwa` (`injectManifest`), Recharts, Lucide Icons
- **Backend (custo zero / Spark)**: Firebase Auth (E-mail/Senha, dono único), Cloud Firestore (`firestore.rules` single-owner), Firebase Hosting
- **Integrações**: Google Gemini API, Google Drive API (GIS), Tabela FIPE (Parallelum), Web Push (VAPID) + GitHub Actions Cron
- **Qualidade**: Vitest, Testing Library, ESLint, TypeScript strict

## Comandos

```bash
npm install
npm run dev        # Servidor local
npm run typecheck  # Checagem estática TypeScript
npm run lint       # ESLint
npm test           # Suíte de testes unitários e de integração (Vitest)
npm run build      # Build de produção + Service Worker
```

## Configuração e Deploy

Consulte o guia completo passo a passo em [SETUP.md](./SETUP.md) para configurar variáveis de ambiente (`.env.local`), regras do Firestore, OAuth do Google Drive e os Secrets do GitHub Actions para os lembretes diários.
