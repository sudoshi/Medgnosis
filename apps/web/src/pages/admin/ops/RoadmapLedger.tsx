// =============================================================================
// Admin — Evidence-Backed Global Completion Ledger (GC-38 / G1)
// Read-only ledger sourced directly from @medgnosis/shared (ROADMAP_TRACKS &
// EXTERNAL_BLOCKERS). Zero hardcoded stale arrays, zero fake local status
// dropdowns — every completed item displays its verified file/test evidence.
// =============================================================================

import { Fragment, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Lock,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  EXTERNAL_BLOCKERS,
  ROADMAP_LEDGER_UPDATED_AT,
  ROADMAP_TRACKS,
} from '@medgnosis/shared';

type LedgerView = 'tracks' | 'blockers';

export function RoadmapLedger() {
  const [view, setView] = useState<LedgerView>('tracks');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    'track-0': true,
    'track-2': true,
  });

  const totals = useMemo(() => {
    const allItems = ROADMAP_TRACKS.flatMap((t) => t.items);
    const complete = allItems.filter((i) => i.status === 'complete').length;
    const ratifiedBlockers = EXTERNAL_BLOCKERS.filter((b) => b.status === 'ratified').length;
    const openBlockers = EXTERNAL_BLOCKERS.length - ratifiedBlockers;
    return {
      totalItems: allItems.length,
      completeItems: complete,
      pct: allItems.length > 0 ? Math.round((complete / allItems.length) * 100) : 0,
      ratifiedBlockers,
      openBlockers,
    };
  }, []);

  const filteredTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ROADMAP_TRACKS;
    return ROADMAP_TRACKS.map((track) => ({
      ...track,
      items: track.items.filter(
        (item) =>
          item.id.toLowerCase().includes(q) ||
          item.title.toLowerCase().includes(q) ||
          item.evidence.toLowerCase().includes(q) ||
          item.wave.toLowerCase().includes(q),
      ),
    })).filter(
      (track) =>
        track.items.length > 0 ||
        track.title.toLowerCase().includes(q) ||
        track.code.toLowerCase().includes(q),
    );
  }, [search]);

  const filteredBlockers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return EXTERNAL_BLOCKERS;
    return EXTERNAL_BLOCKERS.filter(
      (b) =>
        b.id.toLowerCase().includes(q) ||
        b.title.toLowerCase().includes(q) ||
        b.detail.toLowerCase().includes(q) ||
        b.owner.toLowerCase().includes(q),
    );
  }, [search]);

  const toggleTrack = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="neo-surface p-0 overflow-hidden min-w-0 flex flex-col lg:flex-1 lg:min-h-0">
      {/* Header & Telemetry Bar */}
      <div className="px-3.5 py-2.5 border-b border-edge/25 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="sig-chip optimal font-data tabular-nums">
            <CheckCircle2 size={10} aria-hidden="true" />
            <span>
              {totals.completeItems}/{totals.totalItems} Code Items Complete ({totals.pct}%)
            </span>
          </span>
          <span className="sig-chip caution font-data tabular-nums">
            <Lock size={10} aria-hidden="true" />
            <span>{totals.openBlockers} External / Enterprise Gates</span>
          </span>
          <span className="font-data text-[10px] text-ghost">
            Verified {ROADMAP_LEDGER_UPDATED_AT} · Read-Only Evidence Ledger
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-md border border-edge/30 bg-[var(--bg-well)] p-0.5">
            <button
              type="button"
              onClick={() => setView('tracks')}
              className={`px-2 py-0.5 text-[10.5px] font-semibold rounded transition-colors ${
                view === 'tracks' ? 'bg-[var(--bg-surface)] text-bright' : 'text-dim hover:text-bright'
              }`}
            >
              In-Code Tracks ({totals.totalItems})
            </button>
            <button
              type="button"
              onClick={() => setView('blockers')}
              className={`px-2 py-0.5 text-[10.5px] font-semibold rounded transition-colors ${
                view === 'blockers' ? 'bg-[var(--bg-surface)] text-bright' : 'text-dim hover:text-bright'
              }`}
            >
              External Gates ({EXTERNAL_BLOCKERS.length})
            </button>
          </div>

          <div className="relative">
            <Search size={11} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ghost" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter GC / EB items..."
              aria-label="Filter roadmap items"
              className="rounded-md border border-edge/35 bg-[var(--bg-well)] pl-7 pr-2.5 py-1 text-[11px] text-bright w-44"
            />
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="min-h-[260px] max-h-[60vh] lg:max-h-none lg:flex-1 overflow-y-auto scrollbar-thin divide-y divide-edge/20">
        {view === 'tracks' ? (
          filteredTracks.map((track) => {
            const isOpen = Boolean(expanded[track.id] || search.trim().length > 0);
            const doneCount = track.items.filter((i) => i.status === 'complete').length;
            return (
              <Fragment key={track.id}>
                <button
                  type="button"
                  onClick={() => toggleTrack(track.id)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-surface-hover)]/60 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isOpen ? (
                      <ChevronDown size={13} className="text-ghost shrink-0" />
                    ) : (
                      <ChevronRight size={13} className="text-ghost shrink-0" />
                    )}
                    <span className="sig-chip info font-data text-[9.5px] shrink-0">{track.code}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-bright truncate">{track.title}</div>
                      <div className="text-[10.5px] text-dim truncate">{track.summary}</div>
                    </div>
                  </div>
                  <span className="sig-chip optimal font-data text-[10px] shrink-0 tabular-nums">
                    {doneCount}/{track.items.length} Verified
                  </span>
                </button>

                {isOpen && (
                  <div className="bg-[var(--bg-well)]/50 px-4 py-2 space-y-1.5">
                    {track.items.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-md border border-edge/20 bg-[var(--bg-surface)] px-3 py-2 flex flex-col gap-1"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 min-w-0">
                            <ShieldCheck size={12} className="text-emerald shrink-0" aria-hidden="true" />
                            <span className="font-data text-[10.5px] font-bold text-info shrink-0">
                              {item.id}
                            </span>
                            <span className="text-xs font-semibold text-bright">{item.title}</span>
                          </div>
                          <span className="sig-chip optimal text-[9px] font-data shrink-0">
                            {item.wave} · Complete
                          </span>
                        </div>
                        <p className="text-[11px] text-dim leading-snug">{item.evidence}</p>
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {item.evidencePaths.map((p) => (
                            <code
                              key={p}
                              className="font-data text-[9.5px] text-ghost bg-[var(--bg-well)] px-1.5 py-0.5 rounded"
                            >
                              {p}
                            </code>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Fragment>
            );
          })
        ) : (
          <div className="p-3 space-y-1.5">
            {filteredBlockers.map((b) => (
              <div
                key={b.id}
                className="neo-well px-3 py-2.5 flex items-start justify-between gap-3 flex-wrap"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-data text-[10.5px] font-bold text-amber">{b.id}</span>
                    <span className="text-xs font-semibold text-bright">{b.title}</span>
                  </div>
                  <p className="text-[11px] text-dim leading-snug">{b.detail}</p>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className={`sig-chip text-[9px] ${b.status === 'ratified' ? 'optimal' : 'caution'}`}>
                    {b.status === 'ratified' ? 'Ratified' : 'External Gate'}
                  </span>
                  <span className="font-data text-[9.5px] text-ghost">{b.owner}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
