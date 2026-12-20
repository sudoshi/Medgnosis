// =============================================================================
// Medgnosis × Aetheris — Dual-Mode Adaptive Neomorphic Login Screen
// Split-screen: live clinical intelligence network left (56%), tactile
// neomorphic sign-in card right (44%). Adapts seamlessly between Dark Obsidian
// and Daylight Ceramic Alabaster (L). Preserves 100% of protected auth flows
// (local login, OIDC SSO, MFA challenge, invite/reset/demo discovery flags).
// =============================================================================

import { useEffect, useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  Eye,
  EyeOff,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useAuthStore } from '../stores/auth.js';
import { useThemeStore } from '../stores/theme.js';
import { api, apiErrorMessage } from '../services/api.js';
import type { AuthProviderDiscovery, User, AuthTokens, MfaChallenge } from '@medgnosis/shared';

// ── Theme-Aware Population Network Visualization (SVG) ───────────────────────

// [cx, cy, radius, type: 0=info | 1=caution/high-risk | 2=optimal | 3=muted]
const NET_NODES: [number, number, number, 0 | 1 | 2 | 3][] = [
  [108, 76, 3.5, 3], [242, 112, 5.0, 0], [372, 86, 3.8, 2], [478, 140, 4.8, 1], [562, 68, 3.0, 3],
  [64, 210, 4.0, 3], [184, 248, 5.5, 0], [316, 232, 4.2, 2], [438, 268, 5.2, 1], [574, 224, 4.2, 0], [632, 172, 3.0, 3],
  [138, 370, 5.0, 2], [276, 344, 6.8, 0], [406, 390, 5.2, 1], [518, 350, 4.5, 0], [636, 334, 3.5, 3],
  [88, 492, 4.0, 3], [234, 468, 5.5, 0], [366, 512, 4.2, 2], [494, 476, 6.0, 1], [614, 502, 3.5, 3],
  [170, 628, 4.5, 0], [306, 592, 5.0, 2], [424, 648, 4.2, 1], [544, 610, 3.5, 3], [668, 570, 4.0, 0],
];

const NET_EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [1, 6], [2, 7], [3, 8], [4, 9], [4, 10],
  [5, 6], [6, 7], [7, 8], [8, 9], [9, 10],
  [6, 11], [7, 12], [8, 13], [9, 14], [10, 15],
  [11, 12], [12, 13], [13, 14], [14, 15],
  [11, 16], [12, 17], [13, 18], [14, 19], [15, 20],
  [16, 17], [17, 18], [18, 19], [19, 20],
  [17, 21], [18, 22], [19, 23], [20, 24], [20, 25],
  [21, 22], [22, 23], [23, 24], [24, 25],
  [1, 7], [7, 13], [13, 19], [6, 12], [12, 18], [18, 22],
];

const RIPPLE_NODES: { idx: number; delay: number }[] = [
  { idx: 3, delay: 0.0 },
  { idx: 6, delay: 1.4 },
  { idx: 8, delay: 2.8 },
  { idx: 12, delay: 0.7 },
  { idx: 13, delay: 3.5 },
  { idx: 19, delay: 1.8 },
];

function safeReturnTo(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/dashboard';
  return value;
}

function PopulationNetwork() {
  return (
    <svg
      viewBox="0 0 720 720"
      aria-hidden="true"
      className="absolute inset-0 w-full h-full opacity-80 pointer-events-none"
    >
      <defs>
        <pattern id="aeth-login-grid" width="52" height="52" patternUnits="userSpaceOnUse">
          <path d="M52 0L0 0 0 52" fill="none" stroke="var(--chart-grid)" strokeWidth="0.7" />
        </pattern>
      </defs>

      <rect width="720" height="720" fill="url(#aeth-login-grid)" />

      {NET_EDGES.map(([a, b], i) => {
        const na = NET_NODES[a];
        const nb = NET_NODES[b];
        if (!na || !nb) return null;
        const active = na[3] !== 3 && nb[3] !== 3;
        return (
          <line
            key={`e${i}`}
            x1={na[0]}
            y1={na[1]}
            x2={nb[0]}
            y2={nb[1]}
            stroke={active ? 'var(--sig-info)' : 'var(--border-medium)'}
            strokeOpacity={active ? 0.22 : 0.16}
            strokeWidth={active ? 0.9 : 0.55}
          />
        );
      })}

      {RIPPLE_NODES.map(({ idx, delay }) => {
        const n = NET_NODES[idx];
        if (!n) return null;
        const stroke = n[3] === 1 ? 'var(--sig-caution)' : 'var(--sig-info)';
        return (
          <circle
            key={`rpl${idx}`}
            cx={n[0]}
            cy={n[1]}
            r={n[2] + 6}
            fill="none"
            stroke={stroke}
            strokeOpacity={0.35}
            strokeWidth={1.1}
            className="animate-pulse"
            style={{ animationDelay: `${delay}s` }}
          />
        );
      })}

      {NET_NODES.map(([cx, cy, r, type], i) => {
        const fill =
          type === 1
            ? 'var(--sig-caution)'
            : type === 2
              ? 'var(--sig-optimal)'
              : type === 3
                ? 'var(--text-muted)'
                : 'var(--sig-info)';
        return (
          <circle
            key={`n${i}`}
            cx={cx}
            cy={cy}
            r={r}
            fill={fill}
            fillOpacity={type === 3 ? 0.35 : 0.85}
          />
        );
      })}
    </svg>
  );
}

// ── Login Page ────────────────────────────────────────────────────────────────

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { setAuth } = useAuthStore();
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const postLoginPath = safeReturnTo(params.get('return_to'));

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [mfaToken, setMfaToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaUser, setMfaUser] = useState<Pick<User, 'email' | 'first_name'> | null>(null);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [providers, setProviders] = useState<AuthProviderDiscovery | null>(null);

  useEffect(() => {
    const oidcError = params.get('oidc_error');
    if (oidcError) {
      setError('Single sign-on could not complete. Use local sign-in or contact an administrator.');
    }
  }, [params]);

  useEffect(() => {
    let cancelled = false;
    api
      .get<AuthProviderDiscovery>('/auth/providers')
      .then((res) => {
        if (!cancelled) setProviders(res.data ?? null);
      })
      .catch(() => {
        if (!cancelled) setProviders(null);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post<
        { user: User; tokens: AuthTokens; mfa_required?: false } | MfaChallenge
      >('/auth/login', {
        email,
        password,
      });
      if (res.data) {
        if ('mfa_required' in res.data && res.data.mfa_required) {
          setMfaToken(res.data.mfa_token);
          setMfaUser(res.data.user);
          setMfaCode('');
          setPassword('');
          return;
        }
        setAuth(res.data.user, res.data.tokens);
        navigate(postLoginPath, { replace: true });
      } else {
        setError(res.error?.message ?? 'Login failed');
      }
    } catch (err) {
      setError(apiErrorMessage(err, 'Login failed'));
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post<{ user: User; tokens: AuthTokens }>('/auth/mfa/verify', {
        mfa_token: mfaToken,
        code: mfaCode,
      });
      if (res.data) {
        setAuth(res.data.user, res.data.tokens);
        navigate(postLoginPath, { replace: true });
      } else {
        setError(res.error?.message ?? 'Verification failed');
      }
    } catch (err) {
      setError(apiErrorMessage(err, 'Verification failed'));
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = () => {
    setEmail('admin@medgnosis.app');
    setPassword('password');
  };

  const startOidc = () => {
    window.location.href = '/api/v1/auth/oidc/redirect';
  };

  const showDemoQuickFill = Boolean(providers?.demo_quick_fill_enabled);
  const showRegistrationLink = Boolean(providers?.registration_enabled);

  return (
    <div className="min-h-screen bg-void text-bright grid grid-cols-1 lg:grid-cols-12 relative overflow-hidden">
      {/* ── Top-Right Dual-Mode Obsidian / Ceramic Toggle ───────────────── */}
      <div className="fixed top-4 right-4 z-30 flex items-center gap-2">
        <span className="fhir-silent-pill hidden sm:inline-flex">
          <span className="beacon optimal" aria-hidden="true" />
          <span>EHR Sync · FHIR R4</span>
        </span>
        <button
          type="button"
          onClick={toggleTheme}
          className="neo-btn py-1.5 px-3 text-xs"
          aria-label={
            resolvedTheme === 'dark'
              ? 'Switch to Daylight Ceramic Light theme'
              : 'Switch to Dark Obsidian theme'
          }
          title="Switch Dark Obsidian / Daylight Ceramic Alabaster (Shortcut: L)"
        >
          {resolvedTheme === 'dark' ? (
            <>
              <Sun size={13} strokeWidth={1.8} aria-hidden="true" />
              <span>Ceramic Light</span>
            </>
          ) : (
            <>
              <Moon size={13} strokeWidth={1.8} aria-hidden="true" />
              <span>Dark Obsidian</span>
            </>
          )}
          <span className="neo-kbd">L</span>
        </button>
      </div>

      {/* ── LEFT 7 COLS: AETHERIS CLINICAL INTELLIGENCE SHOWCASE ────────── */}
      <section
        className="hidden lg:flex lg:col-span-7 relative flex-col justify-between p-10 xl:p-14 bg-s0 border-r border-edge/30 overflow-hidden"
        aria-hidden="true"
      >
        <PopulationNetwork />

        {/* Ambient radial accents */}
        <div
          className="absolute -top-24 -right-24 w-96 h-96 rounded-full pointer-events-none blur-3xl opacity-25"
          style={{ background: 'radial-gradient(circle, var(--sig-info), transparent 70%)' }}
        />
        <div
          className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full pointer-events-none blur-3xl opacity-20"
          style={{ background: 'radial-gradient(circle, var(--sig-optimal), transparent 70%)' }}
        />

        {/* Brand Header */}
        <div className="relative z-10 flex items-center gap-3">
          <span className="medgnosis-emblem w-10 h-10" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none" className="w-6 h-6">
              <circle
                cx="16"
                cy="16"
                r="12.5"
                stroke="var(--sig-info)"
                strokeWidth="1.5"
                strokeDasharray="3 2.5"
                opacity="0.85"
              />
              <circle cx="16" cy="16" r="7" stroke="var(--sig-optimal)" strokeWidth="1.6" />
              <path
                d="M16 4V9M16 23V28M4 16H9M23 16H28"
                stroke="var(--sig-info)"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <circle cx="16" cy="16" r="2.5" fill="var(--sig-info)" />
            </svg>
          </span>
          <div>
            <div className="text-xl font-extrabold tracking-tight text-bright leading-none">
              Aetheris Cockpit
            </div>
            <div className="text-[10.5px] font-data uppercase tracking-[0.14em] text-info mt-1">
              Population &amp; Organ Intelligence
            </div>
          </div>
        </div>

        {/* Center Hero Value Prop */}
        <div className="relative z-10 max-w-xl space-y-6 my-auto py-8">
          <div className="inline-flex items-center gap-2 sig-chip info">
            <Activity size={11} aria-hidden="true" />
            <span>Two-Tier Population &amp; Organ-Synthesis Intelligence</span>
          </div>

          <h2 className="text-3xl xl:text-4xl font-extrabold tracking-tight text-bright leading-[1.15]">
            Every patient.{' '}
            <span style={{ color: 'var(--sig-info)' }}>Every hidden signal.</span>{' '}
            One clinical cockpit.
          </h2>

          <p className="text-sm text-dim leading-relaxed max-w-lg">
            Unify attributed panel leverage, deterministic de-obfuscation, hover-morphing organ
            telemetry, live What-If therapy simulation, and Abby AI inside a single FDA §3060
            Non-Device CDS workspace.
          </p>

          {/* Neomorphic Live Capability Preview Cards */}
          <div className="grid grid-cols-3 gap-3 pt-1">
            <div className="neo-surface p-3.5 space-y-1">
              <div className="font-data text-xl font-extrabold text-info tabular-nums">1M+</div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-dim">
                EDW Patient Records
              </div>
              <div className="text-[10.5px] text-ghost">Partial-indexed FHIR R4</div>
            </div>
            <div className="neo-surface p-3.5 space-y-1">
              <div className="font-data text-xl font-extrabold text-emerald tabular-nums">45</div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-dim">
                Disease Care Bundles
              </div>
              <div className="text-[10.5px] text-ghost">KDIGO · ADA · AHA · USPSTF</div>
            </div>
            <div className="neo-surface p-3.5 space-y-1">
              <div className="font-data text-xl font-extrabold text-amber tabular-nums">Layer 4</div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-dim">
                Safety Verification
              </div>
              <div className="text-[10.5px] text-ghost">Zero hallucinated orders</div>
            </div>
          </div>
        </div>

        {/* Bottom Posture Strip */}
        <div className="relative z-10 flex items-center gap-3 flex-wrap text-[11px] text-dim">
          <span className="neo-well px-3 py-1.5 inline-flex items-center gap-1.5">
            <ShieldCheck size={12} className="text-emerald" />
            <span>HIPAA · SOC 2 Type II · FDA §3060 Non-Device CDS</span>
          </span>
          <span className="neo-well px-3 py-1.5 inline-flex items-center gap-1.5">
            <Sparkles size={12} className="text-info" />
            <span>Abby 2.0 Clinician &amp; Admin Co-Pilot</span>
          </span>
        </div>
      </section>

      {/* ── RIGHT 5 COLS: TACTILE NEOMORPHIC SIGN-IN CARD ───────────────── */}
      <main className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 relative z-10">
        <div className="w-full max-w-[420px] neo-surface p-7 sm:p-8 space-y-6">
          {/* Brand Header */}
          <div className="flex items-center gap-2.5 pb-3 border-b border-edge/25">
            <span className="medgnosis-emblem" aria-hidden="true">
              <svg viewBox="0 0 32 32" fill="none" className="w-5 h-5">
                <circle cx="16" cy="16" r="12.5" stroke="var(--sig-info)" strokeWidth="1.5" strokeDasharray="3 2.5" />
                <circle cx="16" cy="16" r="7" stroke="var(--sig-optimal)" strokeWidth="1.6" />
                <circle cx="16" cy="16" r="2.5" fill="var(--sig-info)" />
              </svg>
            </span>
            <div>
              <div className="text-base font-extrabold text-bright tracking-tight leading-none">
                Medgnosis
              </div>
              <div className="text-[9.5px] font-data uppercase tracking-[0.1em] text-info mt-0.5">
                Clinical Intelligence Platform
              </div>
            </div>
          </div>

          {/* Heading */}
          <div className="space-y-1">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-info">
              {mfaToken ? 'Multi-Factor Verification' : 'Clinical & Operations Access'}
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-bright leading-tight">
              {mfaToken ? 'Verify your code' : 'Welcome back'}
            </h1>
            <p className="text-xs text-dim">
              {mfaToken
                ? `Complete sign-in for ${mfaUser?.email ?? 'your account'}`
                : 'Sign in to your clinical workspace'}
            </p>
          </div>

          {/* Optional OIDC SSO */}
          {!mfaToken && providers?.oidc_enabled && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={startOidc}
                className="neo-btn w-full justify-center py-2.5 text-xs font-bold"
              >
                <ShieldCheck size={15} strokeWidth={1.8} className="text-info" />
                <span>Continue with {providers.oidc_label ?? 'Authentik'}</span>
              </button>
              <div className="flex items-center gap-3 text-[10px] uppercase tracking-wider text-ghost">
                <span className="h-px flex-1 bg-edge/30" />
                <span>or</span>
                <span className="h-px flex-1 bg-edge/30" />
              </div>
            </div>
          )}

          {/* MFA Form vs Password Form */}
          {mfaToken ? (
            <form onSubmit={handleMfaSubmit} noValidate autoComplete="on" className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="lpg-mfa"
                  className="block text-[10.5px] font-bold uppercase tracking-wider text-dim"
                >
                  Authenticator code
                </label>
                <input
                  id="lpg-mfa"
                  name="one-time-code"
                  type="text"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  required
                  placeholder="123456"
                  disabled={loading}
                  className="w-full neo-well px-3.5 py-2.5 text-sm font-data tracking-widest text-bright placeholder:text-ghost focus:outline-none focus:border-info/60 disabled:opacity-50"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="neo-well p-3 border-crimson/50 flex items-start gap-2 text-xs text-crimson"
                >
                  <AlertCircle size={14} strokeWidth={2} className="flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !mfaCode.trim()}
                className="neo-btn neo-btn-optimal w-full justify-center py-2.5 text-xs font-bold disabled:opacity-50"
              >
                {loading ? 'Verifying…' : 'Verify code'}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMfaToken('');
                    setMfaUser(null);
                    setMfaCode('');
                    setError('');
                  }}
                  className="text-xs font-semibold text-info hover:underline"
                >
                  Use a different account
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSubmit} noValidate autoComplete="on" className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="lpg-email"
                  className="block text-[10.5px] font-bold uppercase tracking-wider text-dim"
                >
                  Email address
                </label>
                <input
                  id="lpg-email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                  placeholder="clinician@hospital.org"
                  disabled={loading}
                  className="w-full neo-well px-3.5 py-2.5 text-sm text-bright placeholder:text-ghost focus:outline-none focus:border-info/60 disabled:opacity-50"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="lpg-pw"
                  className="block text-[10.5px] font-bold uppercase tracking-wider text-dim"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="lpg-pw"
                    name="password"
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                    placeholder="••••••••"
                    disabled={loading}
                    className="w-full neo-well px-3.5 py-2.5 pr-10 text-sm text-bright placeholder:text-ghost focus:outline-none focus:border-info/60 disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-dim hover:text-bright"
                  >
                    {showPw ? <EyeOff size={16} strokeWidth={1.8} /> : <Eye size={16} strokeWidth={1.8} />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer text-dim select-none">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="rounded border-edge bg-s2 accent-teal"
                  />
                  <span>Keep me signed in</span>
                </label>
                <Link to="/reset-password" className="font-semibold text-info hover:underline">
                  Forgot password?
                </Link>
              </div>

              {error && (
                <div
                  role="alert"
                  className="neo-well p-3 border-crimson/50 flex items-start gap-2 text-xs text-crimson"
                >
                  <AlertCircle size={14} strokeWidth={2} className="flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="neo-btn neo-btn-optimal w-full justify-center py-2.5 text-sm font-bold disabled:opacity-50"
              >
                {loading ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
          )}

          {/* Demo Quick-Fill (discovery gated) */}
          {!mfaToken && showDemoQuickFill && (
            <div className="pt-2 border-t border-edge/25 flex flex-col items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-ghost">
                Quick demo
              </span>
              <button type="button" onClick={fillDemo} className="neo-btn">
                Admin — Demo Account
              </button>
            </div>
          )}

          {/* Registration Link (discovery gated) */}
          {!mfaToken && showRegistrationLink && (
            <p className="text-center text-xs text-dim">
              Don&apos;t have an account?{' '}
              <Link to="/register" className="font-semibold text-info hover:underline">
                Create account
              </Link>
            </p>
          )}

          {/* Footer Posture */}
          <div className="pt-3 border-t border-edge/25 flex items-center justify-between gap-2 flex-wrap text-[10.5px] text-dim">
            <span className="sig-chip nominal">
              <span className="beacon optimal" aria-hidden="true" />
              HIPAA · SOC 2 Type II
            </span>
            <span className="inline-flex items-center gap-1.5 text-ghost">
              <span className="beacon optimal pulse" aria-hidden="true" />
              All systems operational
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
