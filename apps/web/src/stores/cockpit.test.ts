import { describe, it, expect, beforeEach } from 'vitest';
import { useCockpitStore } from './cockpit.js';

describe('cockpit store', () => {
  beforeEach(() => {
    localStorage.clear();
    useCockpitStore.setState({
      panelSection: 'pop-command',
      patientSection: 'pt-overview',
      railCollapsed: false,
      activePatientId: null,
      activePatientLabel: null,
      autoHoverMorph: true,
      compareAllLocked: false,
      cadence: 'all',
      drawerOpen: false,
      alertDrawerOpen: false,
      abbyDrawerOpen: false,
      stagedProtocols: [],
      patientMemory: {},
    });
  });

  it('toggles and persists railCollapsed state', () => {
    useCockpitStore.getState().toggleRailCollapsed();
    expect(useCockpitStore.getState().railCollapsed).toBe(true);
    expect(localStorage.getItem('mg_rail_collapsed')).toBe('true');

    useCockpitStore.getState().toggleRailCollapsed();
    expect(useCockpitStore.getState().railCollapsed).toBe(false);
    expect(localStorage.getItem('mg_rail_collapsed')).toBe('false');
  });

  it('stages and clears per-patient interventions, conditions, and prevention items independently', () => {
    const store = useCockpitStore.getState();
    store.stagePatientBundle('101', {
      interventions: ['sglt2i', 'stop-nsaid'],
      conditions: ['unlisted-ckd'],
      prevention: ['colonoscopy'],
    });
    store.togglePatientIntervention('101', 'sglt2i');

    const mem = useCockpitStore.getState().patientMemory['101'];
    expect(mem.activeInterventions).toEqual(['stop-nsaid']);
    expect(mem.stagedConditions).toEqual(['unlisted-ckd']);
    expect(mem.stagedPrevention).toEqual(['colonoscopy']);

    store.clearPatientStaging('101');
    expect(useCockpitStore.getState().patientMemory['101']).toEqual({
      activeInterventions: [],
      stagedConditions: [],
      stagedPrevention: [],
    });
  });

  it('closes all drawers on Escape helper', () => {
    useCockpitStore.setState({
      drawerOpen: true,
      alertDrawerOpen: true,
      abbyDrawerOpen: true,
    });
    useCockpitStore.getState().closeAllDrawers();
    const state = useCockpitStore.getState();
    expect(state.drawerOpen).toBe(false);
    expect(state.alertDrawerOpen).toBe(false);
    expect(state.abbyDrawerOpen).toBe(false);
  });
});
