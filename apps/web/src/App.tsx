import { lazy, Suspense } from 'react';
import type { ReactNode } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from './components/ui/sonner.js';
import { LiveRegion } from './components/LiveRegion.js';
import { AuthGuard } from './components/AuthGuard.js';
import { AppShell } from './components/AppShell.js';
import { CommandPalette } from './components/CommandPalette.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { useTheme } from './hooks/useTheme.js';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts.js';
import { useAlertSocket } from './hooks/useAlertSocket.js';
import { useUiStore } from './stores/ui.js';

const LoginPage = lazy(() => import('./pages/LoginPage.js').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/RegisterPage.js').then((m) => ({ default: m.RegisterPage })));
const AcceptInvitePage = lazy(() => import('./pages/AcceptInvitePage.js').then((m) => ({ default: m.AcceptInvitePage })));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage.js').then((m) => ({ default: m.ResetPasswordPage })));
const OidcCallbackPage = lazy(() => import('./pages/OidcCallbackPage.js').then((m) => ({ default: m.OidcCallbackPage })));
const SmartLaunchCompletePage = lazy(() => import('./pages/SmartLaunchCompletePage.js').then((m) => ({ default: m.SmartLaunchCompletePage })));
const PanelCommandPage = lazy(() => import('./pages/cockpit/PanelCommandPage.js').then((m) => ({ default: m.PanelCommandPage })));
const PatientCockpitPage = lazy(() => import('./pages/cockpit/PatientCockpitPage.js').then((m) => ({ default: m.PatientCockpitPage })));
const PatientsPage = lazy(() => import('./pages/PatientsPage.js').then((m) => ({ default: m.PatientsPage })));
const PatientDetailPage = lazy(() => import('./pages/PatientDetailPage.js').then((m) => ({ default: m.PatientDetailPage })));
const EncounterNotePage = lazy(() => import('./pages/EncounterNotePage.js').then((m) => ({ default: m.EncounterNotePage })));
const MeasuresPage = lazy(() => import('./pages/MeasuresPage.js').then((m) => ({ default: m.MeasuresPage })));
const BundlesPage = lazy(() => import('./pages/BundlesPage.js').then((m) => ({ default: m.BundlesPage })));
const CareListsPage = lazy(() => import('./pages/CareListsPage.js').then((m) => ({ default: m.CareListsPage })));
const PopulationFinderPage = lazy(() => import('./pages/PopulationFinderPage.js').then((m) => ({ default: m.PopulationFinderPage })));
const CloseTheLoopPage = lazy(() => import('./pages/CloseTheLoopPage.js').then((m) => ({ default: m.CloseTheLoopPage })));
const AnticipatoryPage = lazy(() => import('./pages/AnticipatoryPage.js').then((m) => ({ default: m.AnticipatoryPage })));
const SurveillancePage = lazy(() => import('./pages/SurveillancePage.js').then((m) => ({ default: m.SurveillancePage })));
const SuperNotePage = lazy(() => import('./pages/SuperNotePage.js').then((m) => ({ default: m.SuperNotePage })));
const DataQualityPage = lazy(() => import('./pages/DataQualityPage.js').then((m) => ({ default: m.DataQualityPage })));
const CohortManagerPage = lazy(() => import('./pages/CohortManagerPage.js').then((m) => ({ default: m.CohortManagerPage })));
const CodingPage = lazy(() => import('./pages/CodingPage.js').then((m) => ({ default: m.CodingPage })));
const AlertsPage = lazy(() => import('./pages/AlertsPage.js').then((m) => ({ default: m.AlertsPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage.js').then((m) => ({ default: m.SettingsPage })));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout.js').then((m) => ({ default: m.AdminLayout })));
const AdminCommandPage = lazy(() => import('./pages/admin/command/AdminCommandPage.js').then((m) => ({ default: m.AdminCommandPage })));
const TerminologiesPage = lazy(() => import('./pages/admin/clinical/TerminologiesPage.js').then((m) => ({ default: m.TerminologiesPage })));
const MeasureGovernancePage = lazy(() => import('./pages/admin/clinical/MeasureGovernancePage.js').then((m) => ({ default: m.MeasureGovernancePage })));
const ClinicalKnowledgePage = lazy(() => import('./pages/admin/clinical/ClinicalKnowledgePage.js').then((m) => ({ default: m.ClinicalKnowledgePage })));
const IdentityStewardshipPage = lazy(() => import('./pages/admin/clinical/IdentityStewardshipPage.js').then((m) => ({ default: m.IdentityStewardshipPage })));
const AiCdsGovernancePage = lazy(() => import('./pages/admin/clinical/AiCdsGovernancePage.js').then((m) => ({ default: m.AiCdsGovernancePage })));
const WarehousePipelinesPage = lazy(() => import('./pages/admin/platform/WarehousePipelinesPage.js').then((m) => ({ default: m.WarehousePipelinesPage })));
const ClinicalInteropPage = lazy(() => import('./pages/admin/platform/ClinicalInteropPage.js').then((m) => ({ default: m.ClinicalInteropPage })));
const SearchOmopPage = lazy(() => import('./pages/admin/platform/SearchOmopPage.js').then((m) => ({ default: m.SearchOmopPage })));
const AccessAuthPage = lazy(() => import('./pages/admin/platform/AccessAuthPage.js').then((m) => ({ default: m.AccessAuthPage })));
const RuntimeOpsPage = lazy(() => import('./pages/admin/ops/RuntimeOpsPage.js').then((m) => ({ default: m.RuntimeOpsPage })));
const ConformanceDqPage = lazy(() => import('./pages/admin/ops/ConformanceDqPage.js').then((m) => ({ default: m.ConformanceDqPage })));
const AlertingOpsPage = lazy(() => import('./pages/admin/ops/AlertingOpsPage.js').then((m) => ({ default: m.AlertingOpsPage })));
const AuditExplorerPage = lazy(() => import('./pages/admin/ops/AuditExplorerPage.js').then((m) => ({ default: m.AuditExplorerPage })));
const ReleaseInfoPage = lazy(() => import('./pages/admin/ops/ReleaseInfoPage.js').then((m) => ({ default: m.ReleaseInfoPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.js').then((m) => ({ default: m.NotFoundPage })));

function AppProviders({ children }: { children: ReactNode }) {
  useTheme();
  const toggleSearch = useUiStore((s) => s.toggleSearch);
  useKeyboardShortcuts({ onSearch: toggleSearch });
  useAlertSocket();
  return <>{children}</>;
}

export function App() {
  return (
    <AppProviders>
      <Toaster />
      <LiveRegion />
      <CommandPalette />
      <ErrorBoundary>
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-s0">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          </div>
        }
      >
        <Routes>
          {/* Public */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/callback" element={<OidcCallbackPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/accept-invite" element={<AcceptInvitePage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/ehr/complete" element={<SmartLaunchCompletePage />} />

          {/* Protected - requires authenticated session */}
          <Route element={<AuthGuard />}>
            <Route element={<AppShell />}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<PanelCommandPage />} />
              <Route path="/dashboard/classic" element={<Navigate to="/dashboard" replace />} />
              <Route path="/patients" element={<PatientsPage />} />
              <Route path="/patients/:patientId" element={<PatientCockpitPage />} />
              <Route path="/patients/:patientId/classic" element={<PatientDetailPage />} />
              <Route path="/patients/:patientId/encounter-note" element={<EncounterNotePage />} />
              <Route path="/patients/:patientId/supernote" element={<SuperNotePage />} />
              <Route path="/measures" element={<MeasuresPage />} />
              <Route path="/bundles" element={<BundlesPage />} />
              <Route path="/care-lists" element={<CareListsPage />} />
              <Route path="/population-finder" element={<PopulationFinderPage />} />
              <Route path="/close-the-loop" element={<CloseTheLoopPage />} />
              <Route path="/anticipatory" element={<AnticipatoryPage />} />
              <Route path="/surveillance" element={<SurveillancePage />} />
              <Route path="/data-quality" element={<DataQualityPage />} />
              <Route path="/cohorts" element={<CohortManagerPage />} />
              <Route path="/coding" element={<CodingPage />} />
              <Route path="/alerts" element={<AlertsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminCommandPage />} />
                {/* Pillar I: Core Clinical Administration */}
                <Route path="clinical/terminologies" element={<TerminologiesPage />} />
                <Route path="clinical/measures" element={<MeasureGovernancePage />} />
                <Route path="clinical/knowledge" element={<ClinicalKnowledgePage />} />
                <Route path="clinical/identity" element={<IdentityStewardshipPage />} />
                <Route path="clinical/ai-cds" element={<AiCdsGovernancePage />} />
                {/* Pillar II: Core Technical & Data Platform */}
                <Route path="platform/warehouse" element={<WarehousePipelinesPage />} />
                <Route path="platform/interop" element={<ClinicalInteropPage />} />
                <Route path="platform/search-omop" element={<SearchOmopPage />} />
                <Route path="platform/access" element={<AccessAuthPage />} />
                {/* Pillar III: Ancillary Monitoring, Security & Ops */}
                <Route path="ops/runtime" element={<RuntimeOpsPage />} />
                <Route path="ops/conformance" element={<ConformanceDqPage />} />
                <Route path="ops/alerts" element={<AlertingOpsPage />} />
                <Route path="ops/audit" element={<AuditExplorerPage />} />
                <Route path="ops/release" element={<ReleaseInfoPage />} />
                <Route path="*" element={<Navigate to="/admin" replace />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
      </ErrorBoundary>
    </AppProviders>
  );
}
