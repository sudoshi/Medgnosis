// =============================================================================
// Medgnosis Web — Surveillance source honesty (plan A7)
// Synthetic vitals must never be presented as a live monitor feed, and the
// manual tick is offered only to admins when the API allows it.
// =============================================================================

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SurveillancePage } from './SurveillancePage.js';

const { mockApiGet, mockAuth } = vi.hoisted(() => ({
  mockApiGet: vi.fn(),
  mockAuth: { admin: true },
}));

vi.mock('../services/api.js', () => ({
  api: { get: mockApiGet, post: vi.fn() },
  apiErrorMessage: (_err: unknown, fallback: string) => fallback,
}));

vi.mock('../stores/ui.js', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }),
}));

vi.mock('../stores/auth.js', () => ({
  useAuthStore: (selector: (s: { isAdmin: () => boolean }) => unknown) =>
    selector({ isAdmin: () => mockAuth.admin }),
}));

function sourceStatus(overrides: Record<string, unknown>) {
  return {
    mode: 'simulated',
    synthetic: true,
    lastEventAt: null,
    health: 'healthy',
    tickAllowed: true,
    tickBlockedReason: null,
    ...overrides,
  };
}

function mockStatus(status: Record<string, unknown>) {
  mockApiGet.mockImplementation((url: string) =>
    Promise.resolve(
      url === '/surveillance/source-status'
        ? { success: true, data: status }
        : { success: true, data: { score_type: 'MEWS', census: [] } },
    ),
  );
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <SurveillancePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockAuth.admin = true;
});

describe('SurveillancePage source banner', () => {
  it('labels a synthetic feed as simulated and shows no live dot', async () => {
    mockStatus(sourceStatus({}));
    const { container } = renderPage();

    expect(await screen.findByText('Simulated data')).toBeInTheDocument();
    expect(container.querySelector('.live-dot')).toBeNull();
    expect(screen.getByRole('button', { name: /Advance simulated stream/i })).toBeInTheDocument();
  });

  it('shows the live dot only for a confirmed real feed', async () => {
    mockStatus(sourceStatus({ mode: 'hl7v2', synthetic: false, tickAllowed: false }));
    const { container } = renderPage();

    await waitFor(() => expect(container.querySelector('.live-dot')).not.toBeNull());
    expect(screen.queryByText('Simulated data')).toBeNull();
    expect(screen.queryByRole('button', { name: /Advance/i })).toBeNull();
  });

  it('hides the tick when the API disallows it, even for an admin', async () => {
    mockStatus(sourceStatus({ tickAllowed: false, tickBlockedReason: 'disabled in production' }));
    renderPage();

    expect(await screen.findByText('Simulated data')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Advance/i })).toBeNull();
  });

  it('hides the tick from non-admins', async () => {
    mockAuth.admin = false;
    mockStatus(sourceStatus({}));
    renderPage();

    expect(await screen.findByText('Simulated data')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Advance/i })).toBeNull();
  });
});
