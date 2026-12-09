import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CANDIDATE_MODELS,
  DEFAULT_GEMINI_MODEL,
  askMechanicalCopilot,
  buildGenerationConfigForModel,
  callGeminiApi,
  extractJsonFromText,
  generateMaintenancePlanWithAI,
  getActiveGeminiModel,
  isInvalidApiKeyError,
  isSupportedGeminiModel,
  maskGeminiApiKey,
  parseGenerateContentResponse,
  resetActiveGeminiModel,
  setActiveGeminiModel,
  testGeminiConnection,
} from '../src/services/geminiService';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function geminiOk(text: string, finishReason = 'STOP'): Response {
  return jsonResponse({
    candidates: [
      {
        finishReason,
        content: {
          parts: [{ text }],
        },
      },
    ],
  });
}

describe('geminiService — padrão resiliente BioStats em cascata', () => {
  beforeEach(() => {
    resetActiveGeminiModel();
  });

  it('mascara a chave da API de forma segura', () => {
    expect(maskGeminiApiKey(null)).toBe('Não configurada');
    expect(maskGeminiApiKey('')).toBe('Não configurada');
    expect(maskGeminiApiKey('12345')).toBe('••••••••••••');
    expect(maskGeminiApiKey('AIzaSyABCDEF1234567890wxyz')).toBe(
      'AIzaSy••••••••••••wxyz',
    );
  });

  it('monta generationConfig específico para cada família Gemini', () => {
    expect(buildGenerationConfigForModel('gemini-3.8-flash')).toMatchObject({
      maxOutputTokens: 4096,
      thinkingConfig: { thinkingLevel: 'low' },
    });

    expect(
      buildGenerationConfigForModel('gemini-2.5-flash', {
        isConnectionTest: true,
      }),
    ).toMatchObject({
      maxOutputTokens: 128,
      temperature: 0,
      thinkingConfig: { thinkingBudget: 0 },
    });

    expect(
      buildGenerationConfigForModel('gemini-2.5-pro', {
        isConnectionTest: true,
      }),
    ).toMatchObject({
      thinkingConfig: { thinkingBudget: 128 },
    });

    expect(
      buildGenerationConfigForModel('gemini-2.5-flash', {
        includeThinkingConfig: false,
        responseMimeType: 'application/json',
      }),
    ).toEqual({
      maxOutputTokens: 4096,
      temperature: 0.2,
      responseMimeType: 'application/json',
    });
  });

  it('parseGenerateContentResponse ignora blocos thought:true e detecta bloqueios/truncamento', () => {
    const parsed = parseGenerateContentResponse({
      candidates: [
        {
          finishReason: 'MAX_TOKENS',
          content: {
            parts: [
              { thought: true, text: 'raciocínio interno secreto' },
              { text: 'Resposta ' },
              { text: 'final.' },
            ],
          },
        },
      ],
    });
    expect(parsed.text).toBe('Resposta final.');
    expect(parsed.isTruncated).toBe(true);

    expect(() =>
      parseGenerateContentResponse({
        candidates: [{ finishReason: 'SAFETY', content: { parts: [] } }],
      }),
    ).toThrow(/SAFETY/);
  });

  it('mantém apenas modelos Gemini 3 Flash ativos e ignora modelos 2.5/2.0 descontinuados', () => {
    expect(CANDIDATE_MODELS).toEqual([
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
    ]);
    expect(CANDIDATE_MODELS.every((m) => isSupportedGeminiModel(m))).toBe(true);
    expect(isSupportedGeminiModel('gemini-2.5-flash')).toBe(false);
    expect(isSupportedGeminiModel('gemini-2.5-pro')).toBe(false);
    expect(isSupportedGeminiModel('gemini-2.0-flash')).toBe(false);

    setActiveGeminiModel('gemini-2.5-pro');
    expect(getActiveGeminiModel()).toBe(DEFAULT_GEMINI_MODEL);

    setActiveGeminiModel('gemini-3.6-flash');
    expect(getActiveGeminiModel()).toBe('gemini-3.6-flash');
  });

  it('faz cascata automática em 404, 429 e 503, e grava activeModel', async () => {
    const calledModels: string[] = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const match = /\/models\/([^:]+):generateContent/.exec(url);
      const model = match?.[1] ?? 'unknown';
      calledModels.push(model);

      if (model === CANDIDATE_MODELS[0]) {
        return jsonResponse({ error: { message: 'Model not found' } }, 404);
      }
      if (model === CANDIDATE_MODELS[1]) {
        return jsonResponse({ error: { message: 'Quota exceeded' } }, 429);
      }
      if (model === CANDIDATE_MODELS[2]) {
        return jsonResponse({ error: { message: 'Service overloaded' } }, 503);
      }
      return geminiOk('Tudo certo com seu motor!');
    });

    const result = await callGeminiApi({
      apiKey: 'AIzaSyTestKeyValid123456',
      contents: [{ role: 'user', parts: [{ text: 'Olá' }] }],
      retryDelayMs: 0,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(result.model).toBe(CANDIDATE_MODELS[3]);
    expect(result.text).toBe('Tudo certo com seu motor!');
    expect(getActiveGeminiModel()).toBe(CANDIDATE_MODELS[3]);
    expect(calledModels).toEqual(CANDIDATE_MODELS.slice(0, 4));

    // Próxima chamada começa diretamente pelo modelo em cache
    calledModels.length = 0;
    const second = await testGeminiConnection('AIzaSyTestKeyValid123456', {
      retryDelayMs: 0,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });
    expect(second.success).toBe(true);
    expect(second.model).toBe(CANDIDATE_MODELS[3]);
    expect(calledModels).toEqual([CANDIDATE_MODELS[3]]);
  });

  it('faz retry breve quando toda a cascata sofre 503 transitório e informa erro claro se persistir', async () => {
    let calls = 0;
    const recoveringFetch = vi.fn(async () => {
      calls += 1;
      if (calls <= CANDIDATE_MODELS.length) {
        return jsonResponse({ error: { message: 'Overloaded' } }, 503);
      }
      return geminiOk('Recuperado após 503!');
    });

    const recovered = await callGeminiApi({
      apiKey: 'AIzaSyTestKeyValid123456',
      contents: [{ role: 'user', parts: [{ text: 'Olá' }] }],
      transientRetries: 1,
      retryDelayMs: 0,
      fetchImpl: recoveringFetch as unknown as typeof fetch,
    });

    expect(recovered.text).toBe('Recuperado após 503!');
    expect(recovered.model).toBe(CANDIDATE_MODELS[0]);
    expect(calls).toBe(CANDIDATE_MODELS.length + 1);

    const always503Fetch = vi.fn(async () =>
      jsonResponse({ error: { message: 'Service Unavailable' } }, 503),
    );
    await expect(
      callGeminiApi({
        apiKey: 'AIzaSyTestKeyValid123456',
        contents: [{ role: 'user', parts: [{ text: 'Olá' }] }],
        transientRetries: 1,
        retryDelayMs: 0,
        fetchImpl: always503Fetch as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/temporariamente sobrecarregados \(503\)/i);
    expect(always503Fetch).toHaveBeenCalledTimes(CANDIDATE_MODELS.length * 2);
  });

  it('faz short-circuit imediato quando a chave de API é inválida (403 ou 400 api_key)', async () => {
    expect(isInvalidApiKeyError(403, 'Forbidden')).toBe(true);
    expect(isInvalidApiKeyError(400, 'API key not valid')).toBe(true);
    expect(isInvalidApiKeyError(400, 'Unknown field thinkingConfig')).toBe(
      false,
    );

    const mockFetch = vi.fn(async () =>
      jsonResponse({ error: { message: 'API_KEY_INVALID' } }, 400),
    );

    const res = await testGeminiConnection('AIzaSyChaveInvalida', {
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(res.success).toBe(false);
    expect(res.message).toContain('API_KEY_INVALID');
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('refaz chamada no mesmo modelo sem thinkingConfig quando recebe HTTP 400 de parâmetro', async () => {
    const bodies: Array<Record<string, unknown>> = [];
    const mockFetch = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        const parsedBody = JSON.parse(String(init?.body)) as Record<
          string,
          unknown
        >;
        bodies.push(parsedBody);
        if (bodies.length === 1) {
          return jsonResponse(
            { error: { message: 'Invalid JSON payload: unknown thinkingConfig' } },
            400,
          );
        }
        return geminiOk('Sucesso sem thinkingConfig');
      },
    );

    const result = await callGeminiApi({
      apiKey: 'AIzaSyTestKeyValid123456',
      contents: [{ role: 'user', parts: [{ text: 'Teste' }] }],
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(result.text).toBe('Sucesso sem thinkingConfig');
    expect(bodies).toHaveLength(2);
    expect(
      (bodies[0].generationConfig as Record<string, unknown>).thinkingConfig,
    ).toBeDefined();
    expect(
      (bodies[1].generationConfig as Record<string, unknown>).thinkingConfig,
    ).toBeUndefined();
  });

  it('refaz chamada com maxOutputTokens=8192 quando recebe finishReason MAX_TOKENS', async () => {
    const tokenLimits: number[] = [];
    const mockFetch = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        const parsedBody = JSON.parse(String(init?.body)) as {
          generationConfig: { maxOutputTokens: number };
        };
        tokenLimits.push(parsedBody.generationConfig.maxOutputTokens);
        if (tokenLimits.length === 1) {
          return geminiOk('Texto cortado...', 'MAX_TOKENS');
        }
        return geminiOk('Texto completo sem truncamento!', 'STOP');
      },
    );

    const result = await callGeminiApi({
      apiKey: 'AIzaSyTestKeyValid123456',
      contents: [{ role: 'user', parts: [{ text: 'Explique detalhadamente' }] }],
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(tokenLimits).toEqual([4096, 8192]);
    expect(result.text).toBe('Texto completo sem truncamento!');
    expect(result.isTruncated).toBe(false);
  });

  it('suporta JSON estruturado + PDF do manual em generateMaintenancePlanWithAI', async () => {
    expect(extractJsonFromText('```json\n{"ok":true}\n```')).toEqual({
      ok: true,
    });

    let capturedBody: Record<string, unknown> | null = null;
    const mockFetch = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return geminiOk(
          '```json\n{"items":[{"title":"Troca de óleo 5W30","category":"motor","intervalKm":10000,"intervalMonths":12,"priority":"critical","notes":"API SP"},{"title":"Fluido de freio DOT4","category":"fluidos","intervalKm":20000,"intervalMonths":24,"priority":"critical"}]}\n```',
        );
      },
    );

    const plan = await generateMaintenancePlanWithAI({
      apiKey: 'AIzaSyTestKeyValid123456',
      vehicleId: 'veh-1',
      brand: 'Toyota',
      model: 'Corolla XEi',
      year: 2022,
      fuelType: 'flex',
      transmission: 'cvt',
      currentOdometerKm: 45000,
      referenceDate: '2026-12-08',
      manualPdfBase64: 'JVBERi0xLjQK',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(plan.items).toHaveLength(2);
    expect(plan.items[0]).toMatchObject({
      title: 'Troca de óleo 5W30',
      category: 'motor',
      nextDueKm: 50000,
      nextDueDate: '2027-12-08',
      source: 'ai_pdf',
    });

    const parts = (
      (capturedBody as unknown as { contents: Array<{ parts: unknown[] }> })
        .contents[0].parts
    );
    expect(parts).toHaveLength(2);
    expect(parts[1]).toEqual({
      inlineData: {
        mimeType: 'application/pdf',
        data: 'JVBERi0xLjQK',
      },
    });
  });

  it('envia contexto do veículo e imagem no Copiloto Mecânico', async () => {
    let capturedBody: Record<string, unknown> | null = null;
    const mockFetch = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return geminiOk('Essa luz amarela indica alerta de injeção eletrônica.');
      },
    );

    const reply = await askMechanicalCopilot({
      apiKey: 'AIzaSyTestKeyValid123456',
      context: {
        vehicleLabel: 'Honda Civic Touring',
        year: 2021,
        fuelType: 'gasolina',
        realOdometerKm: 52000,
        projectedOdometerKm: 52600,
        overdueItems: ['Troca de óleo'],
        upcomingItems: ['Alinhamento'],
      },
      history: [{ role: 'user', content: 'Oi copiloto' }],
      userMessage: 'Que luz é essa no painel?',
      image: { mimeType: 'image/jpeg', base64Data: '/9j/4AAQSkZJRg==' },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(reply.text).toContain('injeção eletrônica');
    const sysText = (
      capturedBody as unknown as {
        systemInstruction: { parts: Array<{ text: string }> };
      }
    ).systemInstruction.parts[0].text;
    expect(sysText).toContain('Honda Civic Touring');
    expect(sysText).toContain('Troca de óleo');

    const contents = (
      capturedBody as unknown as {
        contents: Array<{ role: string; parts: unknown[] }>;
      }
    ).contents;
    expect(contents).toHaveLength(2);
    expect(contents[1].parts).toEqual([
      { text: 'Que luz é essa no painel?' },
      {
        inlineData: {
          mimeType: 'image/jpeg',
          data: '/9j/4AAQSkZJRg==',
        },
      },
    ]);
  });

  it('invoca globalThis.fetch preservando o receiver Window sem Illegal invocation', async () => {
    const originalFetch = globalThis.fetch;
    const strictWindowFetch = function (this: unknown) {
      if (this !== globalThis) {
        throw new TypeError(
          "Failed to execute 'fetch' on 'Window': Illegal invocation",
        );
      }
      return Promise.resolve(geminiOk('OK sem Illegal invocation'));
    } as unknown as typeof fetch;

    globalThis.fetch = strictWindowFetch;
    try {
      const res = await callGeminiApi({
        apiKey: 'AIzaSyTestKeyValid123456',
        contents: [{ role: 'user', parts: [{ text: 'Olá' }] }],
      });
      expect(res.text).toBe('OK sem Illegal invocation');

      const testRes = await testGeminiConnection('AIzaSyTestKeyValid123456');
      expect(testRes.success).toBe(true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('index.html inclui meta mobile-web-app-capable para evitar aviso de depreciação', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf-8');
    expect(html).toContain('<meta name="mobile-web-app-capable" content="yes" />');
  });
});
