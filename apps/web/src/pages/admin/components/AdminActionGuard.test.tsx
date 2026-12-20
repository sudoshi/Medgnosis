// =============================================================================
// AdminActionGuard — IEC 62366-1 Tier 1 & Tier 2 Blast-Radius Guardrail Tests
// =============================================================================

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AdminActionGuard } from './AdminActionGuard.js';

describe('AdminActionGuard', () => {
  it('blocks Tier-2 confirmation until both reason and exact typed phrase match', () => {
    const onConfirm = vi.fn();
    render(
      <AdminActionGuard
        open
        onOpenChange={vi.fn()}
        tier={2}
        title="Promote CMS122v12"
        description="Switches authoritative evaluator."
        confirmPhrase="PROMOTE-CMS122v12"
        confirmLabel="Promote"
        impactItems={[{ label: 'Target', value: 'CMS122v12', tone: 'info' }]}
        warnings={['Alters production quality scores.']}
        onConfirm={onConfirm}
      />,
    );

    const confirmBtn = screen.getByRole('button', { name: 'Promote' });
    expect(confirmBtn).toBeDisabled();

    // Enter reason only -> still disabled
    fireEvent.change(screen.getByLabelText(/Audit Justification/i), {
      target: { value: 'Clinical committee approved drift reconciliation' },
    });
    expect(confirmBtn).toBeDisabled();

    // Enter wrong phrase -> still disabled
    fireEvent.change(screen.getByPlaceholderText('PROMOTE-CMS122v12'), {
      target: { value: 'promote-cms122v12' },
    });
    expect(confirmBtn).toBeDisabled();

    // Enter exact phrase -> unlocked
    fireEvent.change(screen.getByPlaceholderText('PROMOTE-CMS122v12'), {
      target: { value: 'PROMOTE-CMS122v12' },
    });
    expect(confirmBtn).toBeEnabled();

    fireEvent.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalledWith({
      reason: 'Clinical committee approved drift reconciliation',
    });
  });

  it('allows Tier-1 scoped confirmation without typed phrase when reason is optional', () => {
    const onConfirm = vi.fn();
    render(
      <AdminActionGuard
        open
        onOpenChange={vi.fn()}
        tier={1}
        title="Dispatch System Alert"
        description="Sends PHI-safe alert snapshot."
        confirmLabel="Dispatch"
        onConfirm={onConfirm}
      />,
    );

    const confirmBtn = screen.getByRole('button', { name: 'Dispatch' });
    expect(confirmBtn).toBeEnabled();
    fireEvent.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalledWith({ reason: '' });
  });
});
