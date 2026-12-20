/**
 * AETHERIS // Population Leverage, De-Obfuscation & Batch Delegation Engine
 * Pure deterministic panel calculations + SMART-on-FHIR R4 Batch Task Bundle generator
 */

import {
  PANEL_METADATA,
  HARM_CLUSTERS,
  PANEL_DEOBFUSCATION,
  PANEL_COVERAGE_SECTORS,
  PANEL_PATIENTS,
  BATCH_PROTOCOLS
} from '../data/population-data.js';

/**
 * Compute live Population Command simulation state given active + hover-previewed batch protocols
 */
export function computePopulationSimulation(activeProtocolIds = [], previewProtocolId = null) {
  const combined = new Set(activeProtocolIds);
  if (previewProtocolId) combined.add(previewProtocolId);

  const selected = BATCH_PROTOCOLS.filter((p) => combined.has(p.id));
  const clearedHarmIds = new Set();

  let eventsClosed = 0;
  let starsGain = 0;
  let accuracyGain = 0;
  let rafCaptured = 0;
  let totalPatientsTouched = 0;
  const sectorBoosts = {};

  for (const proto of selected) {
    eventsClosed += proto.impacts.eventsAverted;
    starsGain += proto.impacts.starsDelta;
    accuracyGain += proto.impacts.accuracyDelta;
    rafCaptured += proto.impacts.rafDelta;
    totalPatientsTouched += proto.cohortSize;
    proto.clearsHarms.forEach((h) => clearedHarmIds.add(h));
    for (const [secId, boost] of Object.entries(proto.impacts.pillarBoosts || {})) {
      sectorBoosts[secId] = (sectorBoosts[secId] || 0) + boost;
    }
  }

  const baseUnlisted = PANEL_DEOBFUSCATION.reduce((sum, d) => sum + d.unlisted, 0);
  const projAccuracy = Math.min(96.8, +(PANEL_METADATA.baselineChartAccuracyPct + accuracyGain).toFixed(1));
  const projStars = Math.min(4.9, +(PANEL_METADATA.baselineQualityStars + starsGain).toFixed(2));
  const projEventsAverted = +eventsClosed.toFixed(1);
  const remainingPreventableEvents = Math.max(4.0, +(PANEL_METADATA.baselineEventsAverted10Yr - eventsClosed).toFixed(1));
  const projRafCaptured = +Math.min(PANEL_METADATA.baselineRafPotentialDelta, rafCaptured).toFixed(2);

  // Remaining open harms
  const totalBaseHarms = HARM_CLUSTERS.reduce((s, h) => s + h.count, 0);
  const openHarmsCount = HARM_CLUSTERS.reduce((s, h) => s + (clearedHarmIds.has(h.id) ? 0 : h.count), 0);

  // Updated dual-ring sectors with simulated coverage
  const sectors = PANEL_COVERAGE_SECTORS.map((sec) => {
    const boost = sectorBoosts[sec.id] || 0;
    const simPct = Math.min(96, sec.pct + boost);
    return {
      ...sec,
      simPct,
      deltaPct: simPct - sec.pct
    };
  });

  const generalSectors = sectors.filter((s) => s.ring === 'general');
  const specificSectors = sectors.filter((s) => s.ring === 'specific');
  const avgGeneralBase = Math.round(generalSectors.reduce((s, x) => s + x.pct, 0) / generalSectors.length);
  const avgGeneralSim = Math.round(generalSectors.reduce((s, x) => s + x.simPct, 0) / generalSectors.length);
  const avgSpecificBase = Math.round(specificSectors.reduce((s, x) => s + x.pct, 0) / specificSectors.length);
  const avgSpecificSim = Math.round(specificSectors.reduce((s, x) => s + x.simPct, 0) / specificSectors.length);

  // Chart-Truth De-Obfuscation projected capture
  const deobRows = PANEL_DEOBFUSCATION.map((row) => {
    const captureRatio = combined.has('proto-chart-truth')
      ? 0.86
      : (row.linkedHarm && clearedHarmIds.has(row.linkedHarm))
        ? 0.45
        : 0;
    const recovered = Math.round(row.unlisted * captureRatio);
    return {
      ...row,
      simDocumented: row.documented + recovered,
      simUnlisted: row.unlisted - recovered
    };
  });

  return {
    hasSimulation: selected.length > 0,
    isPreviewOnly: previewProtocolId !== null && !activeProtocolIds.includes(previewProtocolId),
    selectedProtocols: selected,
    clearedHarmIds,
    metrics: {
      baseUnlisted,
      projAccuracy,
      projStars,
      projEventsAverted,
      remainingPreventableEvents,
      projRafCaptured,
      totalPatientsTouched,
      totalBaseHarms,
      openHarmsCount,
      avgGeneralBase,
      avgGeneralSim,
      avgSpecificBase,
      avgSpecificSim
    },
    sectors,
    deobRows
  };
}

/**
 * Filter panel patients by cadence ('all' | 'today' | 'async') + optional hover/pinned lens
 */
export function filterPanelPatients({ cadence = 'all', lens = null }) {
  return PANEL_PATIENTS.filter((p) => {
    if (cadence === 'today' && p.cadence !== 'today') return false;
    if (cadence === 'async' && p.cadence !== 'async') return false;

    if (!lens) return true;
    if (lens.type === 'harm') return p.harmIds.includes(lens.id);
    if (lens.type === 'deob') return p.deobIds.includes(lens.id);
    if (lens.type === 'cov') return p.covIds.includes(lens.id);
    if (lens.type === 'tier') return p.tier === lens.id;
    return true;
  }).sort((a, b) => b.leverage - a.leverage);
}

/**
 * Generate an executive Daily Huddle & Care-Team Delegation Brief
 */
export function generatePopulationHuddleBrief(activeProtocolIds, sim) {
  const protos = BATCH_PROTOCOLS.filter((p) => activeProtocolIds.includes(p.id));
  const todayUrgent = PANEL_PATIENTS.filter((p) => p.cadence === 'today' && p.leverage >= 75);
  const asyncUrgent = PANEL_PATIENTS.filter((p) => p.cadence === 'async' && p.leverage >= 80);

  const lines = [
    `AETHERIS PANEL COMMAND BRIEF // ${PANEL_METADATA.providerName}`,
    `Panel: ${PANEL_METADATA.panelSize.toLocaleString()} Empaneled Adults | Date: 2026-12-20`,
    `Clinical Leverage Projection: ${sim.metrics.projEventsAverted} Major CVD/CKD/Cancer Events Averted (10-yr) · Stars ${PANEL_METADATA.baselineQualityStars}★ → ${sim.metrics.projStars}★ · Chart Accuracy ${PANEL_METADATA.baselineChartAccuracyPct}% → ${sim.metrics.projAccuracy}%`,
    '',
    `1. TODAY'S PRE-VISIT HUDDLE — HIGHEST LEVERAGE (${todayUrgent.length} Priority Visits):`,
    ...todayUrgent.map((p) => `   • [${p.visitLabel}] ${p.name} (${p.ageSex}, Leverage ${p.leverage}) — ${p.headline} | Next: ${p.nextAction}`),
    '',
    `2. URGENT ASYNCHRONOUS DETERIORATORS — IMMEDIATE CALLBACK (${asyncUrgent.length} Escalations):`,
    ...asyncUrgent.map((p) => `   ! [${p.visitLabel}] ${p.name} (${p.ageSex}, Leverage ${p.leverage}) — ${p.headline} | Owner: ${p.owner}`),
    '',
    `3. STAGED CARE-TEAM BATCH PROTOCOLS (${protos.length} Queued for Delegation):`
  ];

  if (protos.length === 0) {
    lines.push('   - No care-team batch protocols staged yet.');
  } else {
    for (const pr of protos) {
      lines.push(`   + ${pr.title} [${pr.cohortSize} pts · ${pr.owner}] — ${pr.summary}`);
    }
  }

  return lines.join('\n');
}

/**
 * Generate a SMART-on-FHIR R4 Population Delegation Transaction Bundle (Task + CommunicationRequest)
 */
export function generatePopulationFhirBundle(activeProtocolIds) {
  const protos = BATCH_PROTOCOLS.filter((p) => activeProtocolIds.includes(p.id));
  const entries = protos.map((pr) => ({
    request: { method: 'POST', url: 'Task' },
    resource: {
      resourceType: 'Task',
      status: 'requested',
      intent: 'order',
      priority: pr.clearsHarms.length > 0 ? 'urgent' : 'routine',
      code: { text: pr.title },
      description: pr.summary,
      owner: { display: pr.owner },
      requester: { display: PANEL_METADATA.providerName },
      input: [
        { type: { text: 'Cohort Size' }, valueInteger: pr.cohortSize },
        { type: { text: 'Expected Events Averted (10Y)' }, valueDecimal: pr.impacts.eventsAverted },
        { type: { text: 'FHIR Dispatch Template' }, valueString: pr.fhirKind }
      ]
    }
  }));

  return {
    resourceType: 'Bundle',
    type: 'transaction',
    timestamp: '2026-12-20T06:30:00-05:00',
    meta: {
      tag: [{ system: 'https://aetheris.clinical/population', code: 'panel-delegation-v2' }]
    },
    panelSize: PANEL_METADATA.panelSize,
    totalDelegationTasks: entries.length,
    entry: entries
  };
}
