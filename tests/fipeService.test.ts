import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearFipeCache,
  getFipeVehicleDetail,
  inferFuelTypeFromFipe,
  inferTransmissionFromModelName,
  listFipeBrands,
  listFipeModels,
  listFipeYears,
  parseFipeYear,
} from '../src/services/fipeService';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('fipeService — API Parallelum FIPE', () => {
  beforeEach(() => {
    clearFipeCache();
  });

  it('interpreta ano, combustível e câmbio a partir dos dados FIPE', () => {
    expect(parseFipeYear('2022 Gasolina', '2022-1', 2026)).toBe(2022);
    expect(parseFipeYear('32000 Gasolina', '32000-1', 2026)).toBe(2026);
    expect(parseFipeYear('Zero KM', undefined, 2026)).toBe(2026);

    expect(inferFuelTypeFromFipe('Gasolina', 'Corolla XEi 2.0 Flex Aut.')).toBe(
      'flex',
    );
    expect(inferFuelTypeFromFipe('Diesel', 'Hilux SRX 2.8')).toBe('diesel');
    expect(inferFuelTypeFromFipe('Gasolina', 'BYD Dolphin EV')).toBe(
      'eletrico',
    );
    expect(inferFuelTypeFromFipe('Gasolina', 'Corolla Altis Hybrid')).toBe(
      'hibrido',
    );
    expect(inferFuelTypeFromFipe('Gasolina', 'Civic Touring 1.5 Turbo')).toBe(
      'gasolina',
    );

    expect(inferTransmissionFromModelName('Corolla XEi 2.0 CVT')).toBe('cvt');
    expect(
      inferTransmissionFromModelName('Civic Touring 1.5 Turbo 16V Aut.'),
    ).toBe('automatico');
    expect(inferTransmissionFromModelName('HB20 Comfort 1.0 Mec.')).toBe(
      'manual',
    );
    expect(inferTransmissionFromModelName('Golf Highline DSG')).toBe(
      'automatico',
    );
  });

  it('busca marcas, modelos, anos e detalhes FIPE usando cache em memória', async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/marcas')) {
        return jsonResponse([
          { codigo: '56', nome: 'Toyota' },
          { codigo: '25', nome: 'Honda' },
        ]);
      }
      if (url.endsWith('/marcas/25/modelos')) {
        return jsonResponse({
          modelos: [
            { codigo: 7900, nome: 'CIVIC Sedan Touring 1.5 Turbo 16V Aut.' },
            { codigo: 7901, nome: 'CITY Sedan EX 1.5 Flex CVT' },
          ],
        });
      }
      if (url.endsWith('/marcas/25/modelos/7900/anos')) {
        return jsonResponse([{ codigo: '2021-1', nome: '2021 Gasolina' }]);
      }
      if (url.endsWith('/marcas/25/modelos/7900/anos/2021-1')) {
        return jsonResponse({
          Marca: 'Honda',
          Modelo: 'CIVIC Sedan Touring 1.5 Turbo 16V Aut.',
          AnoModelo: 2021,
          Combustivel: 'Gasolina',
          CodigoFipe: '014093-7',
          Valor: 'R$ 154.200,00',
          MesReferencia: 'dezembro de 2026',
        });
      }
      return jsonResponse({}, 404);
    });

    const brands = await listFipeBrands(mockFetch as unknown as typeof fetch);
    expect(brands.map((b) => b.nome)).toEqual(['Honda', 'Toyota']);

    // Segunda chamada usa cache (não dispara novo fetch)
    await listFipeBrands(mockFetch as unknown as typeof fetch);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const models = await listFipeModels(
      '25',
      mockFetch as unknown as typeof fetch,
    );
    expect(models).toHaveLength(2);
    expect(models[0].nome).toContain('CITY');

    const years = await listFipeYears(
      '25',
      7900,
      mockFetch as unknown as typeof fetch,
    );
    expect(years).toEqual([{ codigo: '2021-1', nome: '2021 Gasolina' }]);

    const detail = await getFipeVehicleDetail(
      '25',
      7900,
      '2021-1',
      mockFetch as unknown as typeof fetch,
    );
    expect(detail).toMatchObject({
      brand: 'Honda',
      year: 2021,
      fuelType: 'gasolina',
      transmission: 'automatico',
      fipeCode: '014093-7',
      priceFormatted: 'R$ 154.200,00',
    });
    expect(mockFetch).toHaveBeenCalledTimes(4);
  });

  it('retorna mensagem clara quando a API FIPE falha', async () => {
    const mockFetch = vi.fn(async () => jsonResponse({}, 503));
    await expect(
      listFipeBrands(mockFetch as unknown as typeof fetch),
    ).rejects.toThrow(/Tabela FIPE indisponível/);
  });
});
