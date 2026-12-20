// =============================================================================
// Medgnosis Admin Console — UI Ergonomics Store (Persona Lens)
// =============================================================================

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AdminPersonaLens } from '../pages/admin/navRegistry.js';

interface AdminUiState {
  personaLens: AdminPersonaLens;
  setPersonaLens: (lens: AdminPersonaLens) => void;
}

export const useAdminUiStore = create<AdminUiState>()(
  persist(
    (set) => ({
      personaLens: 'all',
      setPersonaLens: (personaLens) => set({ personaLens }),
    }),
    {
      name: 'medgnosis-admin-ui',
    },
  ),
);
