import { describe, expect, it, vi } from 'vitest';

vi.mock('@medgnosis/db', () => ({ sql: vi.fn() }));
vi.mock('../../config.js', () => ({ config: { aetherisDemoArchetypes: true } }));
vi.mock('./patientCockpit.js', () => ({ loadPatientCockpitFromDb: vi.fn() }));

import {
  assemblePanelCommand,
  PANEL_MODELED_FIELDS,
  type PanelCommandInputs,
  type PanelEvaluation,
} from './panelCommand.js';

interface EvalSpec {
  id: string;
  harms?: string[];
  unlisted?: string[];
  listedIcd10?: string[];
  overduePrevention?: string[];
  leverage?: number;
  cadence?: 'today' | 'async' | 'routine';
}

function evaluation(spec: EvalSpec): PanelEvaluation {
  return {
    patient: {
      id: spec.id,
      slug: `p-${spec.id}`,
      name: `Patient ${spec.id}`,
      age: 64,
      sex: 'F',
      mrn: `MRN-${spec.id}`,
      cadence: spec.cadence ?? 'routine',
      visitLabel: 'Routine',
    },
    safetyHazards: (spec.harms ?? []).map((clusterId) => ({ clusterId, title: clusterId, owner: 'PharmD' })),
    unlistedConditions: (spec.unlisted ?? []).map((conditionId) => ({
      conditionId,
      name: conditionId,
      recommendedAction: 'Add to problem list',
    })),
    listedConditions: (spec.listedIcd10 ?? []).map((icd10) => ({ icd10 })),
    preventionItems: (spec.overduePrevention ?? []).map((id) => ({
      id,
      status: 'overdue',
      title: id,
      recommendedOrder: id,
    })),
    interventions: [],
    silentDrifts: [],
    derived: { egfrSlope: null, kdigo: null, prevent: { total10: 8, inputStatus: 'complete' } },
    leverage: {
      score: spec.leverage ?? 40,
      velocityScore: 30,
      modifiableScore: 30,
      safetyScore: 30,
    },
  } as unknown as PanelEvaluation;
}

function inputs(overrides: Partial<PanelCommandInputs> = {}): PanelCommandInputs {
  return {
    providerId: 7,
    scoped: true,
    clinicianDisplayName: 'dr-test',
    panelSize: 412,
    evaluations: [],
    archetypePatientIds: new Set(),
    todayAppointmentCount: 0,
    todayPatientIds: new Set(),
    measureCounts: [],
    queueCounts: { openLoops: 0, ampDue: 0, autoOrdersPendingCosign: 0, mtmOpen: 0, criticalAlerts: 0 },
    sweepLatencyMs: 1,
    ...overrides,
  };
}

describe('assemblePanelCommand', () => {
  it('counts harm clusters as evaluated patients, without panel-size inflation', () => {
    const panel = assemblePanelCommand(
      inputs({
        panelSize: 4000,
        evaluations: [evaluation({ id: '1', harms: ['harm-triple-whammy'] }), evaluation({ id: '2' })],
      }),
    );

    expect(panel.harmClusters.find((c) => c.id === 'harm-triple-whammy')?.count).toBe(1);
    expect(panel.kpis.openHarmsCount).toBe(1);
    expect(panel.sample.evaluatedPatients).toBe(2);
  });

  it('derives chart truth from documented vs engine-flagged conditions in the sample', () => {
    const panel = assemblePanelCommand(
      inputs({
        evaluations: [
          evaluation({ id: '1', listedIcd10: ['N18.31'] }),
          evaluation({ id: '2', unlisted: ['unlisted-ckd'] }),
        ],
      }),
    );
    const ckd = panel.chartTruthRows.find((r) => r.id === 'unlisted-ckd')!;

    expect(ckd.documentedPct).toBe(50);
    expect(ckd.inferredTruePct).toBe(100);
    expect(ckd.unlistedCount).toBe(1);
    expect(panel.kpis.chartTruthPct).toBe(50);
    expect(panel.kpis.totalUnlistedDx).toBe(1);
  });

  it('computes coverage from care-gap measures and marks sectors without a measure as no_data', () => {
    const panel = assemblePanelCommand(
      inputs({ measureCounts: [{ measure_code: 'CKD-09', open_count: 30, total_count: 100 }] }),
    );
    const sglt2 = panel.coverageSectors.find((s) => s.id === 'cov-sglt2')!;
    const crc = panel.coverageSectors.find((s) => s.id === 'cov-crc')!;

    expect(sglt2).toMatchObject({ source: 'care_gap', currentPct: 70, openGapCount: 30 });
    expect(crc).toMatchObject({ source: 'no_data', currentPct: 0, openGapCount: 0 });
    expect(panel.kpis.specificCoveragePct).toBe(70);
    expect(panel.kpis.generalCoveragePct).toBe(0);
  });

  it('reports an empty panel as zeros, not demo floors', () => {
    const panel = assemblePanelCommand(inputs({ panelSize: 0 }));

    expect(panel.provider).toMatchObject({ panelSize: 0, todayScheduledTotal: 0, todayHighLeverage: 0, asyncDeteriorators: 0 });
    expect(panel.harmClusters.every((c) => c.count === 0)).toBe(true);
    expect(panel.chartTruthRows.every((r) => r.unlistedCount === 0)).toBe(true);
    expect(panel.batchProtocols.every((p) => p.patientCount === 0 && p.eventsAverted === 0)).toBe(true);
    expect(panel.kpis.modifiableEvents10Yr).toBe(0);
  });

  it('counts high-leverage visits only among patients scheduled today', () => {
    const panel = assemblePanelCommand(
      inputs({
        todayAppointmentCount: 3,
        todayPatientIds: new Set(['1', '2']),
        evaluations: [
          evaluation({ id: '1', leverage: 90 }),
          evaluation({ id: '2', leverage: 50 }),
          evaluation({ id: '3', leverage: 95 }),
        ],
      }),
    );

    expect(panel.provider.todayScheduledTotal).toBe(3);
    expect(panel.provider.todayHighLeverage).toBe(1);
  });

  it('sizes the vaccine/CRC outreach protocol from overdue prevention items', () => {
    const panel = assemblePanelCommand(
      inputs({
        evaluations: [
          evaluation({ id: '1', overduePrevention: ['prev-pcv21'] }),
          evaluation({ id: '2', overduePrevention: ['prev-mammo'] }),
        ],
      }),
    );

    expect(panel.batchProtocols.find((p) => p.id === 'proto-rn-vaccines')?.patientCount).toBe(1);
  });

  it('declares its modeled fields and an honest data source', () => {
    const panel = assemblePanelCommand(inputs());

    expect(panel.modeledFields).toEqual([...PANEL_MODELED_FIELDS]);
    expect(panel.modeledFields).toContain('kpis.currentStars');
    expect(panel.dataSource).toBe('live_edw');
    expect(panel.legacyIntegrations.hccCapturePct).toBeNull();
  });
});
