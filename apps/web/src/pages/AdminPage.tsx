// =============================================================================
// Medgnosis Web — Admin Panel (Quiet-Precision Governance & Operations Console)
// Admin interface for system configuration, governance, integration, and audit.
// Access requires admin or super-admin — enforced at render time.
// =============================================================================

import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuthStore } from '../stores/auth.js';
import { useAbbyStore } from '../stores/abby.js';
import { SuitePageHeader } from '../components/layout/SuitePageHeader.js';
import { ADMIN_TABS } from './admin/helpers.js';
import { DashboardTab } from './admin/DashboardTab.js';
import { UsersTab } from './admin/UsersTab.js';
import { FhirTab } from './admin/FhirTab.js';
import { EhrIntegrationsTab } from './admin/EhrIntegrationsTab.js';
import { EtlTab } from './admin/EtlTab.js';
import { AuditTab } from './admin/AuditTab.js';
import { AuthProvidersTab } from './admin/AuthProvidersTab.js';
import { SystemHealthTab } from './admin/SystemHealthTab.js';
import { MeasureGovernanceTab } from './admin/MeasureGovernanceTab.js';
import { IdentityReviewTab } from './admin/IdentityReviewTab.js';
import { RoadmapTab } from './admin/RoadmapTab.js';

// ─── AdminPage ────────────────────────────────────────────────────────────────

export function AdminPage() {
  const navigate = useNavigate();
  const { user, isAdmin, isSuperAdmin } = useAuthStore();
  const activeTab = useAbbyStore((s) => s.activeAdminTab);
  const setActiveTab = useAbbyStore((s) => s.setActiveAdminTab);

  // Role guard — redirect non-admins
  useEffect(() => {
    if (user && !isAdmin()) {
      navigate('/dashboard', { replace: true });
    }
  }, [user, isAdmin, navigate]);

  if (!isAdmin()) return null;

  const visibleTabs = ADMIN_TABS.filter(
    (tab) => !('superAdminOnly' in tab) || !tab.superAdminOnly || isSuperAdmin(),
  );
  const currentTabMeta = visibleTabs.find((t) => t.id === activeTab);

  return (
    <div className="space-y-3">
      <SuitePageHeader
        eyebrow="Platform Governance & Operations"
        title="Admin Panel"
        icon={<ShieldCheck size={14} strokeWidth={1.7} aria-hidden="true" />}
        badges={
          <>
            <span className={`sig-chip ${isSuperAdmin() ? 'caution' : 'info'}`}>
              {isSuperAdmin() ? 'Super Admin' : 'Admin'}
            </span>
            {currentTabMeta && (
              <span className="sig-chip nominal">{currentTabMeta.label}</span>
            )}
          </>
        }
      />

      {/* Quiet-Precision Segmented Tab Bar */}
      <div className="neo-surface p-1 overflow-x-auto scrollbar-thin">
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-0.5">
          {visibleTabs.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-label={label}
                title={label}
                onClick={() => setActiveTab(id)}
                className={[
                  'flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap',
                  isActive
                    ? 'bg-[var(--primary-bg)] text-[var(--primary)] border border-[var(--primary-border)]'
                    : 'text-dim border border-transparent hover:text-bright hover:bg-[var(--bg-surface-hover)]',
                ].join(' ')}
              >
                <Icon size={12} strokeWidth={isActive ? 2 : 1.6} aria-hidden="true" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab content */}
      <div>
        {activeTab === 'dashboard'  && <DashboardTab />}
        {activeTab === 'users'      && <UsersTab />}
        {activeTab === 'auth'       && isSuperAdmin() && <AuthProvidersTab />}
        {activeTab === 'health'     && <SystemHealthTab />}
        {activeTab === 'governance' && <MeasureGovernanceTab />}
        {activeTab === 'identity'   && <IdentityReviewTab />}
        {activeTab === 'roadmap'    && <RoadmapTab />}
        {activeTab === 'fhir'       && <FhirTab />}
        {activeTab === 'ehr'        && <EhrIntegrationsTab />}
        {activeTab === 'etl'        && <EtlTab />}
        {activeTab === 'audit'      && <AuditTab />}
      </div>
    </div>
  );
}
