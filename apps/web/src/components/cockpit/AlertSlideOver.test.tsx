// =============================================================================
// Medgnosis Web — AlertSlideOver acknowledge contract
// The API exposes POST /alerts/:id/acknowledge only; a PATCH here 404s and the
// clinician's acknowledgement is silently lost.
// =============================================================================

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AlertSlideOver } from './AlertSlideOver.js';
import { useCockpitStore } from '../../stores/cockpit.js';

const { mockApiGet, mockApiPost, mockApiPatch, mockToastError } = vi.hoisted(() => ({
  mockApiGet: vi.fn(),
  mockApiPost: vi.fn(),
  mockApiPatch: vi.fn(),
  mockToastError: vi.fn(),
}));

vi.mock('../../services/api.js', () => ({
  api: { get: mockApiGet, post: mockApiPost, patch: mockApiPatch },
  apiErrorMessage: (_err: unknown, fallback: string) => fallback,
}));

vi.mock('../../stores/ui.js', () => ({
  useToast: () => ({ success: vi.fn(), error: mockToastError, warning: vi.fn() }),
}));

const ALERT = {
  id: '6f1c2b1e-0000-4000-8000-000000000001',
  patient_id: 1001,
  alert_type: 'critical_lab',
  severity: 'critical',
  title: 'Potassium 6.4 mmol/L',
  body: null,
  acknowledged_at: null,
  created_at: '2026-12-20T12:00:00Z',
};

function renderSlideOver() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AlertSlideOver />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useCockpitStore.getState().setAlertDrawerOpen(true);
  mockApiGet.mockResolvedValue({ success: true, data: [ALERT] });
});

describe('AlertSlideOver', () => {
  it('acknowledges with POST /alerts/:id/acknowledge', async () => {
    mockApiPost.mockResolvedValue({ success: true, data: { id: ALERT.id } });
    renderSlideOver();

    fireEvent.click(await screen.findByTitle('Acknowledge alert'));

    await waitFor(() => expect(mockApiPost).toHaveBeenCalledWith(`/alerts/${ALERT.id}/acknowledge`));
    expect(mockApiPatch).not.toHaveBeenCalled();
  });

  it('surfaces a failed acknowledgement instead of swallowing it', async () => {
    mockApiPost.mockRejectedValue(new Error('404'));
    renderSlideOver();

    fireEvent.click(await screen.findByTitle('Acknowledge alert'));

    await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('Failed to acknowledge alert'));
  });
});
