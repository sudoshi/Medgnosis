/**
 * AETHERIS // Population Command View Controller (Left-Rail Priority Architecture)
 * 7 Focused Priority-Ordered Sections (Critical Top -> Nice-to-Know Bottom):
 *   1. pop-command     — Actionable Command (Executive Overview: Harm Strip + Leverage Matrix + Top Queue)
 *   2. pop-safety      — Active Safety Hazards (Live Iatrogenic & Cancer Red Flags + Mitigation)
 *   3. pop-huddle      — Today's Pre-Visit Huddle (18 Scheduled Visits Ranked by Leverage)
 *   4. pop-deob        — Chart Truth & Unlisted Dx (184 Hidden Conditions Ghost-Bar Workspace)
 *   5. pop-prevention  — Prevention & Care Pillars (Dual-Ring Coverage Radar + Open Gaps)
 *   6. pop-outreach    — Async Outreach & Delegation (142 Silent Deteriorators + Batch Protocols)
 *   7. pop-vbc         — Value-Based Stars & RAF (Operational / Financial Context)
 */

import {
  PANEL_METADATA,
  HARM_CLUSTERS,
  PANEL_PATIENTS,
  BATCH_PROTOCOLS
} from './data/population-data.js';

import {
  computePopulationSimulation,
  filterPanelPatients,
  generatePopulationHuddleBrief
} from './engine/population-engine.js';

import {
  renderLeverageMatrixSVG,
  renderPanelCoverageRadarSVG
} from './viz/viz-engine.js?v=20261220b';
import { delegatePanelBatchLive } from './api-bridge.js';

export function createPopulationController({ onDrillDown, onRailSync, showToast }) {
  const popState = {
    activeSection: 'pop-command',
    pinnedLens: null,
    hoverLens: null,
    hoveredPatientId: 'marcus-vance',
    hoveredSectorId: 'cov-sglt2',
    activeProtocols: new Set(),
    previewProtocolId: null,
    drawerOpen: false
  };
  let matrixResizeObserver = null;
  let lastMatrixAspectKey = '';

  function getActiveLens() {
    return popState.hoverLens || popState.pinnedLens;
  }

  function getSim() {
    return computePopulationSimulation([...popState.activeProtocols], popState.previewProtocolId);
  }

  /** Priority-ordered Left Rail descriptors (Critical Top -> Nice-to-Know Bottom) */
  function getNavSchema() {
    const sim = getSim();
    const remUnlisted = sim.deobRows.reduce((s, r) => s + r.simUnlisted, 0);
    return {
      eyebrow: 'PANEL PRIORITY',
      title: '1,648 Adults',
      bands: [
        {
          label: 'Immediate Action',
          tone: 'band-critical',
          items: [
            { id: 'pop-command', icon: '◈', label: 'Command', badge: 'LIVE', badgeTone: 'info', tone: 'info', tooltip: 'Executive Actionable Overview: Harm Clusters, Leverage Matrix & Top Queue' },
            { id: 'pop-safety', icon: '⚠', label: 'Safety Hazards', badge: `${sim.metrics.openHarmsCount}`, badgeTone: sim.metrics.openHarmsCount > 0 ? 'critical' : 'optimal', tone: 'critical', tooltip: 'Active Iatrogenic & Cancer Red-Flag Clusters requiring urgent action' },
            { id: 'pop-huddle', icon: '◷', label: "Today's Huddle", badge: `${PANEL_METADATA.todayHighLeverage}/${PANEL_METADATA.todayScheduledTotal}`, badgeTone: 'info', tone: 'info', tooltip: "Today's 18 scheduled visits prioritized by Clinical Leverage" }
          ]
        },
        {
          label: 'De-Obfuscation',
          tone: 'band-high',
          items: [
            { id: 'pop-deob', icon: '◎', label: 'Chart Truth', badge: `${remUnlisted}`, badgeTone: remUnlisted > 50 ? 'critical' : 'optimal', tone: 'critical', tooltip: 'Chart Truth vs. Clinical Reality — 184 unlisted chronic conditions' },
            { id: 'pop-prevention', icon: '◐', label: 'Care Pillars', badge: `${sim.metrics.avgSpecificSim}%`, badgeTone: sim.metrics.avgSpecificSim >= 70 ? 'optimal' : 'caution', tone: 'info', tooltip: 'Dual-Ring General Prevention & Disease-Modifying Chronic Pillars' }
          ]
        },
        {
          label: 'Outreach & Context',
          tone: 'band-context',
          items: [
            { id: 'pop-outreach', icon: '⇄', label: 'Team Delegation', badge: `${popState.activeProtocols.size || 5}`, badgeTone: popState.activeProtocols.size ? 'optimal' : 'nominal', tone: 'optimal', tooltip: 'Async silent deteriorators & RN/PharmD standing-order batch protocols' },
            { id: 'pop-vbc', icon: '★', label: 'Stars & RAF', badge: `${sim.metrics.projStars.toFixed(1)}★`, badgeTone: sim.metrics.projStars >= 4.4 ? 'optimal' : 'nominal', tone: 'info', tooltip: 'Nice-to-know Value-Based Quality Stars & HCC/RAF capture metrics' }
          ]
        }
      ]
    };
  }

  /* ===== EXECUTIVE KPI STRIP ===== */
  function renderHeaderKPIs(sim) {
    const host = document.getElementById('pop-kpi-strip');
    if (!host) return;
    const m = sim.metrics;
    const hasSim = sim.hasSimulation;

    host.innerHTML = `
      <div class="neo-well pop-kpi-card">
        <div class="pop-kpi-lbl"><span>Modifiable Events (10Y)</span><span class="beacon ${hasSim ? 'optimal' : 'critical'}"></span></div>
        <div class="pop-kpi-val mono" style="color:${hasSim ? 'var(--sig-optimal)' : 'var(--sig-critical)'};">
          ${hasSim ? `-${m.projEventsAverted}` : `${PANEL_METADATA.baselineEventsAverted10Yr}`}
          <span style="font-size:10px; color:var(--text-muted); font-weight:600;">${hasSim ? 'averted' : 'preventable'}</span>
        </div>
        <div class="pop-kpi-sub mono">${hasSim ? `${m.remainingPreventableEvents} residual · ${m.totalPatientsTouched} pts` : 'CVD · Renal · Early Cancer'}</div>
      </div>

      <div class="neo-well pop-kpi-card">
        <div class="pop-kpi-lbl"><span>Chart Truth Accuracy</span><span class="beacon ${m.projAccuracy >= 80 ? 'optimal' : 'caution'}"></span></div>
        <div class="pop-kpi-val mono" style="color:${hasSim && m.projAccuracy > 75 ? 'var(--sig-optimal)' : 'var(--sig-caution)'};">
          ${hasSim ? `${m.projAccuracy}%` : `${PANEL_METADATA.baselineChartAccuracyPct}%`}
        </div>
        <div class="pop-kpi-sub mono">${hasSim ? `Base 58.4% · +$${m.projRafCaptured.toFixed(2)} RAF` : `${m.baseUnlisted} unlisted dx w/ EHR proof`}</div>
      </div>

      <div class="neo-well pop-kpi-card">
        <div class="pop-kpi-lbl"><span>Active Safety Hazards</span><span class="beacon ${m.openHarmsCount === 0 ? 'optimal' : 'critical'} pulse"></span></div>
        <div class="pop-kpi-val mono" style="color:${m.openHarmsCount === 0 ? 'var(--sig-optimal)' : 'var(--sig-critical)'};">
          ${m.openHarmsCount}
          <span style="font-size:10px; color:var(--text-muted); font-weight:600;">/ ${m.totalBaseHarms} pts</span>
        </div>
        <div class="pop-kpi-sub">${m.openHarmsCount === 0 ? 'All 4 harm clusters mitigated' : '4 live clusters · Top priority'}</div>
      </div>

      <div class="neo-well pop-kpi-card">
        <div class="pop-kpi-lbl"><span>Quality Stars · Pillars</span><span class="beacon ${m.projStars >= 4.4 ? 'optimal' : 'info'}"></span></div>
        <div class="pop-kpi-val mono" style="color:${hasSim && m.projStars >= 4.3 ? 'var(--sig-optimal)' : 'var(--sig-info)'};">
          ${hasSim ? m.projStars.toFixed(1) : PANEL_METADATA.baselineQualityStars.toFixed(1)}★
        </div>
        <div class="pop-kpi-sub mono">Gen ${hasSim ? m.avgGeneralSim : m.avgGeneralBase}% · Pillars ${hasSim ? m.avgSpecificSim : m.avgSpecificBase}%</div>
      </div>
    `;
  }

  /* ===== REUSABLE BUILDING BLOCKS ===== */
  function buildHarmStripHTML(sim) {
    const lens = getActiveLens();
    return `
      <section class="harm-strip" id="pop-harm-strip" aria-label="Active Safety Clusters">
        ${HARM_CLUSTERS.map((h) => {
          const cleared = sim.clearedHarmIds.has(h.id);
          const isActive = lens && lens.type === 'harm' && lens.id === h.id;
          return `
            <div class="harm-card ${cleared ? 'is-cleared' : ''} ${isActive ? 'is-lens-active' : ''}" data-harm-id="${h.id}">
              <div class="harm-top">
                <span class="sig-chip ${cleared ? 'optimal' : 'critical'}" style="font-size:9px; padding:1.5px 6px;">
                  ${cleared ? '✓ MITIGATED' : '⚠ LIVE HARM'}
                </span>
                <span class="harm-count mono">${cleared ? '0' : h.count} pts</span>
              </div>
              <div class="harm-title">${h.title}</div>
              <div class="harm-meta">${h.impact} · <strong>${h.owner}</strong></div>
            </div>
          `;
        }).join('')}
      </section>
    `;
  }

  function wireHarmStrip() {
    const host = document.getElementById('pop-harm-strip');
    if (!host) return;
    host.querySelectorAll('[data-harm-id]').forEach((el) => {
      const id = el.dataset.harmId;
      const item = HARM_CLUSTERS.find((h) => h.id === id);
      el.addEventListener('mouseenter', () => {
        popState.hoverLens = { type: 'harm', id, label: `Harm Cluster: ${item.title} (${item.count} pts)` };
        refreshInteractiveSubset();
      });
      el.addEventListener('mouseleave', () => {
        popState.hoverLens = null;
        refreshInteractiveSubset();
      });
      el.addEventListener('click', () => {
        popState.pinnedLens = (popState.pinnedLens?.type === 'harm' && popState.pinnedLens.id === id)
          ? null
          : { type: 'harm', id, label: `Harm Cluster: ${item.title}` };
        renderActiveSection();
      });
    });
  }

  function buildQueueRowsHTML(patients) {
    if (!patients.length) {
      return `<div style="padding:20px; text-align:center; color:var(--text-muted); font-size:11.5px;">No matching patients in this slice. Clear filter to view all prioritized patients.</div>`;
    }
    return patients.map((p) => {
      const levColor = p.leverage >= 88 ? 'var(--sig-critical)' : p.leverage >= 70 ? 'var(--sig-caution)' : 'var(--sig-info)';
      const isDrill = Boolean(p.drilldownId);
      const cleanName = p.name.replace(` (${p.ageSex})`, '');
      return `
        <article class="queue-row ${isDrill ? 'has-drilldown' : ''} ${popState.hoveredPatientId === p.id ? 'is-hovered' : ''}" data-queue-pt="${p.id}">
          <div class="leverage-dial" title="Composite Clinical Leverage Score">
            <span class="lv-num mono" style="color:${levColor};">${p.leverage}</span>
            <span class="lv-lbl">LEV</span>
          </div>
          <div class="queue-main">
            <div class="queue-top-line">
              <span class="queue-pt-name">${cleanName}</span>
              <span class="mono" style="font-size:10.5px; color:var(--text-muted);">${p.ageSex}</span>
              <span class="sig-chip ${p.cadence === 'today' ? 'info' : 'caution'} mono" style="font-size:9px; padding:1px 6px;">${p.visitLabel}</span>
              ${p.unlistedCount > 0 ? `<span class="sig-chip critical mono" style="font-size:9px; padding:1px 6px;">+${p.unlistedCount} Unlisted</span>` : ''}
              <span class="mono" style="font-size:9.8px; color:var(--text-muted);">${p.velocityTag}</span>
            </div>
            <div class="queue-headline">${p.headline}</div>
            <div class="queue-next mono">Next: ${p.nextAction}</div>
          </div>
          <div class="queue-actions">
            ${isDrill
              ? `<button class="neo-btn neo-btn-optimal" data-drill-btn="${p.drilldownId}" type="button" style="padding:4px 10px; font-size:10.5px;">Drill Down →</button>`
              : `<button class="neo-btn" data-outreach-btn="${p.id}" type="button" style="padding:4px 9px; font-size:10px;">Queue ${p.owner.split(' ')[0]}</button>`}
            <span class="mono" style="font-size:9.5px; color:var(--text-muted);">${p.owner}</span>
          </div>
        </article>
      `;
    }).join('');
  }

  function wireQueueRows() {
    document.querySelectorAll('#pop-section-stage [data-queue-pt]').forEach((row) => {
      const id = row.dataset.queuePt;
      const pt = PANEL_PATIENTS.find((p) => p.id === id);
      row.addEventListener('mouseenter', () => {
        popState.hoveredPatientId = id;
        renderMatrixOnly();
        renderMatrixHoverCard();
      });
      row.addEventListener('click', () => {
        if (pt?.drilldownId) onDrillDown(pt.drilldownId);
      });
    });

    document.querySelectorAll('#pop-section-stage [data-drill-btn]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onDrillDown(btn.dataset.drillBtn);
      });
    });

    document.querySelectorAll('#pop-section-stage [data-outreach-btn]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const pt = PANEL_PATIENTS.find((p) => p.id === btn.dataset.outreachBtn);
        if (pt) showToast(`Queued ${pt.name} for ${pt.owner}: ${pt.nextAction}`);
      });
    });
  }

  function renderMatrixHoverCard() {
    const host = document.getElementById('matrix-hover-card');
    if (!host) return;
    const pt = PANEL_PATIENTS.find((p) => p.id === popState.hoveredPatientId) || PANEL_PATIENTS[0];
    const cleanName = pt.name.replace(` (${pt.ageSex})`, '');
    host.innerHTML = `
      <div class="mh-info">
        <div class="mh-top">
          <span class="beacon ${pt.harmIds.length ? 'critical' : 'info'}"></span>
          <span class="mh-name">${cleanName} (${pt.ageSex})</span>
          <span class="sig-chip ${pt.cadence === 'today' ? 'info' : 'caution'} mono" style="font-size:9.2px;">${pt.visitLabel}</span>
          <span class="sig-chip critical mono" style="font-size:9.2px;">Leverage ${pt.leverage}</span>
          <span class="mono" style="font-size:10px; color:var(--text-muted);">${pt.velocityTag}</span>
        </div>
        <div class="mh-headline">${pt.headline}</div>
      </div>
      ${pt.drilldownId
        ? `<button class="neo-btn neo-btn-optimal" id="btn-mh-drill" type="button" style="flex-shrink:0;">Open Organ Cockpit →</button>`
        : `<span class="sig-chip nominal mono" style="flex-shrink:0;">Owner: ${pt.owner}</span>`}
    `;
    document.getElementById('btn-mh-drill')?.addEventListener('click', () => onDrillDown(pt.drilldownId));
  }

  function renderMatrixOnly() {
    const host = document.getElementById('pop-matrix-svg');
    if (!host) return;
    const sim = getSim();
    const matched = filterPanelPatients({ cadence: 'all', lens: getActiveLens() });
    const matchSet = new Set(matched.map((p) => p.id));
    const rect = host.getBoundingClientRect();
    const dims = (rect.width > 120 && rect.height > 120) ? { width: rect.width, height: rect.height } : null;
    host.innerHTML = renderLeverageMatrixSVG(PANEL_PATIENTS, matchSet, popState.hoveredPatientId, sim.clearedHarmIds, dims);

    host.querySelectorAll('[data-matrix-pt]').forEach((node) => {
      const id = node.dataset.matrixPt;
      const pt = PANEL_PATIENTS.find((p) => p.id === id);
      node.addEventListener('mouseenter', () => {
        popState.hoveredPatientId = id;
        renderMatrixHoverCard();
        document.querySelectorAll('#pop-section-stage [data-queue-pt]').forEach((r) => r.classList.toggle('is-hovered', r.dataset.queuePt === id));
      });
      node.addEventListener('click', () => {
        if (pt?.drilldownId) onDrillDown(pt.drilldownId);
        else if (pt) showToast(`${pt.name} queued for ${pt.owner}`);
      });
    });
  }

  function observeMatrixResize() {
    if (matrixResizeObserver) {
      matrixResizeObserver.disconnect();
      matrixResizeObserver = null;
    }
    const host = document.getElementById('pop-matrix-svg');
    if (!host || typeof ResizeObserver === 'undefined') return;
    matrixResizeObserver = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (!box || box.width < 120 || box.height < 120) return;
      const key = `${Math.round(box.width / 8)}x${Math.round(box.height / 8)}`;
      if (key === lastMatrixAspectKey) return;
      lastMatrixAspectKey = key;
      renderMatrixOnly();
    });
    matrixResizeObserver.observe(host);
  }

  function refreshInteractiveSubset() {
    const lens = getActiveLens();
    const matched = filterPanelPatients({
      cadence: popState.activeSection === 'pop-huddle' ? 'today' : popState.activeSection === 'pop-outreach' ? 'async' : 'all',
      lens
    });
    if (matched.length > 0 && !matched.some((p) => p.id === popState.hoveredPatientId)) {
      popState.hoveredPatientId = matched[0].id;
    }

    const qHost = document.getElementById('pop-queue-list');
    const qCount = document.getElementById('pop-queue-count');
    if (qCount) qCount.textContent = `${matched.length} PATIENTS`;
    if (qHost) {
      qHost.innerHTML = buildQueueRowsHTML(matched);
      wireQueueRows();
    }

    const filterChip = document.getElementById('pop-active-filter-chip');
    if (filterChip) {
      if (lens) {
        filterChip.style.display = 'inline-flex';
        filterChip.innerHTML = `<span>${lens.label} (${matched.length})</span>${popState.pinnedLens ? `<button id="btn-clear-lens" type="button" style="background:none;border:none;color:inherit;cursor:pointer;font-weight:800;margin-left:4px;">×</button>` : ''}`;
        document.getElementById('btn-clear-lens')?.addEventListener('click', (e) => {
          e.stopPropagation();
          popState.pinnedLens = null;
          renderActiveSection();
        });
      } else {
        filterChip.style.display = 'none';
      }
    }

    renderMatrixOnly();
    renderMatrixHoverCard();
  }

  function buildBatchProtocolsHTML(filterIds = null) {
    const list = filterIds ? BATCH_PROTOCOLS.filter((p) => filterIds.includes(p.id)) : BATCH_PROTOCOLS;
    return list.map((pr) => {
      const on = popState.activeProtocols.has(pr.id);
      return `
        <div class="sim-item ${on ? 'is-enabled' : ''}" data-proto-id="${pr.id}" title="${pr.summary}">
          <div class="sim-top">
            <div>
              <div class="sim-title">${pr.title}</div>
              <div class="mono" style="font-size:9.5px; color:var(--text-muted); margin-top:1px;">${pr.owner} · ${pr.cohortSize} pts</div>
            </div>
            <div class="sim-switch" aria-hidden="true"></div>
          </div>
          <div style="font-size:10.5px; color:var(--text-secondary); margin-top:4px; line-height:1.34;">${pr.summary}</div>
          <div class="sim-impact-tags">
            ${pr.tags.map((t) => `<span class="sim-tag mono" style="${t.tone === 'info' ? 'color:var(--sig-info);' : ''}">${t.label}</span>`).join('')}
          </div>
        </div>
      `;
    }).join('');
  }

  function wireBatchProtocols() {
    document.querySelectorAll('#pop-section-stage [data-proto-id]').forEach((el) => {
      const id = el.dataset.protoId;
      el.addEventListener('mouseenter', () => {
        popState.previewProtocolId = id;
        const sim = getSim();
        renderHeaderKPIs(sim);
        renderMatrixOnly();
        renderCoverageRadarInPlace(sim);
      });
      el.addEventListener('mouseleave', () => {
        popState.previewProtocolId = null;
        const sim = getSim();
        renderHeaderKPIs(sim);
        renderMatrixOnly();
        renderCoverageRadarInPlace(sim);
      });
      el.addEventListener('click', () => toggleProtocol(id));
    });
  }

  function renderCoverageRadarInPlace(sim) {
    const svgHost = document.getElementById('pop-cov-radar-svg');
    if (svgHost) {
      svgHost.innerHTML = renderPanelCoverageRadarSVG(sim.sectors, popState.hoveredSectorId, sim);
      svgHost.querySelectorAll('[data-cov-id]').forEach((el) => {
        const id = el.dataset.covId;
        const sec = sim.sectors.find((s) => s.id === id);
        el.addEventListener('mouseenter', () => {
          popState.hoveredSectorId = id;
          popState.hoverLens = { type: 'cov', id, label: `${sec.label} (${sec.pct}% · ${sec.openGaps} gaps)` };
          renderCoverageFocusCard(getSim());
          refreshInteractiveSubset();
        });
        el.addEventListener('mouseleave', () => {
          popState.hoverLens = null;
          refreshInteractiveSubset();
        });
      });
    }
    renderCoverageFocusCard(sim);
  }

  function renderCoverageFocusCard(sim) {
    const host = document.getElementById('pop-cov-focus');
    if (!host) return;
    const sec = sim.sectors.find((s) => s.id === popState.hoveredSectorId) || sim.sectors[0];
    const pctColor = sec.simPct >= 75 ? 'var(--sig-optimal)' : sec.simPct >= 55 ? 'var(--sig-caution)' : 'var(--sig-critical)';
    host.innerHTML = `
      <div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:5px;">
          <span class="sig-chip ${sec.ring === 'general' ? 'info' : 'violet'}" style="font-size:9px; padding:1px 6px;">${sec.ring === 'general' ? 'OUTER · GENERAL' : 'INNER · PILLAR'}</span>
          <span class="mono" style="font-size:10px; color:var(--text-muted);">${sec.authority}</span>
        </div>
        <div style="font-size:12.5px; font-weight:750; margin-top:5px; color:var(--text-primary);">${sec.label}</div>
        <div class="mono" style="font-size:18px; font-weight:800; color:${pctColor}; margin-top:2px;">
          ${sec.deltaPct > 0 ? `${sec.pct}% → ${sec.simPct}%` : `${sec.pct}%`}
          <span style="font-size:10px; color:var(--text-muted); font-weight:600;">Goal ${sec.target}%</span>
        </div>
        <p style="font-size:10.8px; color:var(--text-secondary); margin-top:4px; line-height:1.38;">${sec.detail}</p>
      </div>
      <div class="mono" style="font-size:10px; color:var(--sig-caution); padding-top:6px; border-top:1px solid var(--border-subtle);">
        ${sec.openGaps} open gaps / ${sec.eligible} eligible adults
      </div>
    `;
  }

  /* ===== RENDER THE 7 PRIORITY-ORDERED POPULATION VIEWS ===== */
  function renderActiveSection() {
    const stage = document.getElementById('pop-section-stage');
    if (!stage) return;
    if (matrixResizeObserver) {
      matrixResizeObserver.disconnect();
      matrixResizeObserver = null;
    }
    const sim = getSim();
    const sec = popState.activeSection;

    if (sec === 'pop-command') {
      const matched = filterPanelPatients({ cadence: 'all', lens: getActiveLens() });
      stage.innerHTML = `
        ${buildHarmStripHTML(sim)}
        <div class="split-2col-wide-left pop-command-grid">
          <section class="neo-surface matrix-card">
            <div class="panel-hdr" style="margin-bottom:0;">
              <div class="panel-title-group">
                <span class="beacon critical"></span>
                <div>
                  <div class="panel-eyebrow">Deterioration Velocity × Modifiable Impact</div>
                  <h2 class="panel-title">Actionable Clinical Leverage Matrix</h2>
                </div>
              </div>
              <div class="ergo-row">
                <span class="sig-chip info mono" id="pop-active-filter-chip" style="display:none; font-size:9.5px;"></span>
                <span class="sig-chip info mono" style="font-size:9.5px;">◯ Organ Drill-Down</span>
                <span class="sig-chip critical mono" style="font-size:9.5px;">● Live Harm</span>
              </div>
            </div>
            <div class="matrix-svg-host" id="pop-matrix-svg"></div>
            <div class="neo-well matrix-hover-card" id="matrix-hover-card"></div>
          </section>

          <section class="neo-surface queue-card">
            <div class="panel-hdr" style="margin-bottom:0;">
              <div class="panel-title-group">
                <span class="beacon caution"></span>
                <div>
                  <div class="panel-eyebrow">Ranked by Clinical Leverage</div>
                  <h2 class="panel-title">Most Immediately Actionable</h2>
                </div>
              </div>
              <span class="sig-chip info mono" id="pop-queue-count">${matched.length} PATIENTS</span>
            </div>
            <div class="queue-list" id="pop-queue-list">${buildQueueRowsHTML(matched)}</div>
          </section>
        </div>
      `;
      wireHarmStrip();
      lastMatrixAspectKey = '';
      refreshInteractiveSubset();
      observeMatrixResize();
      requestAnimationFrame(() => renderMatrixOnly());
      return;
    }

    if (sec === 'pop-safety') {
      const safetyPts = PANEL_PATIENTS.filter((p) => p.harmIds.length > 0 && (!getActiveLens() || p.harmIds.includes(getActiveLens().id)))
        .sort((a, b) => b.leverage - a.leverage);
      stage.innerHTML = `
        ${buildHarmStripHTML(sim)}
        <div class="split-2col-wide-left">
          <section class="neo-surface queue-card">
            <div class="panel-hdr" style="margin-bottom:0;">
              <div class="panel-title-group">
                <span class="beacon critical pulse"></span>
                <div>
                  <div class="panel-eyebrow">Priority Band I · Immediate Patient Safety</div>
                  <h2 class="panel-title">Active Iatrogenic &amp; Red-Flag Patient Queue</h2>
                </div>
              </div>
              <span class="sig-chip critical mono" id="pop-queue-count">${safetyPts.length} SAFETY CASES</span>
            </div>
            <div class="queue-list" id="pop-queue-list" style="max-height:470px;">${buildQueueRowsHTML(safetyPts)}</div>
          </section>

          <section class="neo-surface batch-card">
            <div class="panel-hdr" style="margin-bottom:0;">
              <div class="panel-title-group">
                <span class="beacon optimal"></span>
                <div>
                  <div class="panel-eyebrow">1-Gesture Safety Mitigation</div>
                  <h2 class="panel-title">Rapid Safety Protocols</h2>
                </div>
              </div>
              <span class="sig-chip optimal mono">PharmD · GI</span>
            </div>
            <div class="sim-list">${buildBatchProtocolsHTML(['proto-deprescribe', 'proto-gi-fasttrack', 'proto-ckm-pillars'])}</div>
          </section>
        </div>
      `;
      wireHarmStrip();
      wireQueueRows();
      wireBatchProtocols();
      return;
    }

    if (sec === 'pop-huddle') {
      const todayPts = filterPanelPatients({ cadence: 'today', lens: null });
      stage.innerHTML = `
        <section class="neo-surface queue-card">
          <div class="panel-hdr" style="margin-bottom:0;">
            <div class="panel-title-group">
              <span class="beacon info"></span>
              <div>
                <div class="panel-eyebrow">Sun · Dec 20 · 18 Scheduled Visits (7 High-Leverage)</div>
                <h2 class="panel-title">Today's Pre-Visit Huddle Queue</h2>
              </div>
            </div>
            <span class="sig-chip info mono">${todayPts.length} PRIORITIZED VISITS</span>
          </div>
          <div class="queue-list" style="max-height:560px;">${buildQueueRowsHTML(todayPts)}</div>
        </section>
      `;
      wireQueueRows();
      return;
    }

    if (sec === 'pop-deob') {
      const maxEv = Math.max(...sim.deobRows.map((r) => r.evidenced));
      const remUnlisted = sim.deobRows.reduce((s, r) => s + r.simUnlisted, 0);
      const lens = getActiveLens();
      const unlistedPts = PANEL_PATIENTS.filter((p) => p.unlistedCount > 0 && (!lens || lens.type !== 'deob' || p.deobIds.includes(lens.id)))
        .sort((a, b) => b.unlistedCount - a.unlistedCount || b.leverage - a.leverage);

      stage.innerHTML = `
        <div class="split-2col">
          <section class="neo-surface deob-panel">
            <div class="panel-hdr" style="margin-bottom:0;">
              <div class="panel-title-group">
                <span class="beacon critical pulse"></span>
                <div>
                  <div class="panel-eyebrow">Panel Problem List Reconciliation · 1,648 Adults</div>
                  <h2 class="panel-title">Chart Truth vs. Clinical Reality</h2>
                </div>
              </div>
              <span class="sig-chip ${remUnlisted < 50 ? 'optimal' : 'critical'} mono" id="pop-unlisted-badge">
                ${remUnlisted < sim.metrics.baseUnlisted ? `${remUnlisted} Remaining` : `${remUnlisted} Unlisted`}
              </span>
            </div>
            <div class="neo-well" style="padding:8px 10px; font-size:10.5px; color:var(--text-secondary);">
              <strong style="color:var(--text-primary);">Solid bar:</strong> Coded in Host EHR ·
              <strong style="color:var(--sig-critical);">Striped ghost:</strong> Chart-evidenced diagnosis missing from problem list. Click any condition to filter patients.
            </div>
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${sim.deobRows.map((row) => {
                const docPct = (row.documented / maxEv) * 100;
                const recPct = ((row.simDocumented - row.documented) / maxEv) * 100;
                const ghostPct = (row.simUnlisted / maxEv) * 100;
                const isActive = lens && lens.type === 'deob' && lens.id === row.id;
                return `
                  <div class="deob-row ${isActive ? 'is-lens-active' : ''}" data-deob-id="${row.id}">
                    <div class="deob-row-top">
                      <span class="deob-cond-name">${row.condition}</span>
                      <span class="sig-chip ${row.simUnlisted < row.unlisted ? 'optimal' : row.severity} mono" style="font-size:9.5px; padding:1px 6px;">
                        ${row.simUnlisted === 0 ? '✓ Synced' : `+${row.simUnlisted} Unlisted`}
                      </span>
                    </div>
                    <div class="deob-bar-track">
                      <div class="deob-bar-doc" style="width:${docPct.toFixed(1)}%;"></div>
                      ${recPct > 0 ? `<div class="deob-bar-recovered" style="width:${recPct.toFixed(1)}%;"></div>` : ''}
                      ${ghostPct > 0 ? `<div class="deob-bar-ghost ${row.severity}" style="width:${ghostPct.toFixed(1)}%;"></div>` : ''}
                    </div>
                    <div class="deob-row-foot mono">
                      <span>EHR ${row.simDocumented} / Evidenced ${row.evidenced}</span>
                      <span style="color:var(--sig-info);">${row.hccImpact}</span>
                    </div>
                    <div style="font-size:10px; color:var(--text-muted);">${row.signal}</div>
                  </div>
                `;
              }).join('')}
            </div>
          </section>

          <div style="display:flex; flex-direction:column; gap:12px;">
            <section class="neo-surface batch-card">
              <div class="panel-hdr" style="margin-bottom:0;">
                <div class="panel-title-group">
                  <span class="beacon optimal"></span>
                  <div>
                    <div class="panel-eyebrow">One-Click Pre-Visit Problem Reconciliation</div>
                    <h2 class="panel-title">Close Panel Chart-Truth Gap</h2>
                  </div>
                </div>
              </div>
              <div class="sim-list">${buildBatchProtocolsHTML(['proto-chart-truth'])}</div>
            </section>

            <section class="neo-surface queue-card">
              <div class="panel-hdr" style="margin-bottom:0;">
                <div class="panel-title-group">
                  <span class="beacon critical"></span>
                  <div>
                    <div class="panel-eyebrow">Evidence-Verified Missing Conditions</div>
                    <h2 class="panel-title">Patients With Unlisted Conditions</h2>
                  </div>
                </div>
                <span class="sig-chip critical mono">${unlistedPts.length} PATIENTS</span>
              </div>
              <div class="queue-list" id="pop-queue-list" style="max-height:360px;">${buildQueueRowsHTML(unlistedPts)}</div>
            </section>
          </div>
        </div>
      `;

      stage.querySelectorAll('[data-deob-id]').forEach((el) => {
        const id = el.dataset.deobId;
        const row = sim.deobRows.find((r) => r.id === id);
        el.addEventListener('click', () => {
          popState.pinnedLens = (popState.pinnedLens?.type === 'deob' && popState.pinnedLens.id === id)
            ? null
            : { type: 'deob', id, label: `Unlisted: ${row.condition}` };
          renderActiveSection();
        });
      });
      wireQueueRows();
      wireBatchProtocols();
      return;
    }

    if (sec === 'pop-prevention') {
      const lens = getActiveLens();
      const gapPts = filterPanelPatients({ cadence: 'all', lens: lens?.type === 'cov' ? lens : null });
      stage.innerHTML = `
        <div class="split-2col">
          <section class="neo-surface cov-card">
            <div class="panel-hdr" style="margin-bottom:0;">
              <div class="panel-title-group">
                <span class="beacon info"></span>
                <div>
                  <div class="panel-eyebrow">Outer: General USPSTF/ACIP · Inner: Disease-Modifying Pillars</div>
                  <h2 class="panel-title">Dual-Ring Panel Coverage Radar</h2>
                </div>
              </div>
              <span class="sig-chip info mono">Hover Sector = Filter</span>
            </div>

            <div class="cov-stage">
              <div class="cov-svg-wrap" id="pop-cov-radar-svg"></div>
              <div class="neo-well radar-focus-readout" id="pop-cov-focus"></div>
            </div>

            <div class="cov-sector-chips" id="pop-cov-chips">
              ${sim.sectors.map((s) => {
                const tone = s.simPct >= 75 ? 'var(--sig-optimal)' : s.simPct >= 55 ? 'var(--sig-caution)' : 'var(--sig-critical)';
                const isAct = lens && lens.type === 'cov' && lens.id === s.id;
                return `
                  <div class="cov-chip-row ${isAct ? 'is-lens-active' : ''}" data-cov-chip="${s.id}">
                    <span style="color:var(--text-primary); font-weight:650;">${s.label}</span>
                    <span class="mono" style="color:${tone}; font-weight:750;">${s.deltaPct > 0 ? `${s.pct}→${s.simPct}%` : `${s.pct}%`}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </section>

          <div style="display:flex; flex-direction:column; gap:12px;">
            <section class="neo-surface batch-card">
              <div class="panel-hdr" style="margin-bottom:0;">
                <div class="panel-title-group">
                  <span class="beacon optimal"></span>
                  <div>
                    <div class="panel-eyebrow">Standing-Order Gap Closure</div>
                    <h2 class="panel-title">Prevention &amp; Pillar Protocols</h2>
                  </div>
                </div>
              </div>
              <div class="sim-list">${buildBatchProtocolsHTML(['proto-ckm-pillars', 'proto-prev-outreach'])}</div>
            </section>

            <section class="neo-surface queue-card">
              <div class="panel-hdr" style="margin-bottom:0;">
                <div class="panel-title-group">
                  <span class="beacon caution"></span>
                  <div>
                    <div class="panel-eyebrow">Open Guideline Gap Cohort</div>
                    <h2 class="panel-title">Actionable Gap-Closure Patients</h2>
                  </div>
                </div>
                <span class="sig-chip info mono" id="pop-queue-count">${gapPts.length} PATIENTS</span>
              </div>
              <div class="queue-list" id="pop-queue-list" style="max-height:310px;">${buildQueueRowsHTML(gapPts.slice(0, 10))}</div>
            </section>
          </div>
        </div>
      `;
      renderCoverageRadarInPlace(sim);
      stage.querySelectorAll('[data-cov-chip]').forEach((el) => {
        const id = el.dataset.covChip;
        const s = sim.sectors.find((x) => x.id === id);
        el.addEventListener('mouseenter', () => {
          popState.hoveredSectorId = id;
          popState.hoverLens = { type: 'cov', id, label: `${s.label} (${s.pct}%)` };
          renderCoverageRadarInPlace(getSim());
          refreshInteractiveSubset();
        });
        el.addEventListener('mouseleave', () => {
          popState.hoverLens = null;
          refreshInteractiveSubset();
        });
        el.addEventListener('click', () => {
          popState.pinnedLens = (popState.pinnedLens?.type === 'cov' && popState.pinnedLens.id === id) ? null : { type: 'cov', id, label: s.label };
          renderActiveSection();
        });
      });
      wireQueueRows();
      wireBatchProtocols();
      return;
    }

    if (sec === 'pop-outreach') {
      const asyncPts = filterPanelPatients({ cadence: 'async', lens: null });
      const activeCount = popState.activeProtocols.size;
      stage.innerHTML = `
        <div class="split-2col">
          <section class="neo-surface batch-card">
            <div class="panel-hdr" style="margin-bottom:0;">
              <div class="panel-title-group">
                <span class="beacon optimal"></span>
                <div>
                  <div class="panel-eyebrow">RN · PharmD · Pre-Visit Standing Orders</div>
                  <h2 class="panel-title">Care-Team Batch Standing Protocols</h2>
                </div>
              </div>
              <span class="sig-chip optimal mono">${activeCount} / ${BATCH_PROTOCOLS.length} Queued</span>
            </div>
            ${activeCount > 0 ? `
              <div class="next-step-handoff">
                <div class="handoff-top">
                  <span class="handoff-title"><span class="beacon optimal pulse"></span>${activeCount} Protocol${activeCount > 1 ? 's' : ''} Queued in Panel To-Do Dock (${sim.metrics.totalPatientsTouched} pts)</span>
                  <span class="mono" style="font-size:10.5px; color:var(--sig-optimal); font-weight:750;">-${sim.metrics.projEventsAverted} Events · ${sim.metrics.projStars.toFixed(1)}★</span>
                </div>
                <div class="handoff-desc">Next step: Review role assignments &amp; morning huddle brief, then dispatch directly to RN/PharmD EHR workqueues.</div>
                <div class="handoff-actions">
                  <button class="neo-btn neo-btn-optimal" id="btn-pop-handoff-review" type="button">Review Huddle &amp; Dispatch →</button>
                  <button class="neo-btn" id="btn-pop-handoff-clear" type="button">Clear Selection</button>
                </div>
              </div>
            ` : ''}
            <div class="sim-list">${buildBatchProtocolsHTML()}</div>
          </section>

          <section class="neo-surface queue-card">
            <div class="panel-hdr" style="margin-bottom:0;">
              <div class="panel-title-group">
                <span class="beacon caution"></span>
                <div>
                  <div class="panel-eyebrow">Unscheduled / Between-Visit Silent Deteriorators</div>
                  <h2 class="panel-title">Asynchronous Outreach Queue</h2>
                </div>
              </div>
              <span class="sig-chip caution mono">${asyncPts.length} UNSCHEDULED</span>
            </div>
            <div class="queue-list" id="pop-queue-list" style="max-height:520px;">${buildQueueRowsHTML(asyncPts)}</div>
          </section>
        </div>
      `;
      document.getElementById('btn-pop-handoff-review')?.addEventListener('click', () => togglePopDrawer(true));
      document.getElementById('btn-pop-handoff-clear')?.addEventListener('click', () => {
        popState.activeProtocols.clear();
        const fresh = getSim();
        renderHeaderKPIs(fresh);
        renderActiveSection();
        renderDelegationDock();
        onRailSync?.();
      });
      wireBatchProtocols();
      wireQueueRows();
      return;
    }

    // pop-vbc (Bottom Nice-to-Know: Value-Based Stars, RAF & Executive Context)
    const m = sim.metrics;
    stage.innerHTML = `
      <div class="split-3col">
        <div class="neo-surface telemetry-card">
          <div class="panel-eyebrow">CMS Quality Performance</div>
          <div class="mono" style="font-size:28px; font-weight:800; color:${m.projStars >= 4.4 ? 'var(--sig-optimal)' : 'var(--sig-info)'};">
            ${PANEL_METADATA.baselineQualityStars.toFixed(1)}★ → ${m.projStars.toFixed(1)}★
          </div>
          <p style="font-size:11px; color:var(--text-secondary);">Projected Medicare Advantage / MSSP Star Rating once queued RN standing orders &amp; CKM pillars execute.</p>
        </div>
        <div class="neo-surface telemetry-card">
          <div class="panel-eyebrow">HCC / RAF Accuracy Recovery</div>
          <div class="mono" style="font-size:28px; font-weight:800; color:var(--sig-optimal);">+$${m.projRafCaptured.toFixed(2)} <span style="font-size:12px; color:var(--text-muted);">/ +$0.14 max</span></div>
          <p style="font-size:11px; color:var(--text-secondary);">Purely evidence-backed recapture from clinically verified unlisted CKD, T2DM, AFib, and HFpEF — zero upcoding.</p>
        </div>
        <div class="neo-surface telemetry-card">
          <div class="panel-eyebrow">Clinical Value Yield (10-Yr)</div>
          <div class="mono" style="font-size:28px; font-weight:800; color:var(--sig-info);">${m.projEventsAverted} <span style="font-size:12px; color:var(--text-muted);">events averted</span></div>
          <p style="font-size:11px; color:var(--text-secondary);">Estimated major MI, stroke, ESKD dialysis starts, and late-stage cancers prevented across 1,648 adults.</p>
        </div>
      </div>

      <section class="neo-surface telemetry-card">
        <div class="panel-hdr" style="margin-bottom:4px;">
          <div class="panel-title-group">
            <span class="beacon info"></span>
            <div>
              <div class="panel-eyebrow">Nice-to-Know Operational Benchmark</div>
              <h2 class="panel-title">Quality Measure &amp; Disease-Pillar Breakdown</h2>
            </div>
          </div>
        </div>
        <table class="clinical-table">
          <thead>
            <tr>
              <th>Guideline Measure</th>
              <th>Authority</th>
              <th>Baseline</th>
              <th>Projected</th>
              <th>Target</th>
              <th>Open Gaps</th>
            </tr>
          </thead>
          <tbody>
            ${sim.sectors.map((s) => `
              <tr>
                <td><strong>${s.label}</strong></td>
                <td class="mono" style="color:var(--text-muted);">${s.authority}</td>
                <td class="mono">${s.pct}%</td>
                <td class="mono" style="color:${s.deltaPct > 0 ? 'var(--sig-optimal)' : 'var(--text-secondary)'}; font-weight:750;">${s.simPct}% ${s.deltaPct > 0 ? `(+${s.deltaPct}%)` : ''}</td>
                <td class="mono">${s.target}%</td>
                <td class="mono" style="color:var(--sig-caution);">${s.openGaps} / ${s.eligible}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </section>
    `;
  }

  /* ===== CLINICIAN-FIRST POPULATION TO-DO & HUDDLE DRAWER (ZERO JSON!) ===== */
  function renderDelegationDock() {
    const activeArr = [...popState.activeProtocols];
    const sim = computePopulationSimulation(activeArr, null);
    const counters = document.getElementById('pop-dock-counters');

    if (counters) {
      counters.innerHTML = `
        <span class="dock-counter-pill mono"><strong>${activeArr.length}</strong> Team Protocols</span>
        <span class="dock-counter-pill mono"><strong>${sim.metrics.totalPatientsTouched}</strong> Patients</span>
        <span class="dock-counter-pill mono" style="border-color:${sim.hasSimulation ? 'var(--sig-optimal-glow)' : 'var(--border-subtle)'}; color:${sim.hasSimulation ? 'var(--sig-optimal)' : 'var(--text-secondary)'};">
          <strong>-${sim.metrics.projEventsAverted}</strong> 10Y Events
        </span>
        <span class="dock-counter-pill mono"><strong>${sim.metrics.projStars.toFixed(1)}★</strong> Stars</span>
      `;
    }

    const commitBtn = document.getElementById('btn-pop-commit');
    if (commitBtn) {
      commitBtn.innerHTML = activeArr.length > 0
        ? `<span>Dispatch ${activeArr.length} Team Protocols to EHR →</span>`
        : `<span>Stage All High-Impact Protocols →</span>`;
    }

    const countEl = document.getElementById('pop-drawer-count');
    if (countEl) countEl.textContent = `${activeArr.length} PROTOCOLS`;

    // Col 1: Clinician-readable grouped delegation checklist
    const listEl = document.getElementById('pop-drawer-items');
    if (listEl) {
      const selected = BATCH_PROTOCOLS.filter((p) => popState.activeProtocols.has(p.id));
      listEl.innerHTML = selected.length
        ? selected.map((pr) => `
            <div class="staged-item-row">
              <div>
                <span class="sig-chip optimal" style="font-size:9px; padding:1px 5px;">${pr.cohortSize} PTS</span>
                <strong style="margin-left:5px;">${pr.title}</strong>
                <div style="font-size:10px; color:var(--text-muted); margin-top:2px;">Assigned: ${pr.owner}</div>
              </div>
              <button class="neo-btn" data-pop-unstage="${pr.id}" style="padding:2px 7px; font-size:10px;" type="button">×</button>
            </div>
          `).join('')
        : `<div style="padding:18px; text-align:center; color:var(--text-muted); font-size:11.5px;">No batch protocols staged yet. Click <strong>⚡ Stage All Team Protocols</strong> or toggle protocols in Delegation view.</div>`;

      listEl.querySelectorAll('[data-pop-unstage]').forEach((b) => {
        b.addEventListener('click', () => toggleProtocol(b.dataset.popUnstage));
      });
    }

    // Col 2: Cleanly formatted Morning Huddle Clinical Action Brief (Human-readable typography!)
    const briefEl = document.getElementById('pop-drawer-brief');
    if (briefEl) {
      const todayUrgent = PANEL_PATIENTS.filter((p) => p.cadence === 'today' && p.leverage >= 75);
      const asyncUrgent = PANEL_PATIENTS.filter((p) => p.cadence === 'async' && p.leverage >= 80);
      briefEl.innerHTML = `
        <div>
          <div class="doc-section-title">Today's Highest-Leverage Visits (${todayUrgent.length})</div>
          ${todayUrgent.map((p) => `
            <div class="doc-bullet">
              <span class="beacon info" style="margin-top:5px;"></span>
              <div><strong>${p.name} (${p.ageSex} · ${p.visitLabel})</strong> — ${p.headline}. <em>Action: ${p.nextAction}</em></div>
            </div>
          `).join('')}
        </div>
        <div>
          <div class="doc-section-title" style="color:var(--sig-critical);">Urgent Async Callbacks Today (${asyncUrgent.length})</div>
          ${asyncUrgent.map((p) => `
            <div class="doc-bullet">
              <span class="beacon critical" style="margin-top:5px;"></span>
              <div><strong>${p.name} (${p.ageSex} · ${p.owner})</strong> — ${p.headline}.</div>
            </div>
          `).join('')}
        </div>
      `;
    }

    // Col 3: Care-Team Workload, Standing-Order Guardrails & Expected Clinical Yield (NO RAW JSON!)
    const impactEl = document.getElementById('pop-drawer-impact');
    if (impactEl) {
      const m = sim.metrics;
      impactEl.innerHTML = `
        <div class="safety-check-item tone-optimal">
          <span class="beacon optimal" style="margin-top:4px;"></span>
          <div><strong>Projected 10-Yr Clinical Yield:</strong> ${m.projEventsAverted} major CVD/CKD/cancer events averted · Quality Stars ${PANEL_METADATA.baselineQualityStars}★ → <strong>${m.projStars.toFixed(1)}★</strong> · Chart Accuracy <strong>${m.projAccuracy}%</strong>.</div>
        </div>
        <div class="safety-check-item tone-info">
          <span class="beacon info" style="margin-top:4px;"></span>
          <div><strong>PharmD Workload:</strong> ${popState.activeProtocols.has('proto-deprescribe') ? '23 safety deprescribing & renal-cap consults (~35 min collaborative protocol)' : '0 tasks queued (23 safety consults available)'}.</div>
        </div>
        <div class="safety-check-item tone-info">
          <span class="beacon info" style="margin-top:4px;"></span>
          <div><strong>RN Care Manager Workload:</strong> ${(popState.activeProtocols.has('proto-prev-outreach') ? 214 : 0) + (popState.activeProtocols.has('proto-gi-fasttrack') ? 6 : 0)} automated standing-order &amp; GI navigation outreach items (zero MD clicks).</div>
        </div>
        <div class="safety-check-item tone-caution">
          <span class="beacon caution" style="margin-top:4px;"></span>
          <div><strong>Standing-Order Safety Guardrail:</strong> All renal-cap adjustments and diagnostic colonoscopy upgrades auto-route final signature to Dr. Rostova; routine FIT/vaccines execute under approved clinic protocol.</div>
        </div>
      `;
    }
  }

  function pulsePopDock() {
    const dock = document.getElementById('pop-staging-dock');
    if (!dock) return;
    dock.classList.remove('dock-pulse-receive');
    void dock.offsetWidth;
    dock.classList.add('dock-pulse-receive');
  }

  function updateActivateAllBtn() {
    onRailSync?.();
  }

  function toggleProtocol(id) {
    const pr = BATCH_PROTOCOLS.find((p) => p.id === id);
    if (!pr) return;
    if (popState.activeProtocols.has(id)) {
      popState.activeProtocols.delete(id);
      showToast(`Removed protocol: ${pr.title}`);
    } else {
      popState.activeProtocols.add(id);
      pulsePopDock();
      showToast(`Queued in Panel To-Do dock: ${pr.cohortSize} pts (${pr.owner})`);
    }
    const sim = getSim();
    renderHeaderKPIs(sim);
    renderActiveSection();
    renderDelegationDock();
    updateActivateAllBtn();
    onRailSync?.();
  }

  function togglePopDrawer(force) {
    const drawer = document.getElementById('pop-staging-drawer');
    popState.drawerOpen = typeof force === 'boolean' ? force : !popState.drawerOpen;
    drawer?.classList.toggle('is-open', popState.drawerOpen);
    document.getElementById('btn-pop-toggle-drawer')?.classList.toggle('is-active', popState.drawerOpen);
    if (popState.drawerOpen) renderDelegationDock();
  }

  function activateAllHighImpactProtocols() {
    const alreadyAll = popState.activeProtocols.size === BATCH_PROTOCOLS.length;
    if (alreadyAll) {
      togglePopDrawer(true);
      return;
    }
    BATCH_PROTOCOLS.forEach((p) => popState.activeProtocols.add(p.id));
    const sim = getSim();
    renderHeaderKPIs(sim);
    renderActiveSection();
    renderDelegationDock();
    updateActivateAllBtn();
    pulsePopDock();
    onRailSync?.();
    showToast(`Queued 5 protocols in Panel To-Do dock below (${sim.metrics.totalPatientsTouched} pts) — click Review To-Do to dispatch`);
  }

  function setSection(sectionId) {
    popState.activeSection = sectionId;
    popState.pinnedLens = null;
    popState.hoverLens = null;
    renderActiveSection();
    onRailSync?.();
  }

  function wireStaticControls() {
    document.getElementById('btn-pop-activate-all')?.addEventListener('click', activateAllHighImpactProtocols);
    document.getElementById('btn-pop-toggle-drawer')?.addEventListener('click', () => togglePopDrawer());
    document.getElementById('btn-pop-close-drawer')?.addEventListener('click', () => togglePopDrawer(false));

    document.getElementById('btn-pop-commit')?.addEventListener('click', async () => {
      if (popState.activeProtocols.size === 0) {
        activateAllHighImpactProtocols();
        togglePopDrawer(true);
        return;
      }
      togglePopDrawer(true);
      const sim = computePopulationSimulation([...popState.activeProtocols], null);
      const liveRes = await delegatePanelBatchLive('dr-rostova', [...popState.activeProtocols]);
      if (liveRes?.delegated) {
        showToast(`✓ Dispatched ${popState.activeProtocols.size} protocols via Live Engine (${liveRes.fhirReceipt.transactionId} · Audit #${liveRes.auditEntry.auditId})`);
      } else {
        showToast(`✓ Dispatched ${popState.activeProtocols.size} care-team protocols to Host EHR (${sim.metrics.totalPatientsTouched} pts)`);
      }
    });

    document.getElementById('btn-pop-copy-brief')?.addEventListener('click', async () => {
      const activeArr = [...popState.activeProtocols];
      const text = generatePopulationHuddleBrief(activeArr, computePopulationSimulation(activeArr, null));
      try {
        await navigator.clipboard.writeText(text);
        showToast('Copied Morning Huddle Brief to clipboard');
      } catch {
        showToast('Huddle Brief ready inside review drawer');
      }
    });
  }

  function init() {
    renderHeaderKPIs(getSim());
    renderActiveSection();
    renderDelegationDock();
    wireStaticControls();
  }

  return {
    init,
    setSection,
    getActiveSection: () => popState.activeSection,
    getNavSchema,
    activateAllHighImpactProtocols,
    getAllProtocolsStaged: () => popState.activeProtocols.size === BATCH_PROTOCOLS.length,
    getActiveProtocolCount: () => popState.activeProtocols.size,
    togglePopDrawer,
    closeDrawer: () => togglePopDrawer(false)
  };
}
