// =============================================================================
// Medgnosis Admin Console — Deep-Linkable Layout Wrapper
// Enforces admin role guard, renders persistent IEC 62366-1 Safety Header,
// syncs active route slug into Abby 2.0 store, and renders pillar modules.
// =============================================================================

import { useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/auth.js';
import { useAbbyStore } from '../../stores/abby.js';
import { matchAdminNavItem } from './navRegistry.js';
import { AdminSafetyHeader } from './components/AdminSafetyHeader.js';
import type { AdminTab } from './helpers.js';

export function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAdmin } = useAuthStore();
  const setActiveAdminTab = useAbbyStore((s) => s.setActiveAdminTab);

  const activeItem = matchAdminNavItem(location.pathname);

  // Role guard — redirect non-admins immediately
  useEffect(() => {
    if (user && !isAdmin()) {
      navigate('/dashboard', { replace: true });
    }
  }, [user, isAdmin, navigate]);

  // Keep Abby 2.0 screen context synced with the canonical admin route
  useEffect(() => {
    if (!isAdmin()) return;
    const legacyId = activeItem.legacyTabIds?.[0] ?? activeItem.id;
    setActiveAdminTab(legacyId as AdminTab);
  }, [activeItem.id, activeItem.legacyTabIds, isAdmin, setActiveAdminTab]);

  if (!isAdmin()) return null;

  return (
    <div className="flex flex-col gap-2.5 pb-1 min-h-full lg:h-full lg:min-h-0 min-w-0 max-w-full overflow-x-hidden">
      <div className="shrink-0">
        <AdminSafetyHeader activeItem={activeItem} />
      </div>
      <div className="animate-fade-up flex flex-col flex-1 min-h-0 min-w-0 max-w-full">
        <Outlet />
      </div>
    </div>
  );
}
