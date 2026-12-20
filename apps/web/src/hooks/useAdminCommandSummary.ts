// =============================================================================
// Medgnosis Admin Console — Command Summary Query Hook
// Feeds both the mode='admin' Priority Left Rail badges and AdminCommandPage.
// =============================================================================

import { useQuery } from '@tanstack/react-query';
import { api } from '../services/api.js';
import { useAuthStore } from '../stores/auth.js';
import type { AdminCommandSummary } from '../pages/admin/types/command.js';

export function useAdminCommandSummary(options?: { enabled?: boolean }) {
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const enabled = (options?.enabled ?? true) && isAdmin;

  return useQuery({
    queryKey: ['admin', 'command-summary'],
    queryFn: () => api.get<AdminCommandSummary>('/admin/command-summary'),
    enabled,
    staleTime: 20_000,
    refetchInterval: 45_000,
    retry: 1,
  });
}
