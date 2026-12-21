// =============================================================================
// Admin — EMPI identity stewardship wire types (GET /admin/identity/*)
// =============================================================================

export interface IdentityReviewPerson {
  personId: number;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  sex: string | null;
  status: string;
  linkedPatientCount: number;
  identifiers: Array<{ system: string; value: string; sourceSystem: string | null }>;
}

export interface IdentityReview {
  id: number;
  reason: string;
  sourceSystem: string | null;
  demographicKey: string | null;
  createdAt: string;
  persons: IdentityReviewPerson[];
}

export interface MergeLogEntry {
  id: number;
  sourcePersonId: number;
  targetPersonId: number;
  reason: string | null;
  performedBy: string;
  createdAt: string;
  reverted: boolean;
}

export interface EmpiMetrics {
  persons: { total: number; active: number; provisional: number; merged: number };
  patientLinks: number;
  reviewQueue: { open: number; byReason: Record<string, number>; oldestOpenAt: string | null };
  merges: { merged: number; unmerged: number };
  mpiCoverage: { personsWithMaster: number };
  potentialDuplicates: number;
}
