// =============================================================================
// Medgnosis × Aetheris — Global Keyboard Shortcuts Hook
// Preserves legacy navigation shortcuts while wiring Aetheris ergonomics:
//   Cmd/Ctrl+K or /  -> Command Palette
//   L                -> Toggle Dark Obsidian / Daylight Ceramic Alabaster
//   [                -> Collapse/Expand Priority Left Rail
//   P                -> Two-Tier Switch (Panel Command <-> Patient Cockpit)
//   S                -> Toggle EHR To-Do / Delegation Drawer (in Cockpit)
//   A                -> Toggle Hover-Agg (in Patient Cockpit) / Alerts elsewhere
//   Escape           -> Close open drawers
// =============================================================================

import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useThemeStore } from '../stores/theme.js';
import { useCockpitStore } from '../stores/cockpit.js';

interface ShortcutHandlers {
  onSearch?: () => void;
  onNewNote?: () => void;
}

const PATIENT_DETAIL_RE = /^\/patients\/[^/]+$/;

export function useKeyboardShortcuts(handlers: ShortcutHandlers = {}) {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target != null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      // Cmd+K / Ctrl+K works even inside inputs
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handlers.onSearch?.();
        return;
      }

      if (e.key === 'Escape') {
        useCockpitStore.getState().closeAllDrawers();
        return;
      }

      if (inEditable) return;

      // Alt+number shortcuts for quick navigation (preserved)
      if (e.altKey) {
        switch (e.key) {
          case '1':
            e.preventDefault();
            navigate('/dashboard');
            break;
          case '2':
            e.preventDefault();
            navigate('/patients');
            break;
          case '3':
            e.preventDefault();
            navigate('/measures');
            break;
          case '4':
            e.preventDefault();
            navigate('/care-lists');
            break;
          case '5':
            e.preventDefault();
            navigate('/alerts');
            break;
        }
        return;
      }

      if (e.metaKey || e.ctrlKey) return;

      const pathname = location.pathname;
      const inPatientCockpit = PATIENT_DETAIL_RE.test(pathname);
      const inPanelCommand = pathname === '/dashboard' || pathname === '/';

      switch (e.key) {
        case '/':
          e.preventDefault();
          handlers.onSearch?.();
          break;
        case 'l':
        case 'L':
          e.preventDefault();
          useThemeStore.getState().toggleTheme();
          break;
        case '[':
          e.preventDefault();
          useCockpitStore.getState().toggleRailCollapsed();
          break;
        case 'p':
        case 'P': {
          e.preventDefault();
          const { activePatientId } = useCockpitStore.getState();
          if (inPatientCockpit) {
            navigate('/dashboard');
          } else if (activePatientId) {
            navigate(`/patients/${encodeURIComponent(activePatientId)}`);
          } else {
            navigate('/patients');
          }
          break;
        }
        case 's':
        case 'S':
          if (inPanelCommand || inPatientCockpit) {
            e.preventDefault();
            useCockpitStore.getState().toggleDrawerOpen();
          }
          break;
        case 'g':
        case 'G':
          e.preventDefault();
          useCockpitStore.getState().toggleAbbyDrawerOpen();
          break;
        case 'a':
        case 'A':
          e.preventDefault();
          if (inPatientCockpit) {
            useCockpitStore.getState().toggleAutoHoverMorph();
          } else {
            navigate('/alerts');
          }
          break;
        case 'd':
        case 'D':
          e.preventDefault();
          navigate('/dashboard');
          break;
        case 'n':
        case 'N':
          handlers.onNewNote?.();
          break;
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate, location.pathname, handlers]);
}
