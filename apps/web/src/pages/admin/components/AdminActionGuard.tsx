// =============================================================================
// Medgnosis Admin Console — IEC 62366-1 / NISTIR 7804 3-Tier Blast-Radius Guard
// Tier 1: Scoped operational mutation -> Pre-flight impact preview + confirm.
// Tier 2: Safety-critical / enterprise blast radius -> Pre-flight/dry-run
//         summary + explicit typed confirmation phrase + required reason code.
// =============================================================================

import { useEffect, useState } from 'react';
import { AlertTriangle, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

export interface GuardImpactItem {
  label: string;
  value: string | number;
  tone?: 'info' | 'caution' | 'critical' | 'optimal' | 'nominal';
}

export interface AdminActionGuardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tier: 1 | 2;
  title: string;
  description: string;
  /** Required for Tier 2: exact string the operator must type to unlock submit. */
  confirmPhrase?: string;
  /** Require a brief audit justification note (default: true for Tier 2, false for Tier 1). */
  requireReason?: boolean;
  reasonPlaceholder?: string;
  impactItems?: GuardImpactItem[];
  warnings?: string[];
  confirmLabel?: string;
  pending?: boolean;
  onConfirm: (payload: { reason: string }) => void | Promise<void>;
}

export function AdminActionGuard({
  open,
  onOpenChange,
  tier,
  title,
  description,
  confirmPhrase,
  requireReason,
  reasonPlaceholder = 'Record operational or clinical rationale (logged to HIPAA audit trail, no PHI)...',
  impactItems = [],
  warnings = [],
  confirmLabel = 'Confirm Action',
  pending = false,
  onConfirm,
}: AdminActionGuardProps) {
  const [typed, setTyped] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!open) {
      setTyped('');
      setReason('');
    }
  }, [open]);

  const needsReason = requireReason ?? tier === 2;
  const normalizedPhrase = confirmPhrase?.trim() ?? '';
  const phraseMatches = tier === 1 || !normalizedPhrase || typed.trim() === normalizedPhrase;
  const reasonValid = !needsReason || reason.trim().length >= 4;
  const canConfirm = phraseMatches && reasonValid && !pending;

  const handleConfirm = async () => {
    if (!canConfirm) return;
    await onConfirm({ reason: reason.trim() });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1">
            <span className={`sig-chip text-[9.5px] ${tier === 2 ? 'critical' : 'caution'}`}>
              {tier === 2 ? (
                <>
                  <ShieldAlert size={11} aria-hidden="true" />
                  <span>Tier 2 · Safety-Critical Action</span>
                </>
              ) : (
                <>
                  <AlertTriangle size={11} aria-hidden="true" />
                  <span>Tier 1 · Operational Impact</span>
                </>
              )}
            </span>
          </div>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          {impactItems.length > 0 && (
            <div className="neo-well p-3 space-y-1.5">
              <p className="text-[9.5px] font-extrabold uppercase tracking-[0.08em] text-dim">
                Pre-Flight Blast-Radius Preview
              </p>
              <div className="grid grid-cols-2 gap-2">
                {impactItems.map((item) => (
                  <div key={item.label} className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-ghost">{item.label}</span>
                    <span
                      className={`font-data text-xs font-bold tabular-nums ${
                        item.tone === 'critical'
                          ? 'text-crimson'
                          : item.tone === 'caution'
                            ? 'text-amber'
                            : item.tone === 'optimal'
                              ? 'text-emerald'
                              : item.tone === 'info'
                                ? 'text-info'
                                : 'text-bright'
                      }`}
                    >
                      {typeof item.value === 'number' ? item.value.toLocaleString() : item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {warnings.length > 0 && (
            <div className="rounded-md border border-amber/35 bg-amber/10 px-3 py-2 space-y-1">
              {warnings.map((warning) => (
                <div key={warning} className="flex items-start gap-2 text-[11.5px] text-amber">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{warning}</span>
                </div>
              ))}
            </div>
          )}

          {needsReason && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-bright" htmlFor="guard-reason-input">
                Audit Justification (non-PHI) *
              </label>
              <Textarea
                id="guard-reason-input"
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={reasonPlaceholder}
                className="resize-none text-xs"
              />
            </div>
          )}

          {tier === 2 && normalizedPhrase && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-bright" htmlFor="guard-phrase-input">
                Type <code className="font-data text-crimson bg-crimson/10 px-1.5 py-0.5 rounded">{normalizedPhrase}</code> to confirm *
              </label>
              <Input
                id="guard-phrase-input"
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={normalizedPhrase}
                className="font-data text-xs"
              />
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant={tier === 2 ? 'destructive' : 'default'}
            size="sm"
            disabled={!canConfirm}
            onClick={() => void handleConfirm()}
            className="gap-1.5"
          >
            <ShieldCheck size={13} aria-hidden="true" />
            <span>{pending ? 'Executing...' : confirmLabel}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
