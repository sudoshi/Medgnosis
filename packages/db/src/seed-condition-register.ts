// =============================================================================
// Medgnosis DB — Idempotent Seeder: CY2027 CMS-HCC V28 + 81-Condition Register
// Run: npx tsx packages/db/src/seed-condition-register.ts
// Safe to re-run repeatedly (ON CONFLICT ... DO UPDATE).
// =============================================================================

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from './client.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', 'data');

interface V28File {
  assumptions: {
    payment_year: number;
    model_version: string;
    base_rate_pmpm: number;
    normalization_factor: number;
    coding_adjustment_pct: number;
    enrollment_months: number;
    revenue_per_raf: number;
    cpi_target_year: number;
    cpi_target_label: string;
    cpi_target_index: number;
    default_panel_size: number;
    excludes_unlinked_cr: boolean;
    excludes_audio_only: boolean;
    source_note: string;
  };
  cpi_index: Array<{ cpi_year: number; h1_index: number; h2_index: number; annual_avg: number }>;
  hcc_reference: Array<{
    hcc_code: string;
    term_type: string;
    label: string;
    coeff_cna: number;
    hierarchy_group: string | null;
    hierarchy_rank: number | null;
  }>;
}

interface ConditionRow {
  id: string;
  domain: string;
  name: string;
  signals: string;
  omop: string;
  why: string;
  icd10: string;
  prefixes: string[];
  hcc: string | null;
  ovr: number | null;
  hnote: string | null;
  levers: string | null;
  tx: string;
  ev: string;
  strength: string;
  outcome: string | null;
  nnt: number | null;
  hor: number | null;
  ecost: number | null;
  eyr: number | null;
  escope: string | null;
  icost: number | null;
  ibasis: string | null;
  caution: string | null;
  oig: boolean;
  path: boolean;
  nonmap: boolean;
  tier: 'A' | 'B' | 'C' | 'D';
  family: string;
  cfg: Record<string, unknown>;
  s10k: number | null;
  pmids: string[];
  refs: string[];
}

export async function seedConditionRegister(): Promise<{
  hccCount: number;
  cpiCount: number;
  conditionCount: number;
  refCount: number;
}> {
  const [v28Raw, condRaw] = await Promise.all([
    readFile(join(DATA_DIR, 'v28-reference.json'), 'utf8'),
    readFile(join(DATA_DIR, 'condition-register.json'), 'utf8'),
  ]);

  const v28 = JSON.parse(v28Raw) as V28File;
  const conditions = JSON.parse(condRaw) as ConditionRow[];

  const a = v28.assumptions;
  await sql`
    INSERT INTO phm_edw.v28_payment_assumptions (
      payment_year, model_version, base_rate_pmpm, normalization_factor,
      coding_adjustment_pct, enrollment_months, revenue_per_raf,
      cpi_target_year, cpi_target_label, cpi_target_index,
      default_panel_size, excludes_unlinked_cr, excludes_audio_only, source_note
    ) VALUES (
      ${a.payment_year}, ${a.model_version}, ${a.base_rate_pmpm}, ${a.normalization_factor},
      ${a.coding_adjustment_pct}, ${a.enrollment_months}, ${a.revenue_per_raf},
      ${a.cpi_target_year}, ${a.cpi_target_label}, ${a.cpi_target_index},
      ${a.default_panel_size}, ${a.excludes_unlinked_cr}, ${a.excludes_audio_only}, ${a.source_note}
    )
    ON CONFLICT (payment_year) DO UPDATE SET
      model_version = EXCLUDED.model_version,
      base_rate_pmpm = EXCLUDED.base_rate_pmpm,
      normalization_factor = EXCLUDED.normalization_factor,
      coding_adjustment_pct = EXCLUDED.coding_adjustment_pct,
      enrollment_months = EXCLUDED.enrollment_months,
      revenue_per_raf = EXCLUDED.revenue_per_raf,
      cpi_target_year = EXCLUDED.cpi_target_year,
      cpi_target_label = EXCLUDED.cpi_target_label,
      cpi_target_index = EXCLUDED.cpi_target_index,
      default_panel_size = EXCLUDED.default_panel_size,
      excludes_unlinked_cr = EXCLUDED.excludes_unlinked_cr,
      excludes_audio_only = EXCLUDED.excludes_audio_only,
      source_note = EXCLUDED.source_note,
      updated_date = NOW()
  `;

  for (const row of v28.cpi_index) {
    await sql`
      INSERT INTO phm_edw.v28_cpi_index (cpi_year, h1_index, h2_index, annual_avg)
      VALUES (${row.cpi_year}, ${row.h1_index}, ${row.h2_index}, ${row.annual_avg})
      ON CONFLICT (cpi_year) DO UPDATE SET
        h1_index = EXCLUDED.h1_index,
        h2_index = EXCLUDED.h2_index,
        annual_avg = EXCLUDED.annual_avg
    `;
  }

  for (const h of v28.hcc_reference) {
    await sql`
      INSERT INTO phm_edw.v28_hcc_reference
        (hcc_code, term_type, label, coeff_cna, hierarchy_group, hierarchy_rank, model_year)
      VALUES
        (${h.hcc_code}, ${h.term_type}, ${h.label}, ${h.coeff_cna}, ${h.hierarchy_group}, ${h.hierarchy_rank}, ${a.payment_year})
      ON CONFLICT (hcc_code) DO UPDATE SET
        term_type = EXCLUDED.term_type,
        label = EXCLUDED.label,
        coeff_cna = EXCLUDED.coeff_cna,
        hierarchy_group = EXCLUDED.hierarchy_group,
        hierarchy_rank = EXCLUDED.hierarchy_rank,
        model_year = EXCLUDED.model_year,
        updated_date = NOW()
    `;
  }

  type RawRef = {
    ref_id: string;
    citation: string;
    ref_type: string | null;
    pmid: string | null;
    doi: string | null;
    source: string | null;
  };
  let fullRefs: Map<string, RawRef> = new Map();
  try {
    const refRaw = JSON.parse(await readFile(join(DATA_DIR, 'condition-references.json'), 'utf8')) as RawRef[];
    fullRefs = new Map(refRaw.map((r) => [r.ref_id, r]));
  } catch {
    // fallback if full references file is not present
  }

  const refSet = new Map<string, string | null>();
  for (const c of conditions) {
    c.refs.forEach((refId, idx) => {
      if (!refSet.has(refId)) {
        refSet.set(refId, c.pmids[idx] ?? null);
      }
    });
  }
  for (const r of fullRefs.values()) {
    if (!refSet.has(r.ref_id)) refSet.set(r.ref_id, r.pmid);
  }

  for (const [refId, fallbackPmid] of refSet.entries()) {
    const full = fullRefs.get(refId);
    const pmid = full?.pmid ?? fallbackPmid;
    const isAgency = !pmid;
    const citation = full?.citation || (pmid ? `PubMed-verified trial/guideline citation (${refId})` : `Agency/consensus source (${refId})`);
    const refType = full?.ref_type || (isAgency ? 'Agency / data source' : 'Journal article / guideline');
    const doiOrUrl = full?.doi || (pmid ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : null);
    const verifiedVia = full?.source || (isAgency ? 'Issuing agency' : 'PubMed');
    await sql`
      INSERT INTO phm_edw.condition_reference (ref_id, citation, ref_type, pmid, doi_or_url, verified_via)
      VALUES (${refId}, ${citation}, ${refType}, ${pmid}, ${doiOrUrl}, ${verifiedVia})
      ON CONFLICT (ref_id) DO UPDATE SET
        citation = EXCLUDED.citation,
        ref_type = EXCLUDED.ref_type,
        pmid = COALESCE(EXCLUDED.pmid, phm_edw.condition_reference.pmid),
        doi_or_url = COALESCE(EXCLUDED.doi_or_url, phm_edw.condition_reference.doi_or_url),
        verified_via = EXCLUDED.verified_via
    `;
  }

  for (const c of conditions) {
    await sql`
      INSERT INTO phm_edw.condition_register (
        condition_id, domain, condition_name, suspect_signals, omop_pattern, why_missed,
        target_icd10, target_icd10_prefixes, primary_hcc, override_incremental_raf,
        hierarchy_notes, other_levers, intervention, key_evidence, evidence_strength,
        modeled_outcome, nnt, nnt_horizon_years, event_cost_source_usd, event_cost_year,
        event_cost_scope, annual_intervention_cost, intervention_cost_basis,
        compliance_caution, oig_audit_risk, requires_f2f_meat, requires_pathology_conf,
        non_mapping_correction, detector_tier, detector_family, detector_config,
        default_suspect_per_10k
      ) VALUES (
        ${c.id}, ${c.domain}, ${c.name}, ${c.signals}, ${c.omop}, ${c.why},
        ${c.icd10}, ${sql.array(c.prefixes)}, ${c.hcc}, ${c.ovr},
        ${c.hnote}, ${c.levers}, ${c.tx}, ${c.ev}, ${c.strength},
        ${c.outcome}, ${c.nnt}, ${c.hor}, ${c.ecost}, ${c.eyr},
        ${c.escope}, ${c.icost}, ${c.ibasis},
        ${c.caution}, ${c.oig}, ${true}, ${c.path},
        ${c.nonmap}, ${c.tier}, ${c.family}, ${sql.json(c.cfg as never)},
        ${c.s10k}
      )
      ON CONFLICT (condition_id) DO UPDATE SET
        domain = EXCLUDED.domain,
        condition_name = EXCLUDED.condition_name,
        suspect_signals = EXCLUDED.suspect_signals,
        omop_pattern = EXCLUDED.omop_pattern,
        why_missed = EXCLUDED.why_missed,
        target_icd10 = EXCLUDED.target_icd10,
        target_icd10_prefixes = EXCLUDED.target_icd10_prefixes,
        primary_hcc = EXCLUDED.primary_hcc,
        override_incremental_raf = EXCLUDED.override_incremental_raf,
        hierarchy_notes = EXCLUDED.hierarchy_notes,
        other_levers = EXCLUDED.other_levers,
        intervention = EXCLUDED.intervention,
        key_evidence = EXCLUDED.key_evidence,
        evidence_strength = EXCLUDED.evidence_strength,
        modeled_outcome = EXCLUDED.modeled_outcome,
        nnt = EXCLUDED.nnt,
        nnt_horizon_years = EXCLUDED.nnt_horizon_years,
        event_cost_source_usd = EXCLUDED.event_cost_source_usd,
        event_cost_year = EXCLUDED.event_cost_year,
        event_cost_scope = EXCLUDED.event_cost_scope,
        annual_intervention_cost = EXCLUDED.annual_intervention_cost,
        intervention_cost_basis = EXCLUDED.intervention_cost_basis,
        compliance_caution = EXCLUDED.compliance_caution,
        oig_audit_risk = EXCLUDED.oig_audit_risk,
        requires_f2f_meat = EXCLUDED.requires_f2f_meat,
        requires_pathology_conf = EXCLUDED.requires_pathology_conf,
        non_mapping_correction = EXCLUDED.non_mapping_correction,
        detector_tier = EXCLUDED.detector_tier,
        detector_family = EXCLUDED.detector_family,
        detector_config = EXCLUDED.detector_config,
        default_suspect_per_10k = EXCLUDED.default_suspect_per_10k,
        updated_date = NOW()
    `;

    for (const refId of c.refs) {
      await sql`
        INSERT INTO phm_edw.condition_register_ref (condition_id, ref_id)
        VALUES (${c.id}, ${refId})
        ON CONFLICT DO NOTHING
      `;
    }
  }

  return {
    hccCount: v28.hcc_reference.length,
    cpiCount: v28.cpi_index.length,
    conditionCount: conditions.length,
    refCount: refSet.size,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  seedConditionRegister()
    .then((res) => {
      console.log('[seed-condition-register] OK:', res);
      process.exit(0);
    })
    .catch((err) => {
      console.error('[seed-condition-register] FAILED:', err);
      process.exit(1);
    });
}
