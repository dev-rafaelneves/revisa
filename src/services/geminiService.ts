import type {
  FuelType,
  MaintenanceCategory,
  MaintenanceKind,
  MaintenancePriority,
  TransmissionType,
} from '../domain/types';
import { addMonthsSafe, formatIsoDate } from '../domain/dateUtils';
import { computeNextMilestoneKm } from '../domain/defaultPlanTemplate';
import type { CreateMaintenanceItemInput } from './firestoreRepo';

export const GEMINI_API_BASE_URL =
  'https://generativelanguage.googleapis.com/v1beta/models';

export const GEMINI_LOCAL_STORAGE_KEY = 'revisa_gemini_api_key';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';

export const CANDIDATE_MODELS: readonly string[] = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
];

let activeModel: string = DEFAULT_GEMINI_MODEL;

export function isSupportedGeminiModel(model: string): boolean {
  const normalized = model.trim().toLowerCase();
  if (!normalized) return false;
  return (
    !normalized.startsWith('gemini-2.5') && !normalized.startsWith('gemini-2.0')
  );
}

export function getActiveGeminiModel(): string {
  return activeModel;
}

export function setActiveGeminiModel(model: string): void {
  const trimmed = model.trim();
  if (trimmed && isSupportedGeminiModel(trimmed)) {
    activeModel = trimmed;
  } else {
    activeModel = DEFAULT_GEMINI_MODEL;
  }
}

export function resetActiveGeminiModel(): void {
  activeModel = DEFAULT_GEMINI_MODEL;
}

export interface GeminiTestResult {
  success: boolean;
  message: string;
  model?: string;
}

export interface GeminiParsedResponse {
  text: string;
  finishReason: string | null;
  isTruncated: boolean;
}

export interface GeminiCallResult {
  text: string;
  model: string;
  isTruncated: boolean;
}

export interface GeminiTextPart {
  text: string;
}

export interface GeminiInlineDataPart {
  inlineData: {
    mimeType: string;
    data: string;
  };
}

export type GeminiPart = GeminiTextPart | GeminiInlineDataPart;

export interface GeminiContentMessage {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

export interface BuildGenerationConfigOptions {
  isConnectionTest?: boolean;
  maxOutputTokensOverride?: number;
  includeThinkingConfig?: boolean;
  temperature?: number;
  responseMimeType?: 'application/json' | 'text/plain';
}

export interface GeminiRequestOptions {
  apiKey: string;
  contents: GeminiContentMessage[];
  systemInstruction?: string;
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: 'application/json' | 'text/plain';
  timeoutMs?: number;
  candidateModels?: readonly string[];
  transientRetries?: number;
  retryDelayMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Formata a chave Gemini para exibição segura mascarada (ex: AIzaSy••••••••••••9aBc),
 * seguindo o mesmo padrão de UX do BioStats.
 */
export function maskGeminiApiKey(key?: string | null): string {
  if (!key || !key.trim()) return 'Não configurada';
  const trimmed = key.trim();
  if (trimmed.length <= 10) return '••••••••••••';
  return `${trimmed.slice(0, 6)}••••••••••••${trimmed.slice(-4)}`;
}

export function getLocalGeminiApiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(GEMINI_LOCAL_STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function saveLocalGeminiApiKey(apiKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      window.localStorage.removeItem(GEMINI_LOCAL_STORAGE_KEY);
    } else {
      window.localStorage.setItem(GEMINI_LOCAL_STORAGE_KEY, trimmed);
    }
  } catch {
    // Fallback silencioso caso localStorage esteja indisponível
  }
}

export function removeLocalGeminiApiKey(): void {
  saveLocalGeminiApiKey('');
}

/**
 * Monta o `generationConfig` compatível com a família do modelo Gemini
 * (espelhando `GeminiService.buildGenerationConfigForModel` do BioStats).
 */
export function buildGenerationConfigForModel(
  model: string,
  options: BuildGenerationConfigOptions = {},
): Record<string, unknown> {
  const {
    isConnectionTest = false,
    maxOutputTokensOverride,
    includeThinkingConfig = true,
    temperature,
    responseMimeType,
  } = options;

  const normalized = model.toLowerCase().trim();
  const config: Record<string, unknown> = {
    maxOutputTokens:
      maxOutputTokensOverride ?? (isConnectionTest ? 128 : 4096),
    temperature:
      temperature ??
      (isConnectionTest
        ? 0.0
        : responseMimeType === 'application/json'
          ? 0.2
          : 0.4),
  };

  if (responseMimeType) {
    config.responseMimeType = responseMimeType;
  }

  if (!includeThinkingConfig) {
    return config;
  }

  if (normalized.startsWith('gemini-3')) {
    config.thinkingConfig = { thinkingLevel: 'low' };
  } else if (normalized.startsWith('gemini-2.5')) {
    if (isConnectionTest) {
      config.thinkingConfig = {
        thinkingBudget: normalized.includes('pro') ? 128 : 0,
      };
    } else {
      config.thinkingConfig = { thinkingBudget: 512 };
    }
  }

  return config;
}

/**
 * Extrai todo o texto útil da resposta `generateContent` do Gemini,
 * ignorando blocos internos `thought: true` e detectando bloqueios/truncamento.
 */
export function parseGenerateContentResponse(
  decoded: unknown,
): GeminiParsedResponse {
  if (!decoded || typeof decoded !== 'object') {
    throw new Error('Formato de resposta inválido do Gemini.');
  }

  const candidates = (decoded as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new Error('O modelo não gerou resposta para a solicitação.');
  }

  const first = candidates[0];
  if (!first || typeof first !== 'object') {
    throw new Error('Formato de resposta inválido do Gemini.');
  }

  const candidate = first as {
    finishReason?: unknown;
    content?: { parts?: unknown };
  };

  const finishReason =
    typeof candidate.finishReason === 'string' ? candidate.finishReason : null;

  if (
    finishReason === 'SAFETY' ||
    finishReason === 'RECITATION' ||
    finishReason === 'BLOCKLIST'
  ) {
    throw new Error(
      `A resposta foi bloqueada pelos filtros de segurança do Gemini (${finishReason}).`,
    );
  }

  const parts = candidate.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new Error('Conteúdo de resposta vazio do Gemini.');
  }

  const chunks: string[] = [];
  for (const rawPart of parts) {
    if (!rawPart || typeof rawPart !== 'object') continue;
    const part = rawPart as { thought?: unknown; text?: unknown };
    if (part.thought === true) continue;
    if (typeof part.text === 'string' && part.text.length > 0) {
      chunks.push(part.text);
    }
  }

  const text = chunks.join('').trim();
  if (!text) {
    throw new Error('Conteúdo de resposta vazio do Gemini.');
  }

  return {
    text,
    finishReason,
    isTruncated: finishReason === 'MAX_TOKENS',
  };
}

export function isInvalidApiKeyError(
  statusCode: number,
  errorMsg: string,
): boolean {
  if (statusCode === 403) return true;
  if (statusCode !== 400) return false;
  const lower = errorMsg.toLowerCase();
  return (
    lower.includes('api key') ||
    lower.includes('api_key') ||
    lower.includes('apikey')
  );
}

async function extractApiErrorMessage(response: Response): Promise<string> {
  let msg = `Código ${response.status}`;
  try {
    const raw = await response.text();
    if (!raw) return msg;
    const parsed = JSON.parse(raw) as { error?: { message?: unknown } };
    if (parsed.error?.message) {
      msg = String(parsed.error.message);
    }
  } catch {
    // Mantém fallback com código HTTP
  }
  return msg;
}

function resolveFetch(fetchImpl?: typeof fetch): typeof fetch {
  if (fetchImpl && fetchImpl !== globalThis.fetch) {
    return fetchImpl;
  }
  return (input, init) => globalThis.fetch(input, init);
}

async function sendGenerateContentRequest(params: {
  endpoint: string;
  model: string;
  contents: GeminiContentMessage[];
  systemInstruction?: string;
  configOptions: BuildGenerationConfigOptions;
  timeoutMs: number;
  fetchImpl: typeof fetch;
}): Promise<Response> {
  const payload: Record<string, unknown> = {
    contents: params.contents,
    generationConfig: buildGenerationConfigForModel(
      params.model,
      params.configOptions,
    ),
  };

  if (params.systemInstruction?.trim()) {
    payload.systemInstruction = {
      parts: [{ text: params.systemInstruction.trim() }],
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);
  const performFetch = resolveFetch(params.fetchImpl);

  try {
    return await performFetch(params.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function buildModelsOrder(
  modelsList: readonly string[] = CANDIDATE_MODELS,
): string[] {
  if (modelsList.includes(activeModel)) {
    return [activeModel, ...modelsList.filter((m) => m !== activeModel)];
  }
  return [...modelsList];
}

function isTransientOverloadStatus(statusCode: number): boolean {
  return statusCode === 503 || statusCode === 429;
}

function waitMs(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatFinalCascadeError(params: {
  lastError: string;
  transientStatus: number | null;
  transientError: string | null;
  invalidKeyDetected?: boolean;
}): string {
  if (params.invalidKeyDetected) {
    return params.lastError;
  }
  if (params.transientStatus === 503) {
    return 'Servidores do Gemini temporariamente sobrecarregados (503). Aguarde alguns instantes e tente novamente.';
  }
  if (params.transientStatus === 429) {
    return 'Limite temporário de requisições da API do Gemini atingido (429). Aguarde alguns instantes e tente novamente.';
  }
  return params.transientError ?? params.lastError;
}

/**
 * Executa uma chamada resiliente ao Gemini com cascata automática entre modelos:
 * - Tenta primeiro `activeModel` e faz fallback em 429/503/404/timeout/rede
 * - Faz retry breve quando toda a cascata sofre sobrecarga transitória (503/429)
 * - Short-circuit imediato em chave inválida (403 ou 400 de API key)
 * - Retry sem `thinkingConfig` em HTTP 400 de parâmetro
 * - Retry com `maxOutputTokens: 8192` quando `finishReason === 'MAX_TOKENS'`
 */
export async function callGeminiApi(
  options: GeminiRequestOptions,
): Promise<GeminiCallResult> {
  const key = options.apiKey.trim();
  if (!key) {
    throw new Error(
      'Chave da API do Gemini não configurada. Acesse Ajustes para cadastrar.',
    );
  }

  const fetchImpl = resolveFetch(options.fetchImpl);
  const timeoutMs = options.timeoutMs ?? 45_000;
  const maxRetries = Math.max(0, options.transientRetries ?? 1);
  const retryDelayMs = Math.max(0, options.retryDelayMs ?? 1_200);
  const modelsToTry = buildModelsOrder(options.candidateModels);
  let lastError = 'Nenhum modelo respondeu à solicitação.';
  let transientStatus: number | null = null;
  let transientError: string | null = null;
  let invalidKeyDetected = false;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let sawTransientInAttempt = false;
    invalidKeyDetected = false;

    for (const model of modelsToTry) {
      const endpoint = `${GEMINI_API_BASE_URL}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;

      try {
        let usedThinkingConfig = true;
        let response = await sendGenerateContentRequest({
          endpoint,
          model,
          contents: options.contents,
          systemInstruction: options.systemInstruction,
          configOptions: {
            maxOutputTokensOverride: options.maxOutputTokens,
            temperature: options.temperature,
            responseMimeType: options.responseMimeType,
            includeThinkingConfig: true,
          },
          timeoutMs,
          fetchImpl,
        });

        // HTTP 400: se não for chave inválida, tenta novamente sem thinkingConfig
        if (response.status === 400) {
          const firstMsg = await extractApiErrorMessage(response);
          if (isInvalidApiKeyError(response.status, firstMsg)) {
            lastError = firstMsg;
            invalidKeyDetected = true;
            break;
          }
          usedThinkingConfig = false;
          response = await sendGenerateContentRequest({
            endpoint,
            model,
            contents: options.contents,
            systemInstruction: options.systemInstruction,
            configOptions: {
              maxOutputTokensOverride: options.maxOutputTokens,
              temperature: options.temperature,
              responseMimeType: options.responseMimeType,
              includeThinkingConfig: false,
            },
            timeoutMs,
            fetchImpl,
          });
        }

        if (response.status === 200) {
          const decoded = (await response.json()) as unknown;
          let parsed = parseGenerateContentResponse(decoded);

          // Se truncou por MAX_TOKENS, tenta uma vez com limite expandido (8192)
          if (parsed.isTruncated) {
            try {
              const retryRes = await sendGenerateContentRequest({
                endpoint,
                model,
                contents: options.contents,
                systemInstruction: options.systemInstruction,
                configOptions: {
                  maxOutputTokensOverride: 8192,
                  temperature: options.temperature,
                  responseMimeType: options.responseMimeType,
                  includeThinkingConfig: usedThinkingConfig,
                },
                timeoutMs,
                fetchImpl,
              });
              if (retryRes.status === 200) {
                const retryDecoded = (await retryRes.json()) as unknown;
                parsed = parseGenerateContentResponse(retryDecoded);
              }
            } catch {
              // Mantém a resposta parcial se o retry falhar
            }
          }

          activeModel = model;
          return {
            text: parsed.text,
            model,
            isTruncated: parsed.isTruncated,
          };
        }

        const errorMsg = await extractApiErrorMessage(response);
        lastError = errorMsg;

        if (isInvalidApiKeyError(response.status, errorMsg)) {
          invalidKeyDetected = true;
          break;
        }

        if (isTransientOverloadStatus(response.status)) {
          sawTransientInAttempt = true;
          transientStatus = response.status;
          transientError = errorMsg;
        }

        // 429, 503, 404, 500 etc.: tenta próximo modelo candidato
        continue;
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        continue;
      }
    }

    if (invalidKeyDetected || !sawTransientInAttempt || attempt >= maxRetries) {
      break;
    }

    await waitMs(retryDelayMs * (attempt + 1));
  }

  const finalMessage = formatFinalCascadeError({
    lastError,
    transientStatus,
    transientError,
    invalidKeyDetected,
  });
  throw new Error(`Erro retornado pela API do Gemini: ${finalMessage}`);
}

/**
 * Valida conectividade da chave percorrendo a cascata de modelos Gemini
 * (espelhando `GeminiService.testConnection` do BioStats).
 */
export async function testGeminiConnection(
  apiKey: string,
  options: {
    timeoutMs?: number;
    candidateModels?: readonly string[];
    transientRetries?: number;
    retryDelayMs?: number;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<GeminiTestResult> {
  const keyToTest = apiKey.trim();
  if (!keyToTest) {
    return {
      success: false,
      message: 'Nenhuma chave informada para teste.',
    };
  }

  const fetchImpl = resolveFetch(options.fetchImpl);
  const timeoutMs = options.timeoutMs ?? 10_000;
  const maxRetries = Math.max(0, options.transientRetries ?? 1);
  const retryDelayMs = Math.max(0, options.retryDelayMs ?? 800);
  const modelsToTry = buildModelsOrder(options.candidateModels);
  let lastError = 'Sem resposta da API do Gemini.';
  let transientStatus: number | null = null;
  let transientError: string | null = null;
  let invalidKeyDetected = false;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let sawTransientInAttempt = false;
    invalidKeyDetected = false;

    for (const model of modelsToTry) {
      const endpoint = `${GEMINI_API_BASE_URL}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(keyToTest)}`;

      try {
        let response = await sendGenerateContentRequest({
          endpoint,
          model,
          contents: [
            { role: 'user', parts: [{ text: 'Responda apenas: OK' }] },
          ],
          configOptions: {
            isConnectionTest: true,
            includeThinkingConfig: true,
          },
          timeoutMs,
          fetchImpl,
        });

        if (response.status === 400) {
          const firstMsg = await extractApiErrorMessage(response);
          if (isInvalidApiKeyError(response.status, firstMsg)) {
            lastError = firstMsg;
            invalidKeyDetected = true;
            break;
          }
          response = await sendGenerateContentRequest({
            endpoint,
            model,
            contents: [
              { role: 'user', parts: [{ text: 'Responda apenas: OK' }] },
            ],
            configOptions: {
              isConnectionTest: true,
              includeThinkingConfig: false,
            },
            timeoutMs,
            fetchImpl,
          });
        }

        if (response.status === 200) {
          activeModel = model;
          return {
            success: true,
            model,
            message: `Conexão com Gemini validada com sucesso (${model})!`,
          };
        }

        const errorMsg = await extractApiErrorMessage(response);
        lastError = errorMsg;

        if (isInvalidApiKeyError(response.status, errorMsg)) {
          invalidKeyDetected = true;
          break;
        }

        if (isTransientOverloadStatus(response.status)) {
          sawTransientInAttempt = true;
          transientStatus = response.status;
          transientError = errorMsg;
        }
        continue;
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        continue;
      }
    }

    if (invalidKeyDetected || !sawTransientInAttempt || attempt >= maxRetries) {
      break;
    }

    await waitMs(retryDelayMs * (attempt + 1));
  }

  const finalMessage = formatFinalCascadeError({
    lastError,
    transientStatus,
    transientError,
    invalidKeyDetected,
  });
  return {
    success: false,
    message: `Falha ao testar conexão: ${finalMessage}`,
  };
}

/**
 * Converte File/Blob em string base64 pura (sem prefixo `data:...;base64,`).
 */
export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Não foi possível converter o arquivo para base64.'));
        return;
      }
      const commaIndex = reader.result.indexOf(',');
      resolve(
        commaIndex >= 0 ? reader.result.slice(commaIndex + 1) : reader.result,
      );
    };
    reader.onerror = () =>
      reject(new Error('Falha ao ler o arquivo selecionado.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Extrai payload JSON mesmo se o modelo devolver cercado por blocos ```json ... ```.
 */
export function extractJsonFromText<T = unknown>(rawText: string): T {
  const trimmed = rawText.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate) as T;
}

const VALID_CATEGORIES = new Set<MaintenanceCategory>([
  'motor',
  'freios',
  'pneus',
  'eletrica',
  'fluidos',
  'suspensao',
  'ar',
  'documento',
  'outros',
]);

const VALID_PRIORITIES = new Set<MaintenancePriority>([
  'critical',
  'recommended',
  'optional',
]);

export interface GenerateMaintenancePlanParams {
  apiKey: string;
  vehicleId: string;
  brand: string;
  model: string;
  year: number;
  fuelType: FuelType;
  engine?: string;
  transmission?: TransmissionType;
  currentOdometerKm: number;
  referenceDate?: Date | string;
  manualPdfBase64?: string;
  fetchImpl?: typeof fetch;
}

interface RawAiMaintenanceItem {
  title?: unknown;
  category?: unknown;
  intervalKm?: unknown;
  intervalMonths?: unknown;
  priority?: unknown;
  notes?: unknown;
}

/**
 * Gera um plano estruturado de manutenção preventiva usando Gemini (via ficha
 * do veículo FIPE ou extração direta do PDF do manual do proprietário).
 */
export async function generateMaintenancePlanWithAI(
  params: GenerateMaintenancePlanParams,
): Promise<{ items: CreateMaintenanceItemInput[]; model: string }> {
  const todayIso = formatIsoDate(params.referenceDate ?? new Date());
  const hasPdf = Boolean(params.manualPdfBase64?.trim());

  const promptText = [
    'Você é um engenheiro automotivo especialista em planos de manutenção preventiva no Brasil.',
    hasPdf
      ? 'Analise o PDF do manual do proprietário anexado e extraia o plano de manutenção preventiva oficial deste veículo.'
      : 'Monte o plano de manutenção preventiva baseado nas especificações típicas do manual do proprietário deste veículo no Brasil.',
    '',
    'DADOS DO VEÍCULO:',
    `- Marca: ${params.brand}`,
    `- Modelo: ${params.model}`,
    `- Ano: ${params.year}`,
    `- Combustível: ${params.fuelType}`,
    params.engine ? `- Motorização: ${params.engine}` : null,
    params.transmission ? `- Câmbio: ${params.transmission}` : null,
    `- Odômetro atual: ${params.currentOdometerKm} km`,
    '',
    'RETORNE EXCLUSIVAMENTE um JSON válido no formato:',
    '{',
    '  "items": [',
    '    {',
    '      "title": "Troca de óleo e filtro do motor",',
    '      "category": "motor",',
    '      "intervalKm": 10000,',
    '      "intervalMonths": 12,',
    '      "priority": "critical",',
    '      "notes": "Especificação recomendada (ex: 5W30 sintético API SP)"',
    '    }',
    '  ]',
    '}',
    '',
    'REGRAS:',
    '- Categorias permitidas: motor, freios, pneus, eletrica, fluidos, suspensao, ar, outros.',
    '- Prioridades permitidas: critical, recommended, optional.',
    '- Retorne entre 8 e 15 itens práticos e relevantes para este veículo específico.',
    '- Não inclua IPVA, seguro ou CNH (eles são gerenciados separadamente).',
  ]
    .filter((line) => line !== null)
    .join('\n');

  const parts: GeminiPart[] = [{ text: promptText }];
  if (hasPdf && params.manualPdfBase64) {
    parts.push({
      inlineData: {
        mimeType: 'application/pdf',
        data: params.manualPdfBase64.trim(),
      },
    });
  }

  const result = await callGeminiApi({
    apiKey: params.apiKey,
    contents: [{ role: 'user', parts }],
    responseMimeType: 'application/json',
    temperature: 0.2,
    fetchImpl: params.fetchImpl,
  });

  const parsed = extractJsonFromText<{ items?: RawAiMaintenanceItem[] }>(
    result.text,
  );
  const rawItems = Array.isArray(parsed?.items) ? parsed.items : [];

  const sanitized: CreateMaintenanceItemInput[] = rawItems
    .filter(
      (item): item is RawAiMaintenanceItem & { title: string } =>
        typeof item?.title === 'string' && item.title.trim().length > 0,
    )
    .map((raw) => {
      const category: MaintenanceCategory =
        typeof raw.category === 'string' &&
        VALID_CATEGORIES.has(raw.category as MaintenanceCategory)
          ? (raw.category as MaintenanceCategory)
          : 'outros';

      const priority: MaintenancePriority =
        typeof raw.priority === 'string' &&
        VALID_PRIORITIES.has(raw.priority as MaintenancePriority)
          ? (raw.priority as MaintenancePriority)
          : 'recommended';

      const intervalKm =
        typeof raw.intervalKm === 'number' &&
        Number.isFinite(raw.intervalKm) &&
        raw.intervalKm > 0
          ? Math.round(raw.intervalKm)
          : undefined;

      const intervalMonths =
        typeof raw.intervalMonths === 'number' &&
        Number.isFinite(raw.intervalMonths) &&
        raw.intervalMonths > 0
          ? Math.round(raw.intervalMonths)
          : undefined;

      const kind: MaintenanceKind = 'preventive';

      return {
        vehicleId: params.vehicleId,
        title: raw.title.trim(),
        category,
        kind,
        intervalKm,
        intervalMonths,
        nextDueKm: intervalKm
          ? computeNextMilestoneKm(params.currentOdometerKm, intervalKm)
          : undefined,
        nextDueDate: intervalMonths
          ? addMonthsSafe(todayIso, intervalMonths)
          : undefined,
        priority,
        notes:
          typeof raw.notes === 'string' && raw.notes.trim()
            ? raw.notes.trim()
            : undefined,
        source: hasPdf ? 'ai_pdf' : 'ai_fipe',
        isActive: true,
      };
    });

  if (sanitized.length === 0) {
    throw new Error(
      'A IA não retornou itens válidos para o plano de manutenção.',
    );
  }

  return { items: sanitized, model: result.model };
}

export interface CopilotContextSummary {
  vehicleLabel: string;
  year: number;
  fuelType: string;
  realOdometerKm: number;
  projectedOdometerKm: number;
  overdueItems: string[];
  upcomingItems: string[];
  recentServices?: string[];
}

export interface AskCopilotParams {
  apiKey: string;
  context: CopilotContextSummary;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  userMessage: string;
  image?: { mimeType: string; base64Data: string };
  fetchImpl?: typeof fetch;
}

/**
 * Envia uma pergunta (com ou sem foto) ao Copiloto Mecânico contextualizado
 * com os dados reais do carro do usuário.
 */
export async function askMechanicalCopilot(
  params: AskCopilotParams,
): Promise<GeminiCallResult> {
  const systemInstruction = [
    'Você é o Copiloto do aplicativo Revisa — um mecânico de bolso confiável, didático e direto em português do Brasil.',
    'Explique conceitos mecânicos sem jargão desnecessário, ajudando o motorista a tomar decisões seguras e econômicas.',
    '',
    'CONTEXTO ATUAL DO VEÍCULO:',
    `- Veículo: ${params.context.vehicleLabel} (${params.context.year}, ${params.context.fuelType})`,
    `- Odômetro real registrado: ${params.context.realOdometerKm.toLocaleString('pt-BR')} km`,
    `- Odômetro projetado atual: ${params.context.projectedOdometerKm.toLocaleString('pt-BR')} km`,
    `- Itens ATRASADOS: ${params.context.overdueItems.length > 0 ? params.context.overdueItems.join('; ') : 'Nenhum'}`,
    `- Itens PRÓXIMOS: ${params.context.upcomingItems.length > 0 ? params.context.upcomingItems.join('; ') : 'Nenhum'}`,
    params.context.recentServices && params.context.recentServices.length > 0
      ? `- Serviços recentes: ${params.context.recentServices.join('; ')}`
      : null,
    '',
    'DIRETRIZES DE SEGURANÇA:',
    '1. Para sintomas críticos (freios, direção, superaquecimento, luz vermelha piscando no painel, vazamento de combustível ou óleo), oriente parar o veículo com segurança e procurar um mecânico qualificado imediatamente.',
    '2. Ao analisar fotos de orçamentos, destaque itens essenciais vs. opcionais e pergunte detalhes úteis.',
    '3. Seja objetivo, use tópicos claros em Markdown e evite respostas excessivamente longas.',
  ]
    .filter((line) => line !== null)
    .join('\n');

  const recentHistory = params.history.slice(-10).map<GeminiContentMessage>((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const currentParts: GeminiPart[] = [{ text: params.userMessage.trim() }];
  if (params.image) {
    currentParts.push({
      inlineData: {
        mimeType: params.image.mimeType,
        data: params.image.base64Data,
      },
    });
  }

  return callGeminiApi({
    apiKey: params.apiKey,
    systemInstruction,
    contents: [...recentHistory, { role: 'user', parts: currentParts }],
    temperature: 0.45,
    fetchImpl: params.fetchImpl,
  });
}
