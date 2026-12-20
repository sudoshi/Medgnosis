// =============================================================================
// Medgnosis × Aetheris — Unified Two-Tier Clinical Cockpit Store (Zustand)
// Coordinates Panel Command (Tier 1) <-> Patient Cockpit (Tier 2),
// priority-ordered Left Rail state, global hover-agg controls, and staging.
// =============================================================================

import { create } from 'zustand';

export type PanelSectionId =
  | 'pop-command'
  | 'pop-safety'
  | 'pop-huddle'
  | 'pop-deob'
  | 'pop-prevention'
  | 'pop-outreach'
  | 'pop-vbc';

export type PatientSectionId =
  | 'pt-overview'
  | 'pt-deob'
  | 'pt-labs'
  | 'pt-simulator'
  | 'pt-prevention'
  | 'pt-meds'
  | 'pt-context';

export type CadenceFilter = 'all' | 'today' | 'async';

export interface RailBadgeCounts {
  openHarms: number;
  todayHighLeverage: number;
  todayTotal: number;
  unlistedPanelCount: number;
  specificCoveragePct: number;
  activeProtocolCount: number;
  projectedStars: number;
  patientUnlistedCount: number;
  patientHazardCount: number;
  patientPreventionGaps: number;
  patientMedCount: number;
}

export interface PatientStagingMemory {
  activeInterventions: string[];
  stagedConditions: string[];
  stagedPrevention: string[];
}

interface CockpitState {
  // Navigation & Rail
  panelSection: PanelSectionId;
  patientSection: PatientSectionId;
  railCollapsed: boolean;
  activePatientId: string | null;
  activePatientLabel: string | null;

  // Ergonomic Controls
  autoHoverMorph: boolean;
  compareAllLocked: boolean;
  cadence: CadenceFilter;
  drawerOpen: boolean;
  alertDrawerOpen: boolean;
  abbyDrawerOpen: boolean;

  // Live Badge Counts surfaced in the Left Navigation Rail
  badges: RailBadgeCounts;

  // Panel-level staged care-team protocols
  stagedProtocols: string[];

  // Per-patient staged actions memory
  patientMemory: Record<string, PatientStagingMemory>;

  // Actions
  setPanelSection: (section: PanelSectionId) => void;
  setPatientSection: (section: PatientSectionId) => void;
  toggleRailCollapsed: () => void;
  setRailCollapsed: (collapsed: boolean) => void;
  setActivePatient: (id: string, label?: string | null) => void;
  toggleAutoHoverMorph: () => void;
  toggleCompareAllLocked: () => void;
  setCadence: (cadence: CadenceFilter) => void;
  setDrawerOpen: (open: boolean) => void;
  toggleDrawerOpen: () => void;
  setAlertDrawerOpen: (open: boolean) => void;
  toggleAlertDrawerOpen: () => void;
  setAbbyDrawerOpen: (open: boolean) => void;
  toggleAbbyDrawerOpen: () => void;
  closeAllDrawers: () => void;
  updateBadges: (partial: Partial<RailBadgeCounts>) => void;

  // Panel staging
  toggleProtocol: (protocolId: string) => void;
  stageAllProtocols: (protocolIds: string[]) => void;
  clearProtocols: () => void;

  // Patient staging
  togglePatientIntervention: (patientId: string, interventionId: string) => void;
  togglePatientCondition: (patientId: string, conditionId: string) => void;
  togglePatientPrevention: (patientId: string, preventionId: string) => void;
  stagePatientBundle: (
    patientId: string,
    payload: { interventions?: string[]; conditions?: string[]; prevention?: string[] },
  ) => void;
  clearPatientStaging: (patientId: string) => void;
}

const EMPTY_PATIENT_MEMORY: PatientStagingMemory = {
  activeInterventions: [],
  stagedConditions: [],
  stagedPrevention: [],
};

const RAIL_STORAGE_KEY = 'mg_rail_collapsed';

function readInitialRailCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(RAIL_STORAGE_KEY) === 'true';
}

function toggleInList(list: string[], item: string): string[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

function uniqueMerge(base: string[], additions: string[] = []): string[] {
  return Array.from(new Set([...base, ...additions]));
}

export const useCockpitStore = create<CockpitState>()((set) => ({
  panelSection: 'pop-command',
  patientSection: 'pt-overview',
  railCollapsed: readInitialRailCollapsed(),
  activePatientId: null,
  activePatientLabel: null,

  autoHoverMorph: true,
  compareAllLocked: false,
  cadence: 'all',
  drawerOpen: false,
  alertDrawerOpen: false,
  abbyDrawerOpen: false,

  badges: {
    openHarms: 0,
    todayHighLeverage: 0,
    todayTotal: 0,
    unlistedPanelCount: 0,
    specificCoveragePct: 0,
    activeProtocolCount: 0,
    projectedStars: 0,
    patientUnlistedCount: 0,
    patientHazardCount: 0,
    patientPreventionGaps: 0,
    patientMedCount: 0,
  },

  stagedProtocols: [],
  patientMemory: {},

  setPanelSection: (panelSection) => set({ panelSection }),
  setPatientSection: (patientSection) => set({ patientSection }),

  toggleRailCollapsed: () =>
    set((s) => {
      const next = !s.railCollapsed;
      if (typeof window !== 'undefined') {
        localStorage.setItem(RAIL_STORAGE_KEY, String(next));
      }
      return { railCollapsed: next };
    }),

  setRailCollapsed: (collapsed) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(RAIL_STORAGE_KEY, String(collapsed));
    }
    set({ railCollapsed: collapsed });
  },

  setActivePatient: (id, label) =>
    set((s) => ({
      activePatientId: id,
      activePatientLabel: label ?? (s.activePatientId === id ? s.activePatientLabel : `Patient #${id}`),
    })),

  toggleAutoHoverMorph: () => set((s) => ({ autoHoverMorph: !s.autoHoverMorph })),
  toggleCompareAllLocked: () => set((s) => ({ compareAllLocked: !s.compareAllLocked })),
  setCadence: (cadence) => set({ cadence }),
  setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
  toggleDrawerOpen: () => set((s) => ({ drawerOpen: !s.drawerOpen })),
  setAlertDrawerOpen: (alertDrawerOpen) => set({ alertDrawerOpen }),
  toggleAlertDrawerOpen: () => set((s) => ({ alertDrawerOpen: !s.alertDrawerOpen })),
  setAbbyDrawerOpen: (abbyDrawerOpen) => set({ abbyDrawerOpen }),
  toggleAbbyDrawerOpen: () => set((s) => ({ abbyDrawerOpen: !s.abbyDrawerOpen })),

  closeAllDrawers: () =>
    set({
      drawerOpen: false,
      alertDrawerOpen: false,
      abbyDrawerOpen: false,
    }),

  updateBadges: (partial) =>
    set((s) => ({
      badges: { ...s.badges, ...partial },
    })),

  toggleProtocol: (protocolId) =>
    set((s) => ({
      stagedProtocols: toggleInList(s.stagedProtocols, protocolId),
    })),

  stageAllProtocols: (protocolIds) =>
    set({
      stagedProtocols: Array.from(new Set(protocolIds)),
    }),

  clearProtocols: () => set({ stagedProtocols: [] }),

  togglePatientIntervention: (patientId, interventionId) =>
    set((s) => {
      const cur = s.patientMemory[patientId] ?? EMPTY_PATIENT_MEMORY;
      return {
        patientMemory: {
          ...s.patientMemory,
          [patientId]: {
            ...cur,
            activeInterventions: toggleInList(cur.activeInterventions, interventionId),
          },
        },
      };
    }),

  togglePatientCondition: (patientId, conditionId) =>
    set((s) => {
      const cur = s.patientMemory[patientId] ?? EMPTY_PATIENT_MEMORY;
      return {
        patientMemory: {
          ...s.patientMemory,
          [patientId]: {
            ...cur,
            stagedConditions: toggleInList(cur.stagedConditions, conditionId),
          },
        },
      };
    }),

  togglePatientPrevention: (patientId, preventionId) =>
    set((s) => {
      const cur = s.patientMemory[patientId] ?? EMPTY_PATIENT_MEMORY;
      return {
        patientMemory: {
          ...s.patientMemory,
          [patientId]: {
            ...cur,
            stagedPrevention: toggleInList(cur.stagedPrevention, preventionId),
          },
        },
      };
    }),

  stagePatientBundle: (patientId, { interventions, conditions, prevention }) =>
    set((s) => {
      const cur = s.patientMemory[patientId] ?? EMPTY_PATIENT_MEMORY;
      return {
        patientMemory: {
          ...s.patientMemory,
          [patientId]: {
            activeInterventions: uniqueMerge(cur.activeInterventions, interventions),
            stagedConditions: uniqueMerge(cur.stagedConditions, conditions),
            stagedPrevention: uniqueMerge(cur.stagedPrevention, prevention),
          },
        },
      };
    }),

  clearPatientStaging: (patientId) =>
    set((s) => ({
      patientMemory: {
        ...s.patientMemory,
        [patientId]: { ...EMPTY_PATIENT_MEMORY },
      },
    })),
}));
