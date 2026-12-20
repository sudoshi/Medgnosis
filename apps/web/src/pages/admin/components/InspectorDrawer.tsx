// =============================================================================
// Medgnosis Admin Console — Progressive Disclosure Slide-Over Inspector Drawer
// =============================================================================

import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

export interface InspectorDrawerProps {
  open: boolean;
  onClose: () => void;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  badges?: ReactNode;
  widthClass?: string;
  children: ReactNode;
}

export function InspectorDrawer({
  open,
  onClose,
  eyebrow,
  title,
  subtitle,
  badges,
  widthClass = 'max-w-2xl',
  children,
}: InspectorDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`relative flex h-full w-full ${widthClass} flex-col bg-[var(--bg-canvas)] border-l border-edge/50 shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-edge/30 bg-[var(--bg-surface)] px-4 py-3">
          <div className="min-w-0 space-y-0.5">
            {eyebrow && (
              <p className="text-[9.5px] font-extrabold uppercase tracking-[0.09em] text-info">
                {eyebrow}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-bright truncate">{title}</h3>
              {badges}
            </div>
            {subtitle && <p className="text-[11px] text-dim truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            className="neo-btn p-1.5 shrink-0"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin p-4 space-y-4">
          {children}
        </div>
      </div>
    </div>
  );
}
