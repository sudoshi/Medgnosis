// =============================================================================
// Medgnosis — Shared Quiet-Precision Suite Page Header (44px Compact Cadence)
// Harmonizes Analytics, Operations, Patient Directory, Settings, and Admin
// pages onto the exact same visual grammar as the Aetheris Clinical Cockpit:
//   - Uppercase category eyebrow + 1-line title (zero filler prose)
//   - Inline metric chips (sig-chip)
//   - Right-aligned controls (tier-switcher, filters, actions)
// =============================================================================

import type { ReactNode } from 'react';

interface SuitePageHeaderProps {
  eyebrow: string;
  title: string;
  icon?: ReactNode;
  badges?: ReactNode;
  actions?: ReactNode;
  liveDot?: boolean;
}

export function SuitePageHeader({
  eyebrow,
  title,
  icon,
  badges,
  actions,
  liveDot = false,
}: SuitePageHeaderProps) {
  return (
    <header className="neo-surface px-3.5 py-2 min-h-[44px] flex items-center justify-between gap-2.5 flex-wrap">
      <div className="flex items-center gap-2 min-w-0 flex-wrap">
        {icon && <span className="text-info flex-shrink-0 flex items-center">{icon}</span>}
        <span className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info whitespace-nowrap">
          {eyebrow}
        </span>
        <span className="text-ghost/60 select-none" aria-hidden="true">
          /
        </span>
        <h1 className="text-sm font-extrabold tracking-tight text-bright leading-none whitespace-nowrap">
          {title}
        </h1>
        {liveDot && <span className="live-dot ml-0.5" aria-hidden="true" />}
        {badges && <div className="flex items-center gap-1.5 flex-wrap ml-1">{badges}</div>}
      </div>

      {actions && (
        <div className="flex items-center gap-2 flex-wrap flex-shrink-0">{actions}</div>
      )}
    </header>
  );
}
