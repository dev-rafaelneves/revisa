import { describe, expect, it } from 'vitest';
import {
  buildDefaultMaintenancePlan,
  computeNextMilestoneKm,
} from '../src/domain/defaultPlanTemplate';

describe('defaultPlanTemplate — plano preventivo curado de fallback', () => {
  it('alinha corretamente o próximo marco de quilometragem ao intervalo do item', () => {
    expect(computeNextMilestoneKm(0, 10000)).toBe(10000);
    expect(computeNextMilestoneKm(45000, 10000)).toBe(50000);
    expect(computeNextMilestoneKm(50000, 10000)).toBe(60000);
    expect(computeNextMilestoneKm(49800, 10000)).toBe(50000);
    expect(computeNextMilestoneKm(45000, 20000)).toBe(60000);
  });

  it('adapta itens conforme combustível e tipo de câmbio', () => {
    const flexManual = buildDefaultMaintenancePlan({
      vehicleId: 'v1',
      currentOdometerKm: 45000,
      referenceDate: '2026-12-08',
      fuelType: 'flex',
      transmission: 'manual',
    });

    const flexManualTitles = flexManual.map((i) => i.title);
    expect(flexManualTitles).toContain('Troca de óleo e filtro do motor');
    expect(flexManualTitles).toContain('Velas de ignição');
    expect(flexManualTitles).not.toContain(
      'Fluido da transmissão automática / CVT',
    );
    expect(flexManualTitles).toContain('Renovação do Seguro');
    expect(flexManualTitles).toContain('IPVA');
    expect(flexManualTitles).toContain('Licenciamento anual (CRLV)');
    expect(flexManualTitles).toContain('Renovação da CNH');

    const flexCvt = buildDefaultMaintenancePlan({
      vehicleId: 'v2',
      currentOdometerKm: 45000,
      referenceDate: '2026-12-08',
      fuelType: 'flex',
      transmission: 'cvt',
    });
    expect(flexCvt.map((i) => i.title)).toContain(
      'Fluido da transmissão automática / CVT',
    );

    const diesel = buildDefaultMaintenancePlan({
      vehicleId: 'v3',
      currentOdometerKm: 45000,
      referenceDate: '2026-12-08',
      fuelType: 'diesel',
    });
    expect(diesel.map((i) => i.title)).not.toContain('Velas de ignição');
    expect(diesel.map((i) => i.title)).toContain(
      'Troca de óleo e filtro do motor',
    );

    const electric = buildDefaultMaintenancePlan({
      vehicleId: 'v4',
      currentOdometerKm: 12000,
      referenceDate: '2026-12-08',
      fuelType: 'eletrico',
    });
    const evTitles = electric.map((i) => i.title);
    expect(evTitles).not.toContain('Troca de óleo e filtro do motor');
    expect(evTitles).not.toContain('Filtro de combustível');
    expect(evTitles).not.toContain('Correia dentada / correia de acessórios');
    expect(evTitles).toContain('Inspeção de pastilhas e discos de freio');
    expect(evTitles).toContain('Alinhamento, balanceamento e rodízio de pneus');
  });

  it('aplica datas informadas de documentos e permite omitir documentos', () => {
    const withDocs = buildDefaultMaintenancePlan({
      vehicleId: 'v1',
      currentOdometerKm: 30000,
      referenceDate: '2026-12-08',
      documentDates: {
        seguro: '2027-04-15',
        ipva: '2027-01-25',
        licenciamento: '2027-07-31',
        cnh: '2030-05-10',
      },
    });
    const byTitle = new Map(withDocs.map((i) => [i.title, i]));
    expect(byTitle.get('Renovação do Seguro')?.nextDueDate).toBe('2027-04-15');
    expect(byTitle.get('IPVA')?.nextDueDate).toBe('2027-01-25');
    expect(byTitle.get('Licenciamento anual (CRLV)')?.nextDueDate).toBe(
      '2027-07-31',
    );
    expect(byTitle.get('Renovação da CNH')?.nextDueDate).toBe('2030-05-10');

    const onlyPreventive = buildDefaultMaintenancePlan({
      vehicleId: 'v1',
      currentOdometerKm: 30000,
      referenceDate: '2026-12-08',
      includeDocuments: false,
    });
    expect(onlyPreventive.every((i) => i.kind === 'preventive')).toBe(true);
  });
});
