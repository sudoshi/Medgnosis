import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ClinicalNavRail } from './ClinicalNavRail.js';
import { useAuthStore } from '../../stores/auth.js';
import { useCockpitStore } from '../../stores/cockpit.js';

describe('ClinicalNavRail', () => {
  beforeEach(() => {
    useCockpitStore.setState({
      railCollapsed: false,
      panelSection: 'pop-command',
      patientSection: 'pt-overview',
    });
  });

  it('renders priority-ordered Panel Command bands and hides Admin for providers', () => {
    useAuthStore.setState({
      user: {
        id: 'u1',
        email: 'doc@medgnosis.app',
        first_name: 'Elena',
        last_name: 'Rostova',
        role: 'provider',
        org_id: '1',
        mfa_enabled: false,
        must_change_password: false,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
      isAuthenticated: true,
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <ClinicalNavRail mode="panel" onRequestLogout={vi.fn()} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Immediate Action')).toBeInTheDocument();
    expect(screen.getByText('De-Obfuscation')).toBeInTheDocument();
    expect(screen.getByText('Outreach & Context')).toBeInTheDocument();
    expect(screen.getByText('Safety Hazards')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull();
  });

  it('shows Admin link for admin users and renders patient cockpit controls in patient mode', () => {
    useAuthStore.setState({
      user: {
        id: 'u2',
        email: 'admin@medgnosis.app',
        first_name: 'Ada',
        last_name: 'Admin',
        role: 'admin',
        org_id: '1',
        mfa_enabled: false,
        must_change_password: false,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
      isAuthenticated: true,
    });

    render(
      <MemoryRouter initialEntries={['/patients/123']}>
        <ClinicalNavRail mode="patient" onRequestLogout={vi.fn()} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Immediate Risks')).toBeInTheDocument();
    expect(screen.getByText('Organ Labs')).toBeInTheDocument();
    expect(screen.getByText(/Hover-Agg:/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
  });

  it('renders 4-band Priority Admin Rail with live exception badges in admin mode', () => {
    useAuthStore.setState({
      user: {
        id: 'u3',
        email: 'super@acumenus.net',
        first_name: 'Super',
        last_name: 'Admin',
        role: 'super_admin',
        org_id: '1',
        mfa_enabled: true,
        must_change_password: false,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
      isAuthenticated: true,
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <ClinicalNavRail
          mode="admin"
          adminBadges={{
            exceptions: 2,
            terminologyDrift: 1,
            measureBlocked: 0,
            knowledgePending: 0,
            empiOpen: 3,
            aiVetoes: 0,
            warehouseStale: 0,
            interopIssues: 0,
            solrUnhealthy: 0,
            pendingInvites: 1,
            workerFailed: 0,
            dqOpen: 0,
            alertStatus: 0,
            audit24h: 12,
          }}
          onRequestLogout={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Core Clinical')).toBeInTheDocument();
    expect(screen.getByText('Technical & Data')).toBeInTheDocument();
    expect(screen.getByText('Monitoring & Ops')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Command/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Terminologies/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /EMPI/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Warehouse/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Audit Log/ })).toBeInTheDocument();
  });
});
