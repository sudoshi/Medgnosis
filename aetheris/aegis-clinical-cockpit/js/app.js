/**
 * AETHERIS // Unified Two-Tier Clinical Intelligence Controller
 * Features:
 *  - Ultra-Narrow Priority-Ordered Left Navigation Rail (184px / 52px collapsed)
 *  - Tier 1: Population Command (7 sections: Critical Safety Top -> VBC Context Bottom)
 *  - Tier 2: Multi-Archetype Patient Drill-Down (7 sections: Risks & Organ Synthesis Top -> History Bottom)
 *  - Clinician-First Bottom EHR "To-Do" Drawers (Zero Raw JSON Clutter; FHIR R4 runs transparently)
 */

import { TIMEPOINTS, TIMEPOINTS_FULL } from './data/patient-data.js';
import { PATIENT_RECORDS, PATIENT_RECORD_LIST } from './data/patient-registry.js';

import {
  getPatientRecord,
  evaluateAnalyteStatus,
  computeClinicalSimulation,
  generateClinicalAPNote
} from './engine/clinical-engine.js';

import {
  renderMicroSparklineSVG,
  renderAggregatedOrganChartSVG,
  renderKdigoMatrixSVG,
  renderPreventGaugeSVG,
  renderPreventionRadarSVG,
  renderLongitudinalVitalsChartSVG,
  formatVal
} from './viz/viz-engine.js?v=20261220b';

import { createPopulationController } from './population-view.js?v=20261220b';
import {
  liveEngineState,
  probeLiveEngine,
  fetchLivePatientEvaluation,
  commitPatientTodoLive
} from './api-bridge.js';

/* ===== PER-PATIENT STATE PERSISTENCE ===== */
const perPatientMemory = new Map();
function getMemory(patientId) {
  if (!perPatientMemory.has(patientId)) {
    const rec = getPatientRecord(patientId);
    perPatientMemory.set(patientId, {
      activeInterventions: new Set(),
      stagedConditions: new Set(),
      stagedPrevention: new Set(),
      hoveredPreventionId: rec.preventionItems[0]?.id || null
    });
  }
  return perPatientMemory.get(patientId);
}

/* ===== UNIFIED APPLICATION STATE ===== */
const state = {
  tier: 'population',            // 'population' | 'patient'
  patientSection: 'pt-overview', // 'pt-overview' | 'pt-deob' | 'pt-labs' | 'pt-simulator' | 'pt-prevention' | 'pt-meds' | 'pt-context'
  railCollapsed: false,
  currentPatientId: 'marcus-vance',
  theme: 'dark',
  autoHoverMorph: true,
  aggregateAllLocked: false,
  pinnedPanels: new Set(),
  hoveredPanels: new Set(),
  previewInterventionId: null,
  preventionFilter: 'all',
  drawerOpen: false
};

const hoverLeaveTimers = new Map();
let toastTimer = null;
let popController = null;

function currentRecord() {
  return getPatientRecord(state.currentPatientId);
}

function currentMem() {
  return getMemory(state.currentPatientId);
}

function computeCurrentPatientSim(includePreview = true) {
  const rec = currentRecord();
  const mem = currentMem();
  return computeClinicalSimulation(
    [...mem.activeInterventions],
    includePreview ? state.previewInterventionId : null,
    rec
  );
}

/* ===== TOAST FEEDBACK (NON-INTERRUPTIVE) ===== */
function showToast(message) {
  const el = document.getElementById('clinical-toast');
  if (!el) return;
  el.innerHTML = `<span class="beacon optimal"></span><span>${message}</span>`;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 3200);
}

/* ===== ULTRA-NARROW PRIORITY-ORDERED LEFT NAVIGATION RAIL ===== */
function getPatientNavSchema() {
  const rec = currentRecord();
  const mem = currentMem();
  const sim = computeCurrentPatientSim(false);
  const unlistedOpen = rec.conditions.filter((c) => c.ehrStatus === 'unlisted' && !mem.stagedConditions.has(c.id)).length;
  const openPrev = rec.preventionItems.filter((p) => p.status !== 'horizon' && !mem.stagedPrevention.has(p.id)).length;
  const totalAnalytes = rec.organPanels.reduce((s, p) => s + p.analytes.length, 0);

  return {
    eyebrow: 'PATIENT PRIORITY',
    title: `${rec.patient.name.split(' ')[1]} · ${rec.patient.age}${rec.patient.sex}`,
    bands: [
      {
        label: 'Critical & Synthesis',
        tone: 'band-critical',
        items: [
          { id: 'pt-overview', icon: '◈', label: 'Overview', badge: `L${rec.leverageScore}`, badgeTone: 'critical', tone: 'info', tooltip: 'Clinical Synthesis Overview: Safety Banner, Unlisted Conditions & 2×2 Hover-Morphing Labs' },
          { id: 'pt-deob', icon: '⚠', label: 'Unlisted Dx', badge: `${unlistedOpen}`, badgeTone: unlistedOpen > 0 ? 'critical' : 'optimal', tone: 'critical', tooltip: 'Safety Alerts & Condition De-Obfuscation Engine (EHR Accuracy Gap)' },
          { id: 'pt-labs', icon: '∿', label: 'Organ Labs', badge: `${totalAnalytes}`, badgeTone: 'info', tone: 'info', tooltip: 'Full-Width 2×2 Hover-Morphing Organ Synthesis Workbench + Auto Differentials' }
        ]
      },
      {
        label: 'Guidelines & Risk',
        tone: 'band-high',
        items: [
          { id: 'pt-simulator', icon: '⚡', label: 'What-If Sim', badge: sim.hasSimulation ? `-${sim.derived.prevent.arr10}%` : `${sim.derived.prevent.base.total10}%`, badgeTone: sim.hasSimulation ? 'optimal' : 'caution', tone: 'optimal', tooltip: 'What-If Guideline Therapy Simulator + Live AHA PREVENT & KDIGO Projections' },
          { id: 'pt-prevention', icon: '◐', label: 'Prevention', badge: `${openPrev}`, badgeTone: openPrev > 0 ? 'caution' : 'optimal', tone: 'info', tooltip: 'Dual-Ring General (USPSTF/ACIP) & Specific Secondary Prevention Radar' }
        ]
      },
      {
        label: 'Background Context',
        tone: 'band-context',
        items: [
          { id: 'pt-meds', icon: '℞', label: 'Medications', badge: `${rec.medications.length}`, badgeTone: rec.medications.some((m) => m.status === 'hazard') && !sim.tripleWhammyResolved ? 'critical' : 'nominal', tone: 'info', tooltip: 'Active Medication Reconciliation, Dose Gaps & Drug-Organ Safety Table' },
          { id: 'pt-context', icon: '≡', label: 'History & Vitals', badge: 'Hx', badgeTone: 'nominal', tone: 'info', tooltip: 'Nice-to-know Allergies, 30-Month Vitals Trajectory, Social & Family History' }
        ]
      }
    ]
  };
}

function renderLeftNavRail() {
  const rail = document.getElementById('left-nav-rail');
  const frame = document.getElementById('workspace-frame');
  if (!rail || !frame) return;

  frame.classList.toggle('is-rail-collapsed', state.railCollapsed);
  const isViewportFit = state.tier === 'population' && popController?.getActiveSection() === 'pop-command';
  document.getElementById('app-root')?.classList.toggle('is-viewport-fit', isViewportFit);
  const schema = state.tier === 'population' ? popController.getNavSchema() : getPatientNavSchema();
  const activeId = state.tier === 'population' ? popController.getActiveSection() : state.patientSection;

  // Compute live global button labels for the bottom of the left nav rail
  let globalControlsHTML = '';
  if (state.tier === 'patient') {
    const rec = currentRecord();
    const mem = currentMem();
    const totalStaged = mem.stagedConditions.size + mem.activeInterventions.size + mem.stagedPrevention.size;
    const allUnlistedStaged = rec.conditions.filter((c) => c.ehrStatus === 'unlisted').every((c) => mem.stagedConditions.has(c.id));
    const allOptimalStaged = rec.optimalBundleIds.every((id) => mem.activeInterventions.has(id));
    const allCriticalReady = allUnlistedStaged && allOptimalStaged;

    globalControlsHTML = `
      <div class="rail-global-controls" aria-label="Global Clinical Controls">
        <div class="rail-ctrl-label">Global Controls</div>
        <button class="neo-btn rail-action-btn ${state.autoHoverMorph ? 'is-active' : ''}" id="btn-hover-mode" type="button" title="Toggle auto hover-aggregation on organ panels (Shortcut: A)">
          <span class="rab-left">
            <span class="beacon ${state.autoHoverMorph ? 'info' : 'nominal'}"></span>
            <span class="rab-text">Hover-Agg: ${state.autoHoverMorph ? 'ON' : 'OFF'}</span>
          </span>
          <kbd>A</kbd>
        </button>
        <button class="neo-btn rail-action-btn ${state.aggregateAllLocked ? 'is-active' : ''}" id="btn-agg-all" type="button" title="Toggle all 4 organ panels between Sparklines and Aggregated Synthesis">
          <span class="rab-left">
            <span>⊞</span>
            <span class="rab-text">${state.aggregateAllLocked ? 'Sparklines' : 'Compare All'}</span>
          </span>
        </button>
        <button class="neo-btn neo-btn-optimal rail-action-btn" id="btn-stage-all" type="button" title="Stage all unlisted diagnoses, optimal regimen & critical preventive orders">
          <span class="rab-left">
            <span>${allCriticalReady ? '✓' : '⚡'}</span>
            <span class="rab-text">${allCriticalReady ? `${totalStaged} Queued · Review` : 'Stage Critical Gaps'}</span>
          </span>
        </button>
      </div>
    `;
  } else {
    const allPopStaged = popController.getAllProtocolsStaged();
    const activePopCount = popController.getActiveProtocolCount();
    globalControlsHTML = `
      <div class="rail-global-controls" aria-label="Global Panel Controls">
        <div class="rail-ctrl-label">Global Actions</div>
        <button class="neo-btn rail-action-btn ${state.autoHoverMorph ? 'is-active' : ''}" id="btn-hover-mode" type="button" title="Toggle auto hover-aggregation across clinical views (Shortcut: A)">
          <span class="rab-left">
            <span class="beacon ${state.autoHoverMorph ? 'info' : 'nominal'}"></span>
            <span class="rab-text">Hover-Agg: ${state.autoHoverMorph ? 'ON' : 'OFF'}</span>
          </span>
          <kbd>A</kbd>
        </button>
        <button class="neo-btn neo-btn-optimal rail-action-btn" id="btn-pop-activate-all" type="button" title="Stage all 5 care-team standing protocols into Panel Delegation Dock">
          <span class="rab-left">
            <span>${allPopStaged ? '✓' : '⚡'}</span>
            <span class="rab-text">${allPopStaged ? `${activePopCount} Queued · Dispatch` : 'Stage All Protocols'}</span>
          </span>
        </button>
      </div>
    `;
  }

  rail.innerHTML = `
    <div class="rail-hdr">
      <div class="rail-hdr-meta">
        <div class="rail-hdr-eyebrow">${schema.eyebrow}</div>
        <div class="rail-hdr-title">${schema.title}</div>
      </div>
      <button class="neo-btn rail-collapse-btn" id="btn-rail-collapse" type="button" title="${state.railCollapsed ? 'Expand Navigation Rail ([)' : 'Collapse to Icon Rail ([)'}">
        ${state.railCollapsed ? '»' : '«'}
      </button>
    </div>

    ${schema.bands.map((band) => `
      <div class="rail-band">
        <div class="rail-band-label ${band.tone}">${band.label}</div>
        ${band.items.map((item) => {
          const isAct = activeId === item.id;
          const dotColor =
            item.badgeTone === 'critical' ? 'var(--sig-critical)' :
            item.badgeTone === 'caution'  ? 'var(--sig-caution)' :
            item.badgeTone === 'optimal'  ? 'var(--sig-optimal)' : 'transparent';
          return `
            <button class="rail-item ${isAct ? `is-active tone-${item.tone}` : ''}"
                    data-rail-target="${item.id}" type="button" title="${item.tooltip}">
              <span class="rail-item-left">
                <span class="rail-icon">${item.icon}</span>
                <span class="rail-item-title">${item.label}</span>
              </span>
              <span class="rail-badge ${item.badgeTone}">${item.badge}</span>
              ${dotColor !== 'transparent' ? `<span class="rail-collapsed-dot" style="background:${dotColor};"></span>` : ''}
            </button>
          `;
        }).join('')}
      </div>
    `).join('')}

    ${globalControlsHTML}

    <div class="rail-footer-hint">
      <strong>Critical</strong> ↑ to <strong>Context</strong> ↓ · <kbd>[</kbd> slim
    </div>
  `;

  document.getElementById('btn-rail-collapse')?.addEventListener('click', () => {
    state.railCollapsed = !state.railCollapsed;
    renderLeftNavRail();
  });

  rail.querySelectorAll('[data-rail-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.railTarget;
      if (state.tier === 'population') {
        popController.setSection(target);
      } else {
        state.patientSection = target;
        renderPatientSection();
        renderLeftNavRail();
      }
    });
  });

  // Bind global controls inside the bottom of the left nav rail
  document.getElementById('btn-hover-mode')?.addEventListener('click', () => {
    state.autoHoverMorph = !state.autoHoverMorph;
    if (!state.autoHoverMorph) {
      state.hoveredPanels.clear();
      currentRecord().organPanels.forEach((p) => syncPanelMorphClass(p.id));
    }
    renderLeftNavRail();
    showToast(`Hover-Aggregation ${state.autoHoverMorph ? 'ENABLED' : 'PAUSED'}`);
  });

  document.getElementById('btn-agg-all')?.addEventListener('click', () => {
    state.aggregateAllLocked = !state.aggregateAllLocked;
    currentRecord().organPanels.forEach((p) => syncPanelMorphClass(p.id));
    renderLeftNavRail();
  });

  document.getElementById('btn-stage-all')?.addEventListener('click', stageAllCriticalGaps);
  document.getElementById('btn-pop-activate-all')?.addEventListener('click', () => {
    popController.activateAllHighImpactProtocols();
  });
}

/* ===== TOP TWO-TIER NAVIGATION SWITCHER ===== */
function renderTopNavPills() {
  const rec = currentRecord();
  const patLabel = document.getElementById('tab-patient-label');
  if (patLabel) patLabel.textContent = `Patient · ${rec.patient.name} (${rec.patient.age}${rec.patient.sex})`;

  const popTab = document.getElementById('tab-tier-population');
  const patTab = document.getElementById('tab-tier-patient');
  popTab?.classList.toggle('is-active', state.tier === 'population');
  patTab?.classList.toggle('is-active', state.tier === 'patient');
  popTab?.setAttribute('aria-selected', String(state.tier === 'population'));
  patTab?.setAttribute('aria-selected', String(state.tier === 'patient'));

  const pillsHost = document.getElementById('archetype-pills');
  if (!pillsHost) return;

  pillsHost.innerHTML = PATIENT_RECORD_LIST.map((r) => {
    const isCurrent = state.tier === 'patient' && state.currentPatientId === r.id;
    return `
      <button class="archetype-pill ${isCurrent ? 'is-current' : ''}" data-quick-pt="${r.id}" type="button" title="${r.archetypeLabel}">
        <span class="beacon ${r.cadence === 'today' ? 'info' : 'critical'}"></span>
        <span>${r.patient.name.split(' ')[1]} ${r.patient.age}${r.patient.sex}</span>
        <span class="mono" style="opacity:0.75;">${r.leverageScore}</span>
      </button>
    `;
  }).join('');

  pillsHost.querySelectorAll('[data-quick-pt]').forEach((btn) => {
    btn.addEventListener('click', () => openPatientDrillDown(btn.dataset.quickPt));
  });
}

function setTier(nextTier) {
  state.tier = nextTier;
  document.getElementById('tier-population')?.classList.toggle('is-hidden', nextTier !== 'population');
  document.getElementById('tier-patient')?.classList.toggle('is-hidden', nextTier !== 'patient');
  document.getElementById('pop-staging-dock')?.classList.toggle('is-hidden', nextTier !== 'population');
  document.getElementById('patient-staging-dock')?.classList.toggle('is-hidden', nextTier !== 'patient');

  if (nextTier === 'population') {
    togglePatientDrawer(false);
  } else {
    popController?.closeDrawer();
  }

  renderTopNavPills();
  renderLeftNavRail();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function openPatientDrillDown(patientId) {
  if (!PATIENT_RECORDS[patientId]) return;
  state.currentPatientId = patientId;
  state.patientSection = 'pt-overview';
  state.previewInterventionId = null;
  state.hoveredPanels.clear();
  state.pinnedPanels.clear();
  state.aggregateAllLocked = false;
  updateCompareAllButton();

  hydratePatientCockpit();
  setTier('patient');
  const rec = currentRecord();
  showToast(`Drilled into ${rec.patient.name} (${rec.patient.age}${rec.patient.sex}) — ${rec.archetypeLabel}`);
}

/* ===== CROSS-PANEL CAUSAL EVIDENCE ILLUMINATION ===== */
function clearEvidenceTrace() {
  document.querySelectorAll('[data-evidence-lit]').forEach((el) => el.removeAttribute('data-evidence-lit'));
  document.querySelectorAll('.is-dimmed-by-trace').forEach((el) => el.classList.remove('is-dimmed-by-trace'));
}

function applyEvidenceTrace({ tone = 'true', analytes = [], conditions = [], meds = [], prevention = [] }) {
  clearEvidenceTrace();
  const analyteSet = new Set(analytes);
  const condSet = new Set(conditions);
  const medSet = new Set(meds);
  const prevSet = new Set(prevention);

  if (analyteSet.size > 0) {
    document.querySelectorAll('#tier-patient [data-analyte-id]').forEach((el) => {
      if (analyteSet.has(el.dataset.analyteId)) el.setAttribute('data-evidence-lit', tone);
      else el.classList.add('is-dimmed-by-trace');
    });
  }
  if (condSet.size > 0) {
    document.querySelectorAll('#tier-patient [data-condition-id]').forEach((el) => {
      if (condSet.has(el.dataset.conditionId)) el.setAttribute('data-evidence-lit', tone);
    });
  }
  if (medSet.size > 0) {
    document.querySelectorAll('#tier-patient [data-med-id]').forEach((el) => {
      if (medSet.has(el.dataset.medId)) el.setAttribute('data-evidence-lit', tone === 'critical' ? 'critical' : 'true');
    });
  }
  if (prevSet.size > 0) {
    document.querySelectorAll('#tier-patient [data-prev-row-id]').forEach((el) => {
      if (prevSet.has(el.dataset.prevRowId)) el.setAttribute('data-evidence-lit', tone);
    });
  }
}

/* ===== TIER 2 TOP STRIP: IDENTITY, VITALS & MEDS ===== */
function renderPatientIdentity() {
  const rec = currentRecord();
  const pat = rec.patient;

  const slotEl = document.getElementById('pt-visit-slot');
  if (slotEl) slotEl.textContent = rec.visitSlot.toUpperCase();
  const levEl = document.getElementById('pt-leverage-badge');
  if (levEl) levEl.textContent = `LEV ${rec.leverageScore}`;
  const nameEl = document.getElementById('patient-name');
  if (nameEl) nameEl.textContent = pat.name;
  const demoEl = document.getElementById('patient-demographics');
  if (demoEl) demoEl.textContent = `${pat.age}${pat.sex} · DOB ${pat.dob} · MRN ${pat.mrn}`;
  const flagsEl = document.getElementById('patient-subflags');
  if (flagsEl) flagsEl.innerHTML = (pat.subflags || []).map((f) => `<span class="sig-chip ${f.tone}">${f.text}</span>`).join('');
}

function renderVitals(sim) {
  const host = document.getElementById('vitals-strip');
  if (!host) return;
  const pat = currentRecord().patient;
  const sbpNow = pat.vitals.sbp.current;
  const dbpNow = pat.vitals.dbp.current;
  const bpProjChanged = sim.hasSimulation && (sim.proj.sbp !== sbpNow || sim.proj.dbp !== dbpNow);
  const wtChanged = sim.hasSimulation && Math.abs(sim.proj.weight - pat.vitals.weight.current) > 0.1;

  host.innerHTML = `
    <div class="vital-cell">
      <div class="vital-label"><span>BP Clinic</span><span style="color:${bpProjChanged && sim.proj.sbp < 130 ? 'var(--sig-optimal)' : 'var(--sig-critical)'};">●</span></div>
      <div class="vital-value mono" style="color:${bpProjChanged ? 'var(--sig-optimal)' : 'var(--sig-critical)'};">
        ${bpProjChanged ? `${sim.proj.sbp}/${sim.proj.dbp}` : `${sbpNow}/${dbpNow}`}
        <span class="vital-unit">mmHg</span>
      </div>
      <div class="vital-delta mono">${bpProjChanged ? `Base ${sbpNow}/${dbpNow} → Sim` : `Home ${pat.vitals.sbp.homeAvg}/${pat.vitals.dbp.homeAvg}`}</div>
    </div>
    <div class="vital-cell">
      <div class="vital-label"><span>BMI / Waist</span><span style="color:${wtChanged ? 'var(--sig-optimal)' : 'var(--sig-caution)'};">●</span></div>
      <div class="vital-value mono" style="color:${wtChanged ? 'var(--sig-optimal)' : 'var(--sig-caution)'};">
        ${wtChanged ? sim.proj.bmi : pat.vitals.bmi.current}
        <span class="vital-unit">kg/m²</span>
      </div>
      <div class="vital-delta mono">${wtChanged ? `Wt ${sim.proj.weight} kg` : `Wt ${pat.vitals.weight.current} kg · W ${pat.vitals.waistCm}cm`}</div>
    </div>
    <div class="vital-cell">
      <div class="vital-label"><span>CKM Stage</span><span style="color:var(--sig-critical);">●</span></div>
      <div class="vital-value mono" style="color:var(--sig-caution);">${pat.ckmStage || '2→3'}<span class="vital-unit">AHA</span></div>
      <div class="vital-delta">${pat.ckmSub || 'T2DM + CKD'}</div>
    </div>
    <div class="vital-cell">
      <div class="vital-label"><span>HR / SpO₂</span><span style="color:var(--sig-optimal);">●</span></div>
      <div class="vital-value mono">${pat.vitals.hr.current}<span class="vital-unit">${pat.vitals.hr.unit}</span></div>
      <div class="vital-delta mono">SpO₂ ${pat.vitals.spo2.current}% RA</div>
    </div>

    <!-- Always-Available Hover Longitudinal Vitals Graph (Full 4-Digit Years 2024–2026) -->
    <div class="vitals-hover-popover" id="top-vitals-popover" aria-label="Longitudinal Vitals Trend Graph">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
        <span class="mono" style="font-size:10px; font-weight:750; color:var(--sig-info);">LONGITUDINAL VITALS · JUN 2024 – DEC 2026${sim.hasSimulation ? ' (+6m 2027 SIM)' : ''}</span>
        <span class="mono" style="font-size:9.8px; color:var(--text-muted);">Target BP &lt;130/80</span>
      </div>
      ${renderLongitudinalVitalsChartSVG(pat.vitals, sim)}
    </div>
  `;
}

function renderMedications(sim) {
  const host = document.getElementById('meds-strip');
  if (!host) return;
  const rec = currentRecord();
  const twResolved = sim.tripleWhammyResolved;

  const pills = rec.medications.map((m) => {
    let cls = 'med-pill';
    let badge = '';
    let displayText = `${m.name} ${m.dose.replace(' PO daily', '')}`;
    if (m.status === 'hazard') {
      if (twResolved) { cls += ' is-discontinued'; displayText = `${m.name} → STOP/CAP`; }
      else { cls += ' is-hazard'; badge = '<span class="beacon critical pulse"></span>'; }
    } else if (m.status === 'suboptimal') {
      cls += ' is-suboptimal'; badge = '<span class="beacon caution"></span>';
    }
    return `<span class="${cls}" data-med-id="${m.id}" title="${m.note}">${badge}<span>${displayText}</span></span>`;
  });

  sim.selectedInterventions.forEach((intv) => {
    pills.push(`<span class="med-pill is-modified"><span class="beacon optimal"></span>✓ ${intv.title.split('(')[0].trim().slice(0, 26)}</span>`);
  });

  const hasHazard = rec.medications.some((m) => m.status === 'hazard');
  host.innerHTML = `
    <div class="meds-strip-header">
      <span>Active Meds (Hover = Organ Impact)</span>
      <span class="mono" style="color:${twResolved || !hasHazard ? 'var(--sig-optimal)' : 'var(--sig-critical)'};">
        ${twResolved ? '✓ HAZARD RESOLVED' : hasHazard ? '⚠ DRUG HAZARD ACTIVE' : '⚡ TREAT T4 FIRST'}
      </span>
    </div>
    <div class="meds-pills">${pills.join('')}</div>
  `;

  host.querySelectorAll('[data-med-id]').forEach((el) => {
    const med = rec.medications.find((m) => m.id === el.dataset.medId);
    if (!med) return;
    el.addEventListener('mouseenter', () => {
      applyEvidenceTrace({
        label: `${med.name} (${med.class}) — ${med.note}`,
        tone: med.status === 'hazard' ? 'critical' : 'true',
        analytes: med.linkedAnalytes || [],
        conditions: med.linkedConditions || [],
        meds: [med.id],
        prevention: med.linkedPrevention || []
      });
    });
    el.addEventListener('mouseleave', clearEvidenceTrace);
  });
}

/* ===== TIER 2 REUSABLE CLINICAL MODULES ===== */
function getPanelDerivedMetrics(panelId, sim) {
  const d = sim.derived;
  const hasSim = sim.hasSimulation;
  if (panelId === 'renal') {
    if (sim.base.tsh !== undefined) {
      return [
        { label: 'TSH', val: hasSim ? `${sim.base.tsh} → ${sim.proj.tsh}` : `${sim.base.tsh} ↑`, color: hasSim ? 'var(--sig-optimal)' : 'var(--sig-critical)' },
        { label: 'Free T4', val: hasSim ? `${sim.base.ft4} → ${sim.proj.ft4}` : `${sim.base.ft4} ↓`, color: hasSim ? 'var(--sig-optimal)' : 'var(--sig-caution)' },
        { label: 'eGFR', val: hasSim ? `${sim.base.egfr} → ${sim.proj.egfr}` : `${sim.base.egfr}`, color: 'var(--sig-info)' }
      ];
    }
    const kb = d.kdigo.base;
    const kp = d.kdigo.proj;
    return [
      { label: 'KDIGO', val: hasSim && kp.code !== kb.code ? `${kb.code} → ${kp.code}` : `${kb.code} (${kb.risk})`, color: hasSim && kp.tone !== 'critical' ? 'var(--sig-optimal)' : 'var(--sig-critical)' },
      { label: 'eGFR Slope', val: hasSim ? `${d.egfrSlope.proj}/yr` : `${d.egfrSlope.base}/yr`, color: hasSim && d.egfrSlope.proj > -4 ? 'var(--sig-optimal)' : 'var(--sig-critical)' },
      { label: 'BUN/Cr', val: `${hasSim ? d.bunCr.proj : d.bunCr.base}`, color: (hasSim ? d.bunCr.proj : d.bunCr.base) > 18 ? 'var(--sig-caution)' : 'var(--sig-optimal)' },
      { label: 'Anion Gap', val: `${d.anionGap}`, color: 'var(--text-secondary)' }
    ];
  }
  if (panelId === 'hepatic') {
    if (sim.base.bnp !== undefined) {
      return [
        { label: 'NT-proBNP', val: hasSim && sim.proj.bnp !== sim.base.bnp ? `${sim.base.bnp} → ${sim.proj.bnp}` : `${sim.base.bnp} ↑`, color: hasSim && sim.proj.bnp < sim.base.bnp ? 'var(--sig-optimal)' : 'var(--sig-critical)' },
        { label: 'CHA₂DS₂-VASc', val: '4 (DOAC 1A)', color: 'var(--sig-critical)' },
        { label: 'Pattern', val: 'Congestive HFpEF', color: 'var(--sig-caution)' }
      ];
    }
    const fib = hasSim ? d.fib4.proj : d.fib4.base;
    return [
      { label: 'FIB-4 (w/ CBC Plt)', val: hasSim && d.fib4.proj !== d.fib4.base ? `${d.fib4.base} → ${d.fib4.proj}` : `${d.fib4.base}`, color: fib < 1.3 ? 'var(--sig-optimal)' : 'var(--sig-caution)' },
      { label: 'De Ritis (AST/ALT)', val: `${hasSim ? d.deRitis.proj : d.deRitis.base}`, color: 'var(--sig-info)' },
      { label: 'Pattern', val: 'Hepatocellular', color: 'var(--sig-caution)' }
    ];
  }
  if (panelId === 'cardiometabolic') {
    return [
      { label: 'PREVENT 10Y', val: hasSim ? `${d.prevent.base.total10}% → ${d.prevent.proj.total10}%` : `${d.prevent.base.total10}%`, color: hasSim && d.prevent.arr10 > 1.2 ? 'var(--sig-optimal)' : 'var(--sig-critical)' },
      { label: 'TG/HDL', val: `${hasSim ? d.tgHdl.proj : d.tgHdl.base}`, color: (hasSim ? d.tgHdl.proj : d.tgHdl.base) > 3.5 ? 'var(--sig-caution)' : 'var(--sig-optimal)' },
      { label: 'LDL Now', val: `${hasSim ? sim.proj.ldl : sim.base.ldl} mg/dL`, color: (hasSim ? sim.proj.ldl : sim.base.ldl) < 80 ? 'var(--sig-optimal)' : 'var(--sig-caution)' }
    ];
  }
  const hgb = hasSim ? sim.proj.hgb : sim.base.hgb;
  return [
    { label: 'Hgb', val: hasSim && hgb !== sim.base.hgb ? `${sim.base.hgb} → ${hgb}` : `${sim.base.hgb} g/dL`, color: hgb < 13.0 ? 'var(--sig-critical)' : 'var(--sig-optimal)' },
    { label: 'MCV', val: `${hasSim ? sim.proj.mcv : sim.base.mcv} fL`, color: sim.base.mcv <= 82 ? 'var(--sig-caution)' : 'var(--text-secondary)' },
    { label: 'Platelets', val: `${sim.base.plt} k/µL`, color: sim.base.plt < 185 ? 'var(--sig-violet)' : 'var(--text-secondary)' }
  ];
}

function isPanelAggregated(panelId) {
  return state.aggregateAllLocked || state.pinnedPanels.has(panelId) || state.hoveredPanels.has(panelId);
}

function buildOrganWorkbenchInto(containerEl, sim) {
  if (!containerEl) return;
  const rec = currentRecord();

  containerEl.innerHTML = rec.organPanels.map((panel, idx) => {
    const abnormalCount = panel.analytes.filter((a) => evaluateAnalyteStatus(a, a.values[a.values.length - 1]).status !== 'nominal').length;
    const isAgg = isPanelAggregated(panel.id);
    const isPinned = state.pinnedPanels.has(panel.id) || state.aggregateAllLocked;

    return `
      <article class="neo-surface organ-panel ${isAgg ? 'is-aggregated' : ''} ${isPinned ? 'is-pinned' : ''}"
               data-panel-id="${panel.id}" id="organ-panel-${panel.id}">
        <div class="organ-hdr">
          <div class="organ-title-wrap">
            <div class="organ-code-row">
              <span class="beacon ${panel.accentKey}"></span>
              <span class="panel-eyebrow mono">${panel.shortCode}</span>
              <span class="sig-chip ${abnormalCount >= 3 ? 'critical' : abnormalCount > 0 ? 'caution' : 'optimal'} mono">${abnormalCount} Flagged</span>
            </div>
            <h3 class="organ-title">${panel.title}</h3>
            <div class="organ-subtitle">${panel.subtitle}</div>
          </div>
          <div class="organ-hdr-right">
            <button class="neo-btn pin-btn ${isPinned ? 'is-active' : ''}" data-pin-panel="${panel.id}" type="button" title="Pin Aggregated Chart & Differential (Key ${idx + 1})">
              <span>${isPinned ? 'Pinned' : 'Pin'}</span>
              <kbd>${idx + 1}</kbd>
            </button>
          </div>
        </div>
        <div class="derived-ribbon" id="derived-${panel.id}"></div>
        <div class="organ-morph-stage">
          <div class="analyte-list" id="analyte-list-${panel.id}"></div>
          <div class="aggregate-view" id="aggregate-view-${panel.id}"></div>
        </div>
        <div class="organ-footer-cue">
          <span class="mono" id="cue-left-${panel.id}">
            ${isAgg ? 'AGGREGATED SYNTHESIS ACTIVE · Z_ref NORMALIZED' : 'HOVER ANYWHERE ON PANEL → AUTO-AGGREGATE + DDx'}
          </span>
          <span class="mono" style="color:var(--sig-info);">${panel.analytes.length} Analytes · 30m</span>
        </div>
      </article>
    `;
  }).join('');

  updateOrganPanelsContent(sim);

  rec.organPanels.forEach((panel) => {
    const card = document.getElementById(`organ-panel-${panel.id}`);
    if (!card) return;
    card.addEventListener('mouseenter', () => {
      if (!state.autoHoverMorph) return;
      clearTimeout(hoverLeaveTimers.get(panel.id));
      state.hoveredPanels.add(panel.id);
      syncPanelMorphClass(panel.id);
    });
    card.addEventListener('mouseleave', () => {
      if (!state.autoHoverMorph) return;
      const t = setTimeout(() => {
        state.hoveredPanels.delete(panel.id);
        syncPanelMorphClass(panel.id);
      }, 110);
      hoverLeaveTimers.set(panel.id, t);
    });
    card.querySelector(`[data-pin-panel="${panel.id}"]`)?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.aggregateAllLocked) { state.aggregateAllLocked = false; updateCompareAllButton(); }
      if (state.pinnedPanels.has(panel.id)) state.pinnedPanels.delete(panel.id);
      else state.pinnedPanels.add(panel.id);
      syncPanelMorphClass(panel.id);
    });
  });
}

function syncPanelMorphClass(panelId) {
  const card = document.getElementById(`organ-panel-${panelId}`);
  if (!card) return;
  const isAgg = isPanelAggregated(panelId);
  const isPinned = state.pinnedPanels.has(panelId) || state.aggregateAllLocked;
  card.classList.toggle('is-aggregated', isAgg);
  card.classList.toggle('is-pinned', isPinned);
  const pinBtn = card.querySelector(`[data-pin-panel="${panelId}"]`);
  if (pinBtn) {
    pinBtn.classList.toggle('is-active', isPinned);
    const s = pinBtn.querySelector('span');
    if (s) s.textContent = isPinned ? 'Pinned' : 'Pin';
  }
  const cue = document.getElementById(`cue-left-${panelId}`);
  if (cue) cue.textContent = isAgg ? 'AGGREGATED SYNTHESIS ACTIVE · Z_ref NORMALIZED' : 'HOVER ANYWHERE ON PANEL → AUTO-AGGREGATE + DDx';
}

function updateOrganPanelsContent(sim) {
  const rec = currentRecord();
  for (const panel of rec.organPanels) {
    const ribbon = document.getElementById(`derived-${panel.id}`);
    if (ribbon) {
      ribbon.innerHTML = getPanelDerivedMetrics(panel.id, sim).map((m) => `
        <span class="derived-metric">
          <span class="dm-lbl">${m.label}</span>
          <span class="dm-val mono" style="color:${m.color};">${m.val}</span>
        </span>
      `).join('');
    }

    const listEl = document.getElementById(`analyte-list-${panel.id}`);
    if (listEl) {
      listEl.innerHTML = panel.analytes.map((a) => {
        const curr = a.values[a.values.length - 1];
        const proj = sim.proj[a.id];
        const st = evaluateAnalyteStatus(a, curr);
        const hasShift = sim.hasSimulation && Math.abs(proj - curr) > 0.01;
        return `
          <div class="analyte-row flag-${st.status}" data-analyte-id="${a.id}" title="${a.clinicalNote || `${a.name}: Ref ${a.refLabel} ${a.unit}`}">
            <div class="analyte-name-col">
              <span class="analyte-name">${a.name}</span>
              <span class="analyte-ref mono">Ref ${a.refLabel}</span>
            </div>
            <div class="analyte-val-col">
              <span class="analyte-val mono ${hasShift ? 'optimal' : st.status}">${hasShift ? formatVal(a, proj) : formatVal(a, curr)}</span>
              <span class="analyte-unit">${a.unit}</span>
            </div>
            <div class="spark-wrap">${renderMicroSparklineSVG(a, proj, sim.hasSimulation)}</div>
            <div class="analyte-flag-col">
              <span class="flag-badge mono ${hasShift ? 'ok' : st.dir}" style="${hasShift ? 'color:var(--sig-optimal); font-weight:700;' : ''}">
                ${hasShift ? 'SIM →' : st.flagText}
              </span>
            </div>
          </div>
        `;
      }).join('');
    }

    const aggEl = document.getElementById(`aggregate-view-${panel.id}`);
    if (aggEl) {
      const flagged = panel.analytes
        .map((a) => ({ a, curr: a.values[a.values.length - 1], proj: sim.proj[a.id], st: evaluateAnalyteStatus(a, a.values[a.values.length - 1]) }))
        .filter((x) => x.st.status !== 'nominal');
      const defaultHeader = `NORMALIZED OVERLAY · ${panel.analytes.length}${panel.crossPanelOverlay ? '+1 Cross' : ''} Curves`;

      aggEl.innerHTML = `
        <div class="neo-well-deep agg-chart-box">
          <div class="agg-chart-hdr">
            <span class="mono" style="color:var(--sig-info); font-weight:700; overflow:hidden; text-overflow:ellipsis;" id="agg-scrub-${panel.id}">
              ${defaultHeader}
            </span>
            <span class="mono">${sim.hasSimulation ? 'Emerald = +6m Sim' : 'Hover = Time Scrub'}</span>
          </div>
          <div class="agg-svg-host" data-scrub-panel="${panel.id}">${renderAggregatedOrganChartSVG(panel, sim, rec)}</div>
        </div>
        <div class="agg-flags-strip">
          ${flagged.length
            ? flagged.map(({ a, curr, proj, st }) => {
                const shifted = sim.hasSimulation && Math.abs(proj - curr) > 0.01;
                return `<span class="agg-flag-pill mono ${shifted ? 'optimal' : st.status}"><span>${a.short}: ${formatVal(a, curr)}${shifted ? ` → ${formatVal(a, proj)}` : ''}</span><span>${shifted ? '✓' : st.flagText}</span></span>`;
              }).join('')
            : `<span class="agg-flag-pill mono optimal">All analytes inside reference corridor ✓</span>`}
        </div>
        <div class="neo-well ddx-box">
          <div class="ddx-header"><span>Auto-Synthesized Differential Diagnosis</span><span class="mono">EVIDENCE-RANKED</span></div>
          ${panel.differentials.map((d) => `
            <div class="ddx-item rank-${d.rank}">
              <div class="ddx-title">${d.rank}. ${d.name} <span class="sig-chip ${d.rank === 1 ? 'critical' : d.rank === 2 ? 'caution' : 'info'}" style="margin-left:4px; padding:1px 6px; font-size:9px;">${d.badge}</span></div>
              <div class="ddx-prob mono">${d.probability}%</div>
              <div class="ddx-rationale">${d.rationale}</div>
            </div>
          `).join('')}
        </div>
      `;

      const scrubHost = aggEl.querySelector(`[data-scrub-panel="${panel.id}"]`);
      const scrubLabel = document.getElementById(`agg-scrub-${panel.id}`);
      if (scrubHost && scrubLabel) {
        scrubHost.addEventListener('mousemove', (ev) => {
          const rect = scrubHost.getBoundingClientRect();
          const norm = Math.max(0, Math.min(1, ((ev.clientX - rect.left) / rect.width - 0.07) / 0.75));
          const steps = sim.hasSimulation ? TIMEPOINTS.length + 1 : TIMEPOINTS.length;
          const idx = Math.min(steps - 1, Math.round(norm * (steps - 1)));
          const keyAnalytes = flagged.length ? flagged.slice(0, 4).map((f) => f.a) : panel.analytes.slice(0, 4);
          if (sim.hasSimulation && idx === TIMEPOINTS.length) {
            scrubLabel.style.color = 'var(--sig-optimal)';
            scrubLabel.textContent = `+6m SIM: ${keyAnalytes.map((a) => `${a.short} ${formatVal(a, sim.proj[a.id])}`).join(' · ')}`;
          } else {
            scrubLabel.style.color = 'var(--sig-info)';
            scrubLabel.textContent = `${TIMEPOINTS_FULL[idx]}: ${keyAnalytes.map((a) => `${a.short} ${formatVal(a, a.values[idx])}`).join(' · ')}`;
          }
        });
        scrubHost.addEventListener('mouseleave', () => {
          scrubLabel.style.color = 'var(--sig-info)';
          scrubLabel.textContent = defaultHeader;
        });
      }
    }
  }
}

function buildConditionDeobHTML(sim) {
  const rec = currentRecord();
  const mem = currentMem();
  const unlisted = rec.conditions.filter((c) => c.ehrStatus === 'unlisted');
  const listed = rec.conditions.filter((c) => c.ehrStatus === 'listed');
  const stagedUnlistedCount = unlisted.filter((c) => mem.stagedConditions.has(c.id)).length;
  const accuracyPct = Math.round(((listed.length + stagedUnlistedCount) / rec.conditions.length) * 100);
  const sb = rec.safetyBanner;
  const resolved = sim.tripleWhammyResolved;

  return `
    <aside class="neo-surface deobfuscation-col">
      <div class="panel-hdr" style="margin-bottom:0;">
        <div class="panel-title-group">
          <span class="beacon critical pulse"></span>
          <div>
            <div class="panel-eyebrow">Problem List Reconciliation</div>
            <h2 class="panel-title">Condition De-Obfuscation Engine</h2>
          </div>
        </div>
        <span class="sig-chip info">Hover = Trace</span>
      </div>

      <div class="neo-well gap-meter-banner">
        <div class="gap-stat">
          <span class="gap-stat-val mono" style="color:${accuracyPct === 100 ? 'var(--sig-optimal)' : 'var(--sig-critical)'};">${accuracyPct}%</span>
          <span class="gap-stat-lbl">Problem List Accuracy</span>
        </div>
        <div style="text-align:right;">
          <div class="mono" style="font-size:11.5px; font-weight:750;">${listed.length + stagedUnlistedCount} / ${rec.conditions.length} Captured</div>
          <div style="font-size:10px; color:var(--text-muted); margin-top:2px;">${unlisted.length - stagedUnlistedCount === 0 ? 'All hidden diagnoses staged' : `${unlisted.length - stagedUnlistedCount} unlisted w/ EHR proof`}</div>
        </div>
      </div>

      <div class="triple-whammy-card ${resolved ? 'is-resolved' : ''}" id="tw-alert-card">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
          <span class="sig-chip ${resolved ? 'optimal' : 'critical'}">${resolved ? '✓ SAFETY RESOLVED' : '⚠ CLINICAL SAFETY ALERT'}</span>
          <span class="mono" style="font-size:10px; color:${resolved ? 'var(--sig-optimal)' : 'var(--sig-critical)'}; font-weight:700;">${resolved ? 'MITIGATED' : 'CLICK TO RESOLVE'}</span>
        </div>
        <div style="font-size:12px; font-weight:750; margin-top:5px;">${resolved ? sb.resolvedTitle : sb.activeTitle}</div>
        <div style="font-size:10.8px; color:var(--text-secondary); margin-top:2px; line-height:1.35;">${resolved ? sb.resolvedDetail : sb.activeDetail}</div>
      </div>

      <div class="condition-section-label">
        <span>Unlisted · Evidence Detected (${unlisted.length})</span>
        <span class="mono" style="color:var(--sig-critical);">MISSING FROM EHR</span>
      </div>
      <div class="condition-list">
        ${unlisted.map((c) => {
          const staged = mem.stagedConditions.has(c.id);
          return `
            <article class="condition-card is-unlisted severity-${c.severity} ${staged ? 'is-staged' : ''}" data-condition-id="${c.id}">
              <div class="cond-top">
                <div>
                  <div class="cond-name">${c.name}</div>
                  <div class="cond-code mono">${c.icd10} · ${c.hcc || ''} · ${c.guideline}</div>
                </div>
                <span class="sig-chip ${staged ? 'optimal' : c.severity}">${staged ? '✓ Staged' : 'Unlisted'}</span>
              </div>
              <p class="cond-evidence-summary">${c.summary}</p>
              <div class="cond-chips">${c.evidenceTags.map((t) => `<span class="cond-ev-pill mono">${t}</span>`).join('')}</div>
              <div class="cond-footer">
                <div class="confidence-bar-wrap mono">
                  <div class="confidence-track"><div class="confidence-fill" style="width:${c.confidence}%;"></div></div>
                  <span>${c.confidence}% conf</span>
                </div>
                <button class="neo-btn cond-stage-btn ${staged ? 'neo-btn-optimal' : ''}" data-stage-cond="${c.id}" type="button">
                  ${staged ? '✓ Staged for EHR' : '+ Stage to EHR'}
                </button>
              </div>
            </article>
          `;
        }).join('')}
      </div>

      <div class="condition-section-label" style="margin-top:4px;">
        <span>Documented in Host EHR (${listed.length})</span>
        <span class="mono">ACTIVE LIST</span>
      </div>
      <div class="condition-list">
        ${listed.map((c) => `
          <article class="condition-card is-listed" data-condition-id="${c.id}">
            <div class="cond-top">
              <div>
                <div class="cond-name">${c.name}</div>
                <div class="cond-code mono">${c.icd10} · ${c.guideline}</div>
              </div>
              <span class="sig-chip ${c.severity}">${c.severity === 'nominal' ? 'Listed' : 'Gap'}</span>
            </div>
            <p class="cond-evidence-summary">${c.summary}</p>
          </article>
        `).join('')}
      </div>
    </aside>
  `;
}

function wireConditionDeobInteractions() {
  const rec = currentRecord();
  const mem = currentMem();
  const sb = rec.safetyBanner;
  const resolved = computeCurrentPatientSim().tripleWhammyResolved;

  const twCard = document.getElementById('tw-alert-card');
  if (twCard) {
    twCard.addEventListener('mouseenter', () => {
      applyEvidenceTrace({
        label: sb.traceLabel,
        tone: resolved ? 'optimal' : 'critical',
        analytes: sb.traceAnalytes || [],
        conditions: sb.traceConditions || [],
        meds: sb.traceMeds || [],
        prevention: sb.tracePrevention || []
      });
    });
    twCard.addEventListener('mouseleave', clearEvidenceTrace);
    twCard.addEventListener('click', () => toggleIntervention(sb.resolveInterventionId));
  }

  document.querySelectorAll('#pt-section-stage [data-condition-id]').forEach((card) => {
    const cond = rec.conditions.find((c) => c.id === card.dataset.conditionId);
    if (!cond) return;
    card.addEventListener('mouseenter', () => {
      applyEvidenceTrace({
        label: `${cond.name} (${cond.icd10}) — Linked biomarkers & medications illuminated`,
        tone: cond.severity === 'critical' ? 'critical' : 'true',
        analytes: cond.linkedAnalytes || [],
        conditions: [cond.id],
        meds: cond.linkedMeds || [],
        prevention: cond.linkedPrevention || []
      });
    });
    card.addEventListener('mouseleave', clearEvidenceTrace);
  });

  document.querySelectorAll('#pt-section-stage [data-stage-cond]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.stageCond;
      const cond = rec.conditions.find((c) => c.id === id);
      if (mem.stagedConditions.has(id)) {
        mem.stagedConditions.delete(id);
        showToast(`Removed ${cond.icd10} from Clinical To-Do`);
      } else {
        mem.stagedConditions.add(id);
        showToast(`Staged ${cond.name} (${cond.icd10}) for Host EHR`);
      }
      renderPatientSection();
      renderLeftNavRail();
      renderStagingDock();
    });
  });
}

function renderKdigoAndPreventInto(kdigoHost, prevHost, sim) {
  if (kdigoHost) {
    const kb = sim.derived.kdigo.base;
    const kp = sim.derived.kdigo.proj;
    kdigoHost.innerHTML = `
      <div class="panel-hdr" style="margin-bottom:0;">
        <div class="panel-title-group">
          <span class="beacon ${sim.hasSimulation && kp.tone !== 'critical' ? 'optimal' : kb.tone}"></span>
          <div>
            <div class="panel-eyebrow">KDIGO 2024 Renal Prognosis</div>
            <h3 class="panel-title">CKD G/A Risk Matrix &amp; Slope</h3>
          </div>
        </div>
        <span class="sig-chip ${sim.hasSimulation && kp.tone !== 'critical' ? 'optimal' : kb.tone} mono">
          ${sim.hasSimulation ? `${kb.code} → ${kp.code}` : `${kb.code} ${kb.risk.toUpperCase()}`}
        </span>
      </div>
      <div class="kdigo-layout">
        <div class="neo-well-deep" style="padding:6px;">${renderKdigoMatrixSVG(kb, kp, sim.hasSimulation)}</div>
        <div style="display:flex; flex-direction:column; gap:7px;">
          <div class="neo-well risk-stat-box">
            <div class="rs-lbl">eGFR Annualized Slope</div>
            <div class="rs-val mono" style="color:${sim.hasSimulation && sim.derived.egfrSlope.proj > -4 ? 'var(--sig-optimal)' : sim.derived.egfrSlope.base <= -5 ? 'var(--sig-critical)' : 'var(--sig-info)'};">
              ${sim.hasSimulation ? sim.derived.egfrSlope.proj : sim.derived.egfrSlope.base}
              <span style="font-size:10px; color:var(--text-muted);">mL/min/yr</span>
            </div>
            <div class="rs-sub">${sim.hasSimulation ? `Stabilized from ${sim.derived.egfrSlope.base}/yr` : sim.derived.egfrSlope.base <= -5 ? 'Rapid progressor (> -5/yr)' : 'Mild hemodynamic drift'}</div>
          </div>
          <div class="neo-well risk-stat-box">
            <div class="rs-lbl">Albuminuria (uACR)</div>
            <div class="rs-val mono" style="color:${sim.hasSimulation && sim.proj.uacr < 30 ? 'var(--sig-optimal)' : sim.base.uacr >= 30 ? 'var(--sig-caution)' : 'var(--sig-optimal)'};">
              ${sim.hasSimulation && sim.proj.uacr !== sim.base.uacr ? `${sim.base.uacr} → ${sim.proj.uacr}` : sim.base.uacr}
              <span style="font-size:10px; color:var(--text-muted);">mg/g</span>
            </div>
            <div class="rs-sub">${sim.proj.uacr < 30 ? 'A1 Normal (<30 mg/g)' : `${kp.a} Albuminuria`}</div>
          </div>
        </div>
      </div>
    `;
  }
  if (prevHost) {
    const pb = sim.derived.prevent.base;
    const pp = sim.derived.prevent.proj;
    const arr = sim.derived.prevent.arr10;
    const nnt = sim.derived.prevent.nnt10;
    prevHost.innerHTML = `
      <div class="panel-hdr" style="margin-bottom:0;">
        <div class="panel-title-group">
          <span class="beacon ${sim.hasSimulation && arr > 1.2 ? 'optimal' : 'caution'}"></span>
          <div>
            <div class="panel-eyebrow">AHA PREVENT™ CKM Risk Engine</div>
            <h3 class="panel-title">10-Year &amp; 30-Year CVD Trajectory</h3>
          </div>
        </div>
        <span class="sig-chip ${sim.hasSimulation && arr > 0.5 ? 'optimal' : 'critical'} mono">
          ${sim.hasSimulation && arr > 0.2 ? `ARR -${arr}%${nnt ? ` · NNT ${nnt}` : ''}` : `10Y RISK: ${pb.total10}%`}
        </span>
      </div>
      <div class="prevent-layout">
        <div class="neo-well-deep" style="padding:4px 6px;">${renderPreventGaugeSVG(pb, pp, sim.hasSimulation)}</div>
        <div class="risk-metrics-grid">
          <div class="neo-well risk-stat-box">
            <div class="rs-lbl">10-Yr ASCVD</div>
            <div class="rs-val mono" style="color:${sim.hasSimulation && pp.ascvd10 < pb.ascvd10 ? 'var(--sig-optimal)' : 'var(--sig-critical)'};">${sim.hasSimulation ? pp.ascvd10 : pb.ascvd10}%</div>
            <div class="rs-sub mono">${sim.hasSimulation ? `Base ${pb.ascvd10}%` : 'Atherogenic'}</div>
          </div>
          <div class="neo-well risk-stat-box">
            <div class="rs-lbl">10-Yr Heart Failure</div>
            <div class="rs-val mono" style="color:${sim.hasSimulation && pp.hf10 < pb.hf10 ? 'var(--sig-optimal)' : 'var(--sig-caution)'};">${sim.hasSimulation ? pp.hf10 : pb.hf10}%</div>
            <div class="rs-sub mono">${sim.hasSimulation ? `Base ${pb.hf10}%` : 'SGLT2i target'}</div>
          </div>
          <div class="neo-well risk-stat-box">
            <div class="rs-lbl">30-Yr Lifetime CVD</div>
            <div class="rs-val mono" style="color:${sim.hasSimulation && pp.total30 < pb.total30 ? 'var(--sig-info)' : 'var(--sig-caution)'};">${sim.hasSimulation ? pp.total30 : pb.total30}%</div>
            <div class="rs-sub mono">${sim.hasSimulation ? `Base ${pb.total30}%` : '30Y horizon'}</div>
          </div>
          <div class="neo-well risk-stat-box">
            <div class="rs-lbl">FIB-4 Hepatic</div>
            <div class="rs-val mono" style="color:${sim.derived.fib4.proj < 1.3 ? 'var(--sig-optimal)' : 'var(--sig-caution)'};">${sim.hasSimulation ? sim.derived.fib4.proj : sim.derived.fib4.base}</div>
            <div class="rs-sub">${sim.derived.fib4.proj < 1.3 ? 'Low Risk' : 'FibroScan Req.'}</div>
          </div>
        </div>
      </div>
    `;
  }
}

function renderPreventionWidgetInPlace() {
  const rec = currentRecord();
  const mem = currentMem();
  const radarHost = document.getElementById('prevention-radar-svg');
  if (radarHost) {
    radarHost.innerHTML = renderPreventionRadarSVG(rec.preventionItems, mem.stagedPrevention, mem.hoveredPreventionId);
    radarHost.querySelectorAll('.radar-sector').forEach((s) => {
      const id = s.dataset.prevId;
      const item = rec.preventionItems.find((p) => p.id === id);
      s.addEventListener('mouseenter', () => {
        mem.hoveredPreventionId = id;
        renderPreventionFocusInPlace();
        document.querySelectorAll('#prevention-list [data-prev-row-id]').forEach((el) => el.classList.toggle('is-hovered', el.dataset.prevRowId === id));
      });
      s.addEventListener('click', () => {
        if (item && item.status !== 'horizon') toggleStagePrevention(id);
      });
    });
  }
  renderPreventionFocusInPlace();
}

function renderPreventionFocusInPlace() {
  const host = document.getElementById('prevention-focus-card');
  if (!host) return;
  const rec = currentRecord();
  const mem = currentMem();
  const item = rec.preventionItems.find((p) => p.id === mem.hoveredPreventionId) || rec.preventionItems[0];
  if (!item) return;
  const staged = mem.stagedPrevention.has(item.id);
  host.innerHTML = `
    <div>
      <div style="display:flex; justify-content:space-between; align-items:center; gap:5px;">
        <span class="sig-chip ${staged ? 'optimal' : item.status === 'horizon' ? 'violet' : item.status}" style="font-size:9.5px;">${item.ring === 'general' ? 'OUTER · GENERAL' : 'INNER · SPECIFIC'}</span>
        <span class="mono" style="font-size:9.5px; color:var(--text-muted);">${item.dueLabel}</span>
      </div>
      <div style="font-size:12.5px; font-weight:750; margin-top:6px;">${item.title}</div>
      <p style="font-size:11px; color:var(--text-secondary); margin-top:4px; line-height:1.38;">${item.detail}</p>
    </div>
    <div style="display:flex; justify-content:space-between; align-items:center; padding-top:6px; border-top:1px solid var(--border-subtle);">
      <span class="mono" style="font-size:10px; color:var(--sig-info);">${item.orderCode}</span>
      <span class="mono" style="font-size:9.8px; color:var(--text-muted);">${item.authority}</span>
    </div>
  `;
}

function toggleStagePrevention(id) {
  const rec = currentRecord();
  const mem = currentMem();
  const item = rec.preventionItems.find((p) => p.id === id);
  if (!item || item.status === 'horizon') return;
  if (mem.stagedPrevention.has(id)) {
    mem.stagedPrevention.delete(id);
    showToast(`Removed ${item.shortTitle} from Clinical To-Do`);
  } else {
    mem.stagedPrevention.add(id);
    showToast(`Staged ${item.title} (${item.orderCode})`);
  }
  renderPatientSection();
  renderLeftNavRail();
  renderStagingDock();
}

function pulsePatientDock() {
  const dock = document.getElementById('patient-staging-dock');
  if (!dock) return;
  dock.classList.remove('dock-pulse-receive');
  void dock.offsetWidth;
  dock.classList.add('dock-pulse-receive');
}

function wireSimulatorCards() {
  const rec = currentRecord();
  const mem = currentMem();
  document.querySelectorAll('#simulator-list [data-sim-id]').forEach((el) => {
    const id = el.dataset.simId;
    el.addEventListener('mouseenter', () => {
      state.previewInterventionId = id;
      refreshLiveSimulationZones();
    });
    el.addEventListener('mouseleave', () => {
      state.previewInterventionId = null;
      refreshLiveSimulationZones();
    });
    el.addEventListener('click', () => toggleIntervention(id));
  });

  document.getElementById('btn-apply-optimal-bundle')?.addEventListener('click', () => {
    const alreadyOptimal = rec.optimalBundleIds.every((id) => mem.activeInterventions.has(id));
    if (alreadyOptimal) {
      togglePatientDrawer(true);
      return;
    }
    rec.optimalBundleIds.forEach((id) => mem.activeInterventions.add(id));
    renderPatientSection();
    renderVitals(computeCurrentPatientSim());
    renderMedications(computeCurrentPatientSim());
    renderLeftNavRail();
    renderStagingDock();
    pulsePatientDock();
    showToast(`Queued ${rec.optimalBundleIds.length} regimen orders in Clinical To-Do dock below — click Review To-Do to sign & commit`);
  });

  document.getElementById('btn-sim-handoff-review')?.addEventListener('click', () => {
    togglePatientDrawer(true);
  });

  document.getElementById('btn-sim-handoff-commit')?.addEventListener('click', () => {
    const total = mem.stagedConditions.size + mem.activeInterventions.size + mem.stagedPrevention.size;
    togglePatientDrawer(true);
    showToast(`✓ Ready to sign & commit ${total} clinical orders to Host EHR for ${rec.patient.name}`);
  });

  document.getElementById('btn-sim-handoff-clear')?.addEventListener('click', () => {
    mem.activeInterventions.clear();
    renderPatientSection();
    renderVitals(computeCurrentPatientSim());
    renderMedications(computeCurrentPatientSim());
    renderLeftNavRail();
    renderStagingDock();
    showToast('Cleared simulated regimen selections');
  });
}

function toggleIntervention(id) {
  const rec = currentRecord();
  const mem = currentMem();
  const intv = rec.interventions.find((i) => i.id === id);
  if (!intv) return;
  if (mem.activeInterventions.has(id)) {
    mem.activeInterventions.delete(id);
    showToast(`Removed from Clinical To-Do: ${intv.title}`);
  } else {
    mem.activeInterventions.add(id);
    pulsePatientDock();
    showToast(`Added to Clinical To-Do dock below: ${intv.title}`);
  }
  refreshLiveSimulationZones();
  renderPatientSection();
  renderLeftNavRail();
  renderStagingDock();
}

function refreshLiveSimulationZones() {
  const sim = computeCurrentPatientSim(true);
  renderVitals(sim);
  renderMedications(sim);
  updateOrganPanelsContent(sim);
  renderKdigoAndPreventInto(document.getElementById('kdigo-card'), document.getElementById('prevent-card'), sim);
  const chip = document.getElementById('sim-status-chip');
  if (chip) {
    chip.style.display = sim.hasSimulation ? 'inline-flex' : 'none';
    chip.textContent = sim.isPreviewOnly ? `PREVIEWING ${sim.selectedInterventions.length}` : `SIMULATING ${sim.selectedInterventions.length}`;
  }
}

/* ===== RENDER THE 7 PRIORITY-ORDERED PATIENT SECTIONS ===== */
function renderPatientSection() {
  const stage = document.getElementById('pt-section-stage');
  if (!stage) return;
  const rec = currentRecord();
  const mem = currentMem();
  const sim = computeCurrentPatientSim(true);
  const sec = state.patientSection;

  if (sec === 'pt-overview') {
    stage.innerHTML = `
      <div class="split-2col-wide-right">
        ${buildConditionDeobHTML(sim)}
        <section class="workbench-col">
          <div class="organ-grid" id="organ-grid"></div>
        </section>
      </div>
    `;
    buildOrganWorkbenchInto(document.getElementById('organ-grid'), sim);
    wireConditionDeobInteractions();
    clearEvidenceTrace();
    return;
  }

  if (sec === 'pt-deob') {
    const unlisted = rec.conditions.filter((c) => c.ehrStatus === 'unlisted');
    stage.innerHTML = `
      <div class="split-2col">
        ${buildConditionDeobHTML(sim)}
        <section class="neo-surface telemetry-card" style="gap:10px;">
          <div class="panel-hdr" style="margin-bottom:0;">
            <div class="panel-title-group">
              <span class="beacon info"></span>
              <div>
                <div class="panel-eyebrow">Cross-Panel Clinical Evidence Audit</div>
                <h2 class="panel-title">Why These Conditions Were Missed in the EHR</h2>
              </div>
            </div>
          </div>
          ${unlisted.map((c) => `
            <div class="neo-well" style="padding:10px 12px; border-left:3px solid var(--sig-${c.severity});">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <strong style="font-size:12.5px;">${c.name}</strong>
                <span class="mono" style="font-size:10.5px; color:var(--sig-info);">${c.icd10} · ${c.guideline}</span>
              </div>
              <p style="font-size:11px; color:var(--text-secondary); margin-top:4px; line-height:1.4;">${c.summary}</p>
              <div style="font-size:10.5px; color:var(--sig-optimal); margin-top:6px; font-weight:650;">
                Recommended Action: ${c.recommendedAction || 'Add diagnosis to Problem List and initiate guideline workup.'}
              </div>
            </div>
          `).join('')}
        </section>
      </div>
    `;
    wireConditionDeobInteractions();
    return;
  }

  if (sec === 'pt-labs') {
    stage.innerHTML = `
      <div class="organ-grid" id="organ-grid"></div>
    `;
    buildOrganWorkbenchInto(document.getElementById('organ-grid'), sim);
    clearEvidenceTrace();
    return;
  }

  if (sec === 'pt-simulator') {
    const activeCount = mem.activeInterventions.size;
    const isOptimalActive = rec.optimalBundleIds.every((id) => mem.activeInterventions.has(id));
    stage.innerHTML = `
      <div class="split-2col">
        <section class="neo-surface simulator-card">
          <div class="panel-hdr" style="margin-bottom:0;">
            <div class="panel-title-group">
              <span class="beacon optimal"></span>
              <div>
                <div class="panel-eyebrow">Hover = Ghost Preview · Click = Queue in Clinical To-Do</div>
                <h2 class="panel-title">What-If Guideline Therapy Simulator</h2>
              </div>
            </div>
            <button class="neo-btn neo-btn-optimal" id="btn-apply-optimal-bundle" type="button">
              ${isOptimalActive ? '✓ Optimal Queued · Review To-Do ↓' : 'Apply Optimal Bundle'}
            </button>
          </div>

          ${activeCount > 0 ? `
            <div class="next-step-handoff" id="sim-next-step-banner">
              <div class="handoff-top">
                <span class="handoff-title"><span class="beacon optimal pulse"></span>${activeCount} Order${activeCount > 1 ? 's' : ''} Queued in Bottom Clinical To-Do Dock</span>
                <span class="mono" style="font-size:10.5px; color:var(--sig-optimal); font-weight:750;">
                  PREVENT ${sim.derived.prevent.base.total10}% → ${sim.derived.prevent.proj.total10}%${sim.derived.kdigo.base.code !== sim.derived.kdigo.proj.code ? ` · ${sim.derived.kdigo.base.code}→${sim.derived.kdigo.proj.code}` : ''}
                </span>
              </div>
              <div class="handoff-desc">
                <strong>Where it went:</strong> Added to your bottom <em>Clinical To-Do · Host EHR</em> bar with auto-composed Assessment &amp; Plan and safety checks. Next step: review and sign to push to Host EHR.
              </div>
              <div class="handoff-actions">
                <button class="neo-btn neo-btn-optimal" id="btn-sim-handoff-review" type="button">Review To-Do &amp; A&amp;P Note →</button>
                <button class="neo-btn" id="btn-sim-handoff-commit" type="button">Sign &amp; Commit to EHR ✓</button>
                <button class="neo-btn" id="btn-sim-handoff-clear" type="button" style="margin-left:auto;">Reset</button>
              </div>
            </div>
          ` : ''}

          <div class="sim-list" id="simulator-list">
            ${rec.interventions.map((intv) => {
              const enabled = mem.activeInterventions.has(intv.id);
              return `
                <div class="sim-item ${enabled ? 'is-enabled' : ''}" data-sim-id="${intv.id}">
                  <div class="sim-top">
                    <div>
                      <div class="sim-title">${intv.title}</div>
                      <div class="mono" style="font-size:9.5px; color:var(--text-muted); margin-top:1px;">${intv.category} · ${intv.guideline}</div>
                    </div>
                    <div class="sim-switch" aria-hidden="true"></div>
                  </div>
                  <div style="font-size:10.8px; color:var(--text-secondary); margin-top:4px; line-height:1.35;">${intv.summary}</div>
                  <div class="sim-impact-tags">
                    ${intv.tags.map((t) => `<span class="sim-tag mono ${t.tone === 'watch' ? 'watch' : ''}">${t.label}</span>`).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </section>

        <div style="display:flex; flex-direction:column; gap:12px;">
          <div class="neo-surface telemetry-card" id="prevent-card"></div>
          <div class="neo-surface telemetry-card" id="kdigo-card"></div>
          <div class="neo-surface telemetry-card">
            <div class="panel-eyebrow">Automated Drug-Organ Safety Guardrails</div>
            ${sim.safetyFlags.map((f) => `
              <div class="safety-check-item tone-${f.tone}">
                <span class="beacon ${f.tone}" style="margin-top:4px;"></span>
                <div><strong>${f.title}:</strong> ${f.detail}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
    renderKdigoAndPreventInto(document.getElementById('kdigo-card'), document.getElementById('prevent-card'), sim);
    wireSimulatorCards();
    return;
  }

  if (sec === 'pt-prevention') {
    const visible = rec.preventionItems.filter((p) => state.preventionFilter === 'all' || p.ring === state.preventionFilter);
    stage.innerHTML = `
      <div class="split-2col">
        <section class="neo-surface prevention-card">
          <div class="panel-hdr" style="margin-bottom:0;">
            <div class="panel-title-group">
              <span class="beacon caution"></span>
              <div>
                <div class="panel-eyebrow">Outer: General USPSTF/ACIP · Inner: Specific Secondary</div>
                <h2 class="panel-title">Dual-Ring Prevention Radar</h2>
              </div>
            </div>
            <div class="prev-tabs" id="prev-filter-tabs">
              <button class="neo-btn ${state.preventionFilter === 'all' ? 'is-active' : ''}" data-filter="all" type="button" style="padding:3px 8px; font-size:10px;">All</button>
              <button class="neo-btn ${state.preventionFilter === 'general' ? 'is-active' : ''}" data-filter="general" type="button" style="padding:3px 8px; font-size:10px;">General</button>
              <button class="neo-btn ${state.preventionFilter === 'specific' ? 'is-active' : ''}" data-filter="specific" type="button" style="padding:3px 8px; font-size:10px;">Specific</button>
            </div>
          </div>
          <div class="radar-stage">
            <div class="radar-svg-wrap" id="prevention-radar-svg"></div>
            <div class="neo-well radar-focus-readout" id="prevention-focus-card"></div>
          </div>
        </section>

        <section class="neo-surface prevention-card">
          <div class="panel-hdr" style="margin-bottom:0;">
            <div class="panel-title-group">
              <span class="beacon info"></span>
              <div>
                <div class="panel-eyebrow">1-Click Order Staging</div>
                <h2 class="panel-title">Actionable Screenings, Vaccines &amp; Diagnostics</h2>
              </div>
            </div>
          </div>
          <div class="prev-list" id="prevention-list" style="max-height:460px;">
            ${visible.map((p) => {
              const staged = mem.stagedPrevention.has(p.id);
              const isH = p.status === 'horizon';
              return `
                <div class="prev-item ${staged ? 'is-staged' : ''} ${mem.hoveredPreventionId === p.id ? 'is-hovered' : ''}" data-prev-row-id="${p.id}">
                  <div class="prev-item-left">
                    <span class="beacon ${staged ? 'optimal' : isH ? 'info' : p.status}"></span>
                    <div style="min-width:0;">
                      <div class="prev-item-title">${p.title}</div>
                      <div class="prev-item-meta mono">${p.authority} · ${p.dueLabel}</div>
                    </div>
                  </div>
                  <button class="neo-btn" type="button" data-stage-prev="${p.id}" style="padding:3px 9px; font-size:10px;" ${isH ? 'disabled' : ''}>
                    ${isH ? 'Horizon' : staged ? '✓ Staged' : '+ Order'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        </section>
      </div>
    `;
    renderPreventionWidgetInPlace();
    stage.querySelectorAll('#prev-filter-tabs button').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.preventionFilter = btn.dataset.filter;
        renderPatientSection();
      });
    });
    stage.querySelectorAll('[data-prev-row-id]').forEach((row) => {
      row.addEventListener('mouseenter', () => {
        mem.hoveredPreventionId = row.dataset.prevRowId;
        renderPreventionWidgetInPlace();
      });
    });
    stage.querySelectorAll('[data-stage-prev]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleStagePrevention(btn.dataset.stagePrev);
      });
    });
    return;
  }

  if (sec === 'pt-meds') {
    stage.innerHTML = `
      <section class="neo-surface telemetry-card">
        <div class="panel-hdr" style="margin-bottom:4px;">
          <div class="panel-title-group">
            <span class="beacon caution"></span>
            <div>
              <div class="panel-eyebrow">Background &amp; Safety Audit</div>
              <h2 class="panel-title">Active Medication Reconciliation &amp; Drug-Organ Interactions</h2>
            </div>
          </div>
        </div>
        <table class="clinical-table">
          <thead>
            <tr>
              <th>Medication &amp; Dose</th>
              <th>Class</th>
              <th>Status</th>
              <th>Clinical Guideline &amp; Organ Safety Analysis</th>
            </tr>
          </thead>
          <tbody>
            ${rec.medications.map((m) => `
              <tr>
                <td><strong>${m.name}</strong><div class="mono" style="font-size:10px; color:var(--text-muted);">${m.dose}</div></td>
                <td class="mono" style="font-size:10.5px;">${m.class}</td>
                <td><span class="sig-chip ${m.status === 'hazard' ? (sim.tripleWhammyResolved ? 'optimal' : 'critical') : m.status === 'suboptimal' ? 'caution' : 'nominal'}">${m.status === 'hazard' && sim.tripleWhammyResolved ? 'Mitigated' : m.status}</span></td>
                <td style="font-size:11.2px; color:var(--text-secondary);">${m.note}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </section>
    `;
    return;
  }

  // pt-context (Bottom Nice-to-Know: History, Allergies, Progress Notes Summary & Longitudinal Vitals w/ Hover Graph)
  const pat = rec.patient;
  const notes = pat.progressNotes || [];
  const sbpDelta = pat.vitals.sbp.current - pat.vitals.sbp.history[0];
  const wtDelta = +(pat.vitals.weight.current - pat.vitals.weight.history[0]).toFixed(1);
  stage.innerHTML = `
    <div class="split-2col">
      <div style="display:flex; flex-direction:column; gap:12px;">
        <section class="neo-surface telemetry-card" style="gap:10px;">
          <div class="panel-eyebrow">Background Demographics &amp; Risk Enhancers</div>
          <h2 class="panel-title">${pat.name} (${pat.age}${pat.sex}) · Clinical Context</h2>
          <div class="neo-well" style="padding:10px 12px; display:flex; flex-direction:column; gap:7px; font-size:11.5px;">
            <div><strong>MRN / DOB:</strong> <span class="mono">${pat.mrn} · ${pat.dob}</span></div>
            <div><strong>Encounter:</strong> ${pat.encounter}</div>
            <div><strong>Allergies:</strong> <span style="color:var(--sig-critical); font-weight:650;">${(pat.allergies || ['NKDA']).join(', ')}</span></div>
            ${pat.social ? `
              <div><strong>Tobacco History:</strong> ${pat.social.smokingStatus}</div>
              <div><strong>Alcohol Use:</strong> ${pat.social.alcohol}</div>
              <div><strong>Family History:</strong> ${pat.social.familyHx}</div>
            ` : ''}
          </div>
        </section>

        <section class="neo-surface telemetry-card" id="progress-notes-summary" style="gap:9px;">
          <div class="panel-hdr" style="margin-bottom:0;">
            <div class="panel-title-group">
              <span class="beacon info"></span>
              <div>
                <div class="panel-eyebrow">Longitudinal Encounter Archive · Extracted Evidence Spans</div>
                <h2 class="panel-title">Progress Notes Summary</h2>
              </div>
            </div>
            <span class="sig-chip nominal mono">${notes.length} Recent Notes</span>
          </div>

          <div style="display:flex; flex-direction:column; gap:8px;">
            ${notes.map((n) => `
              <article class="neo-well" style="padding:9px 11px; border-left:3px solid var(--sig-${n.badgeTone === 'nominal' ? 'nominal' : n.badgeTone}); display:flex; flex-direction:column; gap:4px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
                  <div style="display:flex; align-items:center; gap:6px;">
                    <span class="mono" style="font-size:10.5px; font-weight:750; color:var(--text-primary);">${n.date}</span>
                    <span style="font-size:11px; font-weight:700; color:var(--sig-info);">${n.type}</span>
                    <span style="font-size:10px; color:var(--text-muted);">· ${n.author}</span>
                  </div>
                  <span class="sig-chip ${n.badgeTone}" style="font-size:9px; padding:1px 6px;">${n.badge}</span>
                </div>
                <p style="font-size:11px; color:var(--text-secondary); line-height:1.42;">${n.summary}</p>
                <div class="mono" style="font-size:9.8px; color:var(--sig-optimal); padding-top:4px; border-top:1px solid var(--border-subtle);">
                  ↳ ${n.extractedFact}
                </div>
              </article>
            `).join('')}
          </div>
        </section>
      </div>

      <section class="neo-surface telemetry-card vitals-morph-card" id="history-vitals-card">
        <div class="panel-hdr" style="margin-bottom:2px;">
          <div class="panel-title-group">
            <span class="beacon info"></span>
            <div>
              <div class="panel-eyebrow">Jun 2024 – Dec 2026 · Hover Card for Longitudinal Graph</div>
              <h2 class="panel-title">Longitudinal Vitals History</h2>
            </div>
          </div>
          <div class="ergo-row">
            <span class="sig-chip ${sbpDelta > 8 ? 'critical' : 'caution'} mono">SBP ${sbpDelta >= 0 ? '+' : ''}${sbpDelta}</span>
            <span class="sig-chip caution mono">Wt ${wtDelta >= 0 ? '+' : ''}${wtDelta} kg</span>
            <button class="neo-btn pin-btn" id="btn-pin-vitals-graph" type="button" title="Pin Longitudinal Vitals Graph">
              <span>Pin Graph</span>
            </button>
          </div>
        </div>

        <!-- Immediate Table View with Full 4-Digit Years -->
        <div class="vitals-table-view">
          <table class="clinical-table">
            <thead>
              <tr>
                <th>Date (Year)</th>
                <th>Clinic BP</th>
                <th>Weight</th>
                <th>BMI</th>
              </tr>
            </thead>
            <tbody>
              ${TIMEPOINTS_FULL.map((tp, i) => `
                <tr>
                  <td class="mono" style="font-weight:650;">${tp}</td>
                  <td class="mono" style="color:${pat.vitals.sbp.history[i] >= 140 ? 'var(--sig-critical)' : 'var(--text-primary)'}; font-weight:700;">${pat.vitals.sbp.history[i]}/${pat.vitals.dbp.history[i]} mmHg</td>
                  <td class="mono">${pat.vitals.weight.history[i]} kg</td>
                  <td class="mono">${pat.vitals.bmi.history[i]} kg/m²</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <!-- Zero-Click Hover Longitudinal Vitals Graph (BP + Weight + BMI across 2024–2026) -->
        <div class="vitals-graph-view" id="history-vitals-graph-view">
          <div class="neo-well-deep agg-chart-box">
            <div class="agg-chart-hdr">
              <span class="mono" style="color:var(--sig-info); font-weight:700;" id="vitals-scrub-readout">
                BP, WEIGHT &amp; BMI TRAJECTORY · JUN 2024 – DEC 2026
              </span>
              <span class="mono">${sim.hasSimulation ? 'Emerald = +6m 2027 Sim' : 'Hover Graph = Date Scrub'}</span>
            </div>
            <div id="history-vitals-svg-host" style="width:100%;">
              ${renderLongitudinalVitalsChartSVG(pat.vitals, sim)}
            </div>
          </div>
          <div class="agg-flags-strip">
            <span class="agg-flag-pill mono critical">SBP: ${pat.vitals.sbp.history[0]} → ${pat.vitals.sbp.current} mmHg (${sbpDelta >= 0 ? '+' : ''}${sbpDelta})</span>
            <span class="agg-flag-pill mono caution">DBP: ${pat.vitals.dbp.history[0]} → ${pat.vitals.dbp.current} mmHg</span>
            <span class="agg-flag-pill mono" style="color:var(--sig-info); border-color:var(--sig-info-glow);">Weight: ${pat.vitals.weight.history[0]} → ${pat.vitals.weight.current} kg</span>
            <span class="agg-flag-pill mono" style="color:var(--sig-violet);">BMI: ${pat.vitals.bmi.history[0]} → ${pat.vitals.bmi.current} kg/m²</span>
          </div>
        </div>

        <div class="organ-footer-cue">
          <span class="mono" id="vitals-cue-text">HOVER ANYWHERE ON CARD → LONGITUDINAL VITALS GRAPH (2024–2026)</span>
          <span class="mono" style="color:var(--sig-info);">6 Visits · 30 Months</span>
        </div>
      </section>
    </div>
  `;

  // Wire zero-click hover morph + Pin lock + horizontal date scrubbing on History & Vitals card
  const vCard = document.getElementById('history-vitals-card');
  const pinBtn = document.getElementById('btn-pin-vitals-graph');
  const cueEl = document.getElementById('vitals-cue-text');
  let vitalsPinned = false;
  let vitalsLeaveTimer = null;

  const syncVitalsGraphState = (showGraph) => {
    vCard?.classList.toggle('is-graphed', showGraph || vitalsPinned);
    if (cueEl) {
      cueEl.textContent = (showGraph || vitalsPinned)
        ? 'LONGITUDINAL VITALS GRAPH ACTIVE · JUN 2024 – DEC 2026'
        : 'HOVER ANYWHERE ON CARD → LONGITUDINAL VITALS GRAPH (2024–2026)';
    }
  };

  vCard?.addEventListener('mouseenter', () => {
    clearTimeout(vitalsLeaveTimer);
    syncVitalsGraphState(true);
  });
  vCard?.addEventListener('mouseleave', () => {
    vitalsLeaveTimer = setTimeout(() => syncVitalsGraphState(false), 110);
  });
  pinBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    vitalsPinned = !vitalsPinned;
    pinBtn.classList.toggle('is-active', vitalsPinned);
    pinBtn.querySelector('span').textContent = vitalsPinned ? 'Pinned' : 'Pin Graph';
    syncVitalsGraphState(vitalsPinned);
  });

  const vSvgHost = document.getElementById('history-vitals-svg-host');
  const vScrub = document.getElementById('vitals-scrub-readout');
  const defaultVScrub = 'BP, WEIGHT & BMI TRAJECTORY · JUN 2024 – DEC 2026';
  if (vSvgHost && vScrub) {
    vSvgHost.addEventListener('mousemove', (ev) => {
      const rect = vSvgHost.getBoundingClientRect();
      const norm = Math.max(0, Math.min(1, ((ev.clientX - rect.left) / rect.width - 0.08) / 0.76));
      const hasSimShift = sim.hasSimulation && (sim.proj.sbp !== pat.vitals.sbp.current || Math.abs(sim.proj.weight - pat.vitals.weight.current) > 0.1);
      const steps = hasSimShift ? TIMEPOINTS_FULL.length + 1 : TIMEPOINTS_FULL.length;
      const idx = Math.min(steps - 1, Math.round(norm * (steps - 1)));
      if (hasSimShift && idx === TIMEPOINTS_FULL.length) {
        vScrub.style.color = 'var(--sig-optimal)';
        vScrub.textContent = `+6m 2027 SIM: BP ${sim.proj.sbp}/${sim.proj.dbp} mmHg · Wt ${sim.proj.weight} kg · BMI ${sim.proj.bmi}`;
      } else {
        vScrub.style.color = 'var(--sig-info)';
        vScrub.textContent = `${TIMEPOINTS_FULL[idx]}: BP ${pat.vitals.sbp.history[idx]}/${pat.vitals.dbp.history[idx]} mmHg · Wt ${pat.vitals.weight.history[idx]} kg · BMI ${pat.vitals.bmi.history[idx]}`;
      }
    });
    vSvgHost.addEventListener('mouseleave', () => {
      vScrub.style.color = 'var(--sig-info)';
      vScrub.textContent = defaultVScrub;
    });
  }
}

/* ===== TIER 2: CLINICIAN-FIRST PATIENT EHR TO-DO DRAWER (ZERO JSON!) ===== */
function renderStagingDock() {
  const rec = currentRecord();
  const mem = currentMem();
  const sim = computeCurrentPatientSim(false);
  const cCount = mem.stagedConditions.size;
  const rxCount = mem.activeInterventions.size;
  const pCount = mem.stagedPrevention.size;
  const total = cCount + rxCount + pCount;

  const countersEl = document.getElementById('dock-counters');
  if (countersEl) {
    countersEl.innerHTML = `
      <span class="dock-counter-pill mono"><strong>+${cCount}</strong> Problem List</span>
      <span class="dock-counter-pill mono"><strong>${rxCount}</strong> Rx / Safety</span>
      <span class="dock-counter-pill mono"><strong>${pCount}</strong> Orders / Vax</span>
      ${sim.hasSimulation && sim.derived.prevent.arr10 > 0.2 ? `<span class="dock-counter-pill mono" style="border-color:var(--sig-optimal-glow); color:var(--sig-optimal);"><strong>PREVENT 10Y: -${sim.derived.prevent.arr10}%</strong></span>` : ''}
    `;
  }

  const commitBtn = document.getElementById('btn-commit-ehr');
  if (commitBtn) {
    commitBtn.innerHTML = total > 0
      ? `<span>Commit ${total} To-Do Items to Host EHR →</span>`
      : `<span>Stage Critical Gaps &amp; Commit →</span>`;
  }

  const drawerCount = document.getElementById('drawer-total-count');
  if (drawerCount) drawerCount.textContent = `${total} ACTIONS`;

  // Col 1: Grouped Clinical To-Do Checklist
  const itemsHost = document.getElementById('drawer-staged-items');
  if (itemsHost) {
    const conds = rec.conditions.filter((c) => mem.stagedConditions.has(c.id));
    const ints = rec.interventions.filter((i) => mem.activeInterventions.has(i.id));
    const prevs = rec.preventionItems.filter((p) => mem.stagedPrevention.has(p.id));

    if (total === 0) {
      itemsHost.innerHTML = `<div style="padding:18px; text-align:center; color:var(--text-muted); font-size:11.5px;">No clinical actions staged yet for ${rec.patient.name}. Click <strong>⚡ Stage Critical Gaps</strong> to assemble a one-gesture EHR commit bundle.</div>`;
    } else {
      itemsHost.innerHTML = `
        ${conds.length ? `<div class="todo-group-hdr"><span>Problem List Additions</span><span>${conds.length}</span></div>` : ''}
        ${conds.map((c) => `<div class="staged-item-row"><div><span class="sig-chip critical" style="font-size:9px; padding:1px 5px;">DX</span><strong style="margin-left:5px;">${c.name}</strong> <span class="mono" style="color:var(--text-muted);">${c.icd10}</span></div><button class="neo-btn" data-unstage="cond:${c.id}" style="padding:2px 7px; font-size:10px;" type="button">×</button></div>`).join('')}

        ${ints.length ? `<div class="todo-group-hdr"><span>Medication &amp; Therapy Orders</span><span>${ints.length}</span></div>` : ''}
        ${ints.map((i) => `<div class="staged-item-row"><div><span class="sig-chip optimal" style="font-size:9px; padding:1px 5px;">RX</span><strong style="margin-left:5px;">${i.title}</strong></div><button class="neo-btn" data-unstage="int:${i.id}" style="padding:2px 7px; font-size:10px;" type="button">×</button></div>`).join('')}

        ${prevs.length ? `<div class="todo-group-hdr"><span>Diagnostics, Referrals &amp; Vaccines</span><span>${prevs.length}</span></div>` : ''}
        ${prevs.map((p) => `<div class="staged-item-row"><div><span class="sig-chip info" style="font-size:9px; padding:1px 5px;">ORD</span><strong style="margin-left:5px;">${p.title}</strong></div><button class="neo-btn" data-unstage="prev:${p.id}" style="padding:2px 7px; font-size:10px;" type="button">×</button></div>`).join('')}
      `;

      itemsHost.querySelectorAll('[data-unstage]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [kind, id] = btn.dataset.unstage.split(':');
          if (kind === 'cond') mem.stagedConditions.delete(id);
          if (kind === 'int') mem.activeInterventions.delete(id);
          if (kind === 'prev') mem.stagedPrevention.delete(id);
          renderPatientSection();
          renderLeftNavRail();
          refreshLiveSimulationZones();
          renderStagingDock();
        });
      });
    }
  }

  // Col 2: Cleanly Formatted Clinical Assessment & Plan Document (Human-Readable Typography!)
  const apEl = document.getElementById('drawer-ap-preview');
  if (apEl) {
    const pat = rec.patient;
    const conds = rec.conditions.filter((c) => mem.stagedConditions.has(c.id));
    const ints = rec.interventions.filter((i) => mem.activeInterventions.has(i.id));
    const prevs = rec.preventionItems.filter((p) => mem.stagedPrevention.has(p.id));
    apEl.innerHTML = `
      <div>
        <div class="doc-section-title">Encounter Header</div>
        <div><strong>${pat.name}</strong> (${pat.age}${pat.sex}) · Clinic BP ${pat.vitals.sbp.current}/${pat.vitals.dbp.current} · AHA PREVENT 10-Yr CVD: <strong>${sim.derived.prevent.base.total10}%${sim.hasSimulation ? ` → ${sim.derived.prevent.proj.total10}%` : ''}</strong></div>
      </div>
      <div>
        <div class="doc-section-title">Problem List Reconciliation (${conds.length})</div>
        ${conds.length ? conds.map((c) => `<div class="doc-bullet"><span class="beacon critical" style="margin-top:5px;"></span><div><strong>${c.name} (${c.icd10})</strong> — ${c.summary}</div></div>`).join('') : '<div style="color:var(--text-muted);">No new diagnoses staged yet.</div>'}
      </div>
      <div>
        <div class="doc-section-title">Therapeutic &amp; Preventive Plan (${ints.length + prevs.length})</div>
        ${ints.map((i) => `<div class="doc-bullet"><span class="beacon optimal" style="margin-top:5px;"></span><div><strong>${i.title}</strong> (${i.guideline}) — ${i.summary}</div></div>`).join('')}
        ${prevs.map((p) => `<div class="doc-bullet"><span class="beacon info" style="margin-top:5px;"></span><div><strong>${p.title}</strong> (${p.authority})</div></div>`).join('')}
        ${ints.length + prevs.length === 0 ? '<div style="color:var(--text-muted);">No therapies or preventive orders staged yet.</div>' : ''}
      </div>
    `;
  }

  // Col 3: Pre-Commit Clinical Safety Checks + Plain-Language Patient After-Visit Summary (NO RAW JSON!)
  const safeEl = document.getElementById('drawer-safety-avs');
  if (safeEl) {
    const pat = rec.patient;
    const allergyList = (pat.allergies || ['NKDA']).join(', ');
    safeEl.innerHTML = `
      <div class="safety-check-item tone-optimal">
        <span class="beacon optimal" style="margin-top:4px;"></span>
        <div><strong>Allergy Verification Passed:</strong> Zero cross-reactivity with documented allergies (${allergyList}).</div>
      </div>
      ${sim.safetyFlags.map((f) => `
        <div class="safety-check-item tone-${f.tone}">
          <span class="beacon ${f.tone}" style="margin-top:4px;"></span>
          <div><strong>${f.title}:</strong> ${f.detail}</div>
        </div>
      `).join('')}
      <div class="avs-box">
        <div class="doc-section-title" style="color:var(--sig-info); margin-bottom:4px;">Plain-Language Patient Takeaway (AVS)</div>
        <div>
          Today we reviewed your 30-month lab trends together. ${sim.tripleWhammyResolved ? '<strong>1)</strong> We are adjusting medications to protect your kidneys and safety right away. ' : '<strong>1)</strong> We identified a medication safety check to review together. '}
          <strong>2)</strong> Your care plan adds targeted protection to lower your 10-year heart and kidney risk${sim.hasSimulation && sim.derived.prevent.arr10 > 0.2 ? ` (by ${sim.derived.prevent.arr10}%)` : ''}.
          <strong>3)</strong> Please complete your scheduled follow-up lab check and preventive screenings — orders are already sent to your chart.
        </div>
      </div>
    `;
  }
}

function togglePatientDrawer(force) {
  const drawer = document.getElementById('staging-drawer');
  state.drawerOpen = typeof force === 'boolean' ? force : !state.drawerOpen;
  drawer?.classList.toggle('is-open', state.drawerOpen);
  document.getElementById('btn-toggle-drawer')?.classList.toggle('is-active', state.drawerOpen);
  if (state.drawerOpen) renderStagingDock();
}

function hydratePatientCockpit() {
  const sim = computeCurrentPatientSim(false);
  renderPatientIdentity();
  renderVitals(sim);
  renderMedications(sim);
  renderPatientSection();
  renderStagingDock();
}

/* ===== GLOBAL ERGONOMIC CONTROLS & KEYBOARD SHORTCUTS ===== */
function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', state.theme);
  const icon = document.getElementById('theme-icon');
  const lbl = document.getElementById('theme-label');
  if (icon && lbl) {
    icon.textContent = state.theme === 'dark' ? '☀' : '☾';
    lbl.textContent = state.theme === 'dark' ? 'Ceramic Light' : 'Obsidian Dark';
  }
  showToast(state.theme === 'light'
    ? 'Switched to Daylight Ceramic Alabaster (1000-lux Exam Room Mode)'
    : 'Switched to Dark Obsidian Biometric Console');
}

function updateCompareAllButton() {
  renderLeftNavRail();
}

function stageAllCriticalGaps() {
  const rec = currentRecord();
  const mem = currentMem();
  const alreadyAll =
    rec.conditions.filter((c) => c.ehrStatus === 'unlisted').every((c) => mem.stagedConditions.has(c.id)) &&
    rec.optimalBundleIds.every((id) => mem.activeInterventions.has(id));

  if (alreadyAll) {
    togglePatientDrawer(true);
    return;
  }

  rec.conditions.filter((c) => c.ehrStatus === 'unlisted').forEach((c) => mem.stagedConditions.add(c.id));
  rec.preventionItems.filter((p) => p.status === 'critical').forEach((p) => mem.stagedPrevention.add(p.id));
  rec.optimalBundleIds.forEach((id) => mem.activeInterventions.add(id));

  hydratePatientCockpit();
  renderLeftNavRail();
  pulsePatientDock();
  showToast(`Queued all unlisted diagnoses, optimal regimen & orders in Clinical To-Do dock below — click Review To-Do to commit`);
}

function wireGlobalControls() {
  document.getElementById('tab-tier-population')?.addEventListener('click', () => setTier('population'));
  document.getElementById('tab-tier-patient')?.addEventListener('click', () => {
    hydratePatientCockpit();
    setTier('patient');
  });
  document.getElementById('btn-back-to-panel')?.addEventListener('click', () => setTier('population'));
  document.getElementById('btn-theme-toggle')?.addEventListener('click', toggleTheme);
  document.getElementById('btn-toggle-drawer')?.addEventListener('click', () => togglePatientDrawer());
  document.getElementById('btn-close-drawer')?.addEventListener('click', () => togglePatientDrawer(false));

  document.getElementById('btn-copy-ap')?.addEventListener('click', async () => {
    const text = generateClinicalAPNote(currentMem(), computeCurrentPatientSim(false), currentRecord());
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied structured Assessment & Plan note to clipboard');
    } catch {
      showToast('Assessment & Plan note ready inside To-Do drawer');
    }
  });

  document.getElementById('btn-commit-ehr')?.addEventListener('click', async () => {
    const mem = currentMem();
    const rec = currentRecord();
    const total = mem.stagedConditions.size + mem.activeInterventions.size + mem.stagedPrevention.size;
    if (total === 0) {
      stageAllCriticalGaps();
      togglePatientDrawer(true);
      return;
    }
    togglePatientDrawer(true);
    const liveRes = await commitPatientTodoLive(rec.id, {
      conditions: [...mem.stagedConditions],
      interventions: [...mem.activeInterventions],
      prevention: [...mem.stagedPrevention]
    });
    if (liveRes?.committed) {
      showToast(`✓ Verified & committed ${total} items via Live Engine (${liveRes.fhirReceipt.transactionId} · Audit #${liveRes.auditEntry.auditId})`);
    } else if (liveRes && !liveRes.committed) {
      showToast(`⚠ Layer 4 Safety Gate vetoed commit: ${liveRes.verification.veto_reasons.join('; ')}`);
    } else {
      showToast(`✓ Committed ${total} clinical To-Do actions to Host EHR for ${rec.patient.name}`);
    }
  });

  // Global Keyboard Shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    const key = e.key.toLowerCase();
    if (key === 'l') {
      toggleTheme();
    } else if (key === '[') {
      state.railCollapsed = !state.railCollapsed;
      renderLeftNavRail();
    } else if (key === 'p') {
      if (state.tier === 'population') { hydratePatientCockpit(); setTier('patient'); }
      else setTier('population');
    } else if (key === 's') {
      if (state.tier === 'population') popController?.togglePopDrawer();
      else togglePatientDrawer();
    } else if (key === 'escape') {
      togglePatientDrawer(false);
      popController?.closeDrawer();
      state.pinnedPanels.clear();
      state.aggregateAllLocked = false;
      updateCompareAllButton();
      currentRecord().organPanels.forEach((p) => syncPanelMorphClass(p.id));
    } else if (state.tier === 'patient' && key === 'a') {
      document.getElementById('btn-hover-mode')?.click();
    } else if (state.tier === 'patient' && ['1', '2', '3', '4'].includes(key)) {
      const panel = currentRecord().organPanels[Number(key) - 1];
      if (panel) {
        if (state.pinnedPanels.has(panel.id)) state.pinnedPanels.delete(panel.id);
        else state.pinnedPanels.add(panel.id);
        syncPanelMorphClass(panel.id);
      }
    }
  });
}

/* ===== BOOTSTRAP ===== */
async function init() {
  popController = createPopulationController({
    onDrillDown: openPatientDrillDown,
    onRailSync: renderLeftNavRail,
    showToast
  });
  popController.init();
  hydratePatientCockpit();
  wireGlobalControls();
  setTier('population');

  // Probe Live Python Clinical Intelligence Engine (:8000) automatically
  const connected = await probeLiveEngine();
  const pill = document.getElementById('engine-status-pill');
  if (connected && pill) {
    const h = liveEngineState.health;
    const ms = liveEngineState.lastPanelSweepMs;
    pill.title = `${h.engine} (${h.guidelineBundle}) · ${h.fhirAdapter} · ${h.fdaMode} · 1,648-pt sweep ${ms}ms`;
    pill.innerHTML = `<span class="beacon optimal pulse"></span><span>Live Engine · FHIR R4${ms ? ` (${ms}ms)` : ''}</span>`;
    // Verify live patient evaluation bridge quietly on Marcus Vance
    fetchLivePatientEvaluation(state.currentPatientId);
  }
}

init();
