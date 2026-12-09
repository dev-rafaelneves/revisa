# Guia de Configuração e Deploy — Revisa (Custo Zero)

Este guia mostra passo a passo como rodar o **Revisa** localmente, configurar sua conta privada no **Firebase (Plano Spark — R$ 0,00)**, conectar o **Google Gemini**, integrar o **Google Drive pessoal** e ativar os **lembretes diários gratuitos via GitHub Actions + Web Push**.

---

## 1. Pré-requisitos e Execução Local

- **Node.js 20+** (recomendado 22 ou 24)
- **Firebase CLI** (`npm install -g firebase-tools`)

```bash
cd c:\Projetos\revisa
npm install
```

Copie `.env.example` para `.env.local` e preencha suas credenciais do Firebase Web App:

```bash
copy .env.example .env.local
```

Comandos principais:

```bash
npm run dev        # Servidor de desenvolvimento local (http://localhost:5173)
npm run typecheck  # Checagem estrita TypeScript (app, node e service worker)
npm run lint       # ESLint
npm test           # Suíte completa Vitest
npm run build      # Build estático PWA em dist/ (pronto para Firebase Hosting)
```

---

## 2. Firebase Auth (Conta Privada) & Firestore Rules (Single-Owner)

O Revisa foi projetado para **uso privado exclusivo** (sem tela de cadastro público):

1. Acesse o **Firebase Console** do projeto `revisa-d8704`:
   https://console.firebase.google.com/project/revisa-d8704/overview
2. Vá em **Build → Authentication → Sign-in method** e ative apenas **E-mail/senha**.
3. Na aba **Users**, clique em **Add user** e cadastre o **seu único e-mail e senha**.
4. (Opcional) Preencha `VITE_OWNER_EMAIL=seu@email.com` no `.env.local` para reforçar o bloqueio no cliente.
5. Faça login no Revisa (https://revisa-d8704.web.app), abra **Ajustes → Conta Privada (Single-Owner)** e clique em **Copiar UID**.
6. Abra `firestore.rules`, substitua `'REPLACE_WITH_OWNER_UID'` pelo seu UID exato e publique as regras:

```bash
firebase deploy --only firestore:rules --project revisa-d8704
```

7. Clique em **Testar Firestore** em **Ajustes** para confirmar leitura e escrita liberadas apenas para a sua conta.

---

## 3. Deploy no Firebase Hosting (Plano Spark — R$ 0,00)

```bash
npm run build
firebase deploy --only hosting,firestore --project revisa-d8704
```

O app ficará publicado em **https://revisa-d8704.web.app** com PWA (`manifest.webmanifest`) e Service Worker (`sw.js`) ativos.

---

## 4. Inteligência Artificial — Google Gemini (Gratuito no AI Studio)

1. Acesse **Google AI Studio**: https://aistudio.google.com/app/apikey
2. Clique em **Create API Key** e copie sua chave (`AIzaSy...`).
3. No Revisa, abra **Ajustes → Inteligência Artificial (Gemini) → Configurar Chave da API**.
4. Cole a chave, clique em **Testar Conexão** (a cascata testa automaticamente os modelos disponíveis e seleciona o melhor ativo) e clique em **Salvar Chave**.

> A cascata de fallback troca automaticamente entre modelos caso um deles retorne `429`, `503`, `404` ou timeout — igual ao padrão do BioStats.

---

## 5. Google Drive Pessoal (`drive.file` — R$ 0,00 de Storage)

Os comprovantes, notas fiscais e o PDF do manual são gravados diretamente no **seu próprio Google Drive** nas pastas `Revisa/Manuais/` e `Revisa/Comprovantes/`.

1. Acesse o **Google Cloud Console** do mesmo projeto (ou crie um projeto pessoal): https://console.cloud.google.com
2. Em **APIs e Serviços → Biblioteca**, ative a **Google Drive API**.
3. Em **APIs e Serviços → Tela de permissão OAuth**:
   - Escolha tipo **Externo**, preencha nome `Revisa` e adicione seu e-mail em **Usuários de teste**.
   - Adicione o escopo `https://www.googleapis.com/auth/drive.file`.
4. Em **Credenciais → Criar credenciais → ID do cliente OAuth**:
   - Tipo: **Aplicativo da Web**.
   - Em **Origens JavaScript autorizadas**, adicione:
     - `http://localhost:5173`
     - `https://revisa-d8704.web.app`
     - `https://revisa-d8704.firebaseapp.com`
5. Copie o **ID do cliente** (`xxxx.apps.googleusercontent.com`) para `.env.local`:

```env
VITE_GOOGLE_DRIVE_CLIENT_ID=seu_client_id.apps.googleusercontent.com
```

6. Faça novo build/deploy (`npm run build && firebase deploy --only hosting`), abra **Ajustes → Google Drive Pessoal** e clique em **Conectar Google Drive**.

---

## 6. Lembretes Diários Gratuitos — Web Push (VAPID) + GitHub Actions Cron

### 6.1 Gerar o par de chaves VAPID (uma única vez)

```bash
npx web-push generate-vapid-keys
```

Guarde a **Public Key** e a **Private Key**:
- Coloque a **Public Key** no `.env.local`:

```env
VITE_VAPID_PUBLIC_KEY=sua_chave_publica_vapid
```

- Refaça o deploy (`npm run build && firebase deploy --only hosting`), abra o Revisa no celular/PC em **Ajustes → Lembretes Antecipados & Web Push** e clique em **Ativar Web Push neste dispositivo**.

### 6.2 Gerar a Service Account do Firebase (para o GitHub Actions ler o Firestore)

1. No **Firebase Console → Configurações do projeto → Contas de serviço**.
2. Clique em **Gerar nova chave privada** (baixa um arquivo `.json`).
3. **Nunca** faça commit desse JSON no Git! Copie o conteúdo inteiro dele para o Secret do GitHub abaixo.

### 6.3 Configurar os Secrets no GitHub

No seu repositório do GitHub, acesse **Settings → Secrets and variables → Actions → New repository secret** e cadastre:

| Secret | Obrigatório | Valor |
| :--- | :---: | :--- |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Sim | Conteúdo completo do JSON da conta de serviço do Firebase |
| `OWNER_UID` | Recomendado | Seu UID copiado de **Ajustes → Conta Privada** |
| `VAPID_PUBLIC_KEY` | Sim | Chave pública VAPID gerada no passo 6.1 |
| `VAPID_PRIVATE_KEY` | Sim | Chave privada VAPID gerada no passo 6.1 |
| `VAPID_SUBJECT` | Sim | `mailto:seu@email.com` |
| `APP_URL` | Opcional | `https://revisa-d8704.web.app` |
| `RESEND_API_KEY` | Opcional | Chave da API Resend (somente se desejar receber também por e-mail) |
| `REMINDER_EMAIL_TO` | Opcional | Seu e-mail de destino para alertas opcionais |
| `REMINDER_EMAIL_FROM` | Opcional | Remetente Resend (padrão `Revisa <onboarding@resend.dev>`) |

### 6.4 Testar o Cron imediatamente

1. No GitHub, abra a aba **Actions → Revisa — Lembretes Diários (Web Push)**.
2. Clique em **Run workflow** e selecione `dry_run = true` para validar sem disparar notificações.
3. Depois rode com `dry_run = false` para receber o primeiro alerta real no aparelho!

> O workflow roda automaticamente todos os dias às **08:00 BRT (`0 11 * * *` UTC)** com deduplicação gravada em `users/{uid}/notificationLogs` (itens **Próximos** avisam a cada 7 dias; itens **Atrasados** a cada 3 dias; escalada de Próximo para Atrasado avisa na hora).

---

## 7. Instalar o Revisa como PWA no Celular

- **Android (Chrome / Edge)**: abra https://revisa-d8704.web.app → menu `⋮` → **Instalar aplicativo** (ou **Adicionar à tela inicial**).
- **iPhone / iPad (Safari — iOS 16.4+)**: abra https://revisa-d8704.web.app no **Safari** → toque em **Compartilhar** (`↑`) → **Adicionar à Tela de Início** → abra o app pelo ícone instalado e ative **Web Push** em **Ajustes**.
