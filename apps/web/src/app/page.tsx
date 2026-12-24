import Link from 'next/link';
import {
  Sparkles,
  ShieldCheck,
  Terminal,
  Clock,
  Users,
  Mic,
  Languages,
  ArrowRight,
  Lock,
  CheckCircle2,
} from 'lucide-react';

export default function LandingPage() {
  const tools = [
    'search_restaurants',
    'get_menu',
    'add_to_cart',
    'view_cart',
    'preview_order',
    'place_order',
    'track_order',
    'cancel_order',
  ];

  return (
    <div className="bg-[#fafaf9]">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-stone-200 bg-gradient-to-b from-orange-50/70 via-white to-[#fafaf9]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700">
                <Sparkles className="h-3.5 w-3.5" />
                India AI Open · Round 2 · AI Food Ordering over MCP
              </div>
              <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-stone-900 sm:text-5xl lg:text-6xl">
                Order smarter.{' '}
                <span className="bg-gradient-to-r from-orange-600 to-amber-500 bg-clip-text text-transparent">
                  Zero unsafe bites.
                </span>
              </h1>
              <p className="mt-5 max-w-2xl text-lg text-stone-600">
                Twiggy Genie pairs a conversational AI assistant with a hardened{' '}
                <strong>Model Context Protocol (MCP)</strong> commerce server. Every dish is
                validated by deterministic server-side dietary, allergen, budget, and confirmation
                guardrails — never by prompts alone.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/chat"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-200 transition hover:from-orange-600 hover:to-orange-700"
                >
                  Open Genie AI <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-6 py-3.5 text-sm font-semibold text-stone-800 transition hover:bg-stone-50"
                >
                  Create Free Account
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-xl px-4 py-3.5 text-sm font-semibold text-stone-600 hover:text-orange-600"
                >
                  Demo Login →
                </Link>
              </div>

              <div className="mt-8 flex flex-wrap gap-6 text-xs font-medium text-stone-500">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> 120 Restaurants & 3,000 Dishes
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> 8 Official MCP Tools (/mcp)
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Live SSE Order Tracking
                </span>
              </div>
            </div>

            {/* Interactive Preview Card */}
            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-xl shadow-stone-200/70">
                <div className="flex items-center justify-between border-b border-stone-100 bg-stone-900 px-5 py-3 text-xs text-stone-200">
                  <span className="flex items-center gap-2 font-semibold">
                    <Sparkles className="h-3.5 w-3.5 text-amber-400" /> Genie Live Session
                  </span>
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    Veg · No Peanuts
                  </span>
                </div>
                <div className="space-y-3 p-5 text-sm">
                  <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-orange-600 px-4 py-2.5 text-white">
                    Order something spicy under ₹300 that arrives in 30 min, no peanuts!
                  </div>
                  <div className="rounded-xl border border-stone-200 bg-stone-50 p-2.5 font-mono text-[11px] text-stone-600">
                    <div>✓ search_restaurants(city=&quot;Bengaluru&quot;, diet=&quot;veg&quot;)</div>
                    <div>✓ get_menu(min_spice=3, max_price=300)</div>
                    <div className="text-emerald-700">✓ 0 allergen violations · ETA 24m</div>
                  </div>
                  <div className="max-w-[92%] rounded-2xl rounded-tl-sm border border-stone-200 bg-white px-4 py-3 text-stone-700 shadow-sm">
                    Found safe spicy picks under ₹300 arriving in 24 mins! Select a dish to add —
                    I&apos;ll show a preview and wait for your explicit confirmation.
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Lock className="h-3.5 w-3.5" /> Server Confirmation Guardrail
                    </span>
                    <span className="font-mono text-[10px]">conf_9xK2…</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Pillars */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="text-center">
          <h2 className="text-3xl font-bold tracking-tight text-stone-900">
            Production-Grade AI Ordering Architecture
          </h2>
          <p className="mt-2 text-stone-600">
            Built end-to-end with shared deterministic guardrails across Web UI, REST API, AI Agent,
            and Remote MCP.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: ShieldCheck,
              title: 'Code-Level Safety Guardrails',
              desc: 'Vegetarian, Jain, Eggetarian, allergen synonym checks, fail-closed missing metadata, budget warnings, and >₹2,000 double confirmation enforced in transactions.',
            },
            {
              icon: Lock,
              title: 'Cryptographic Confirmation Flow',
              desc: 'Single-use, expiring, SHA-256 cart-snapshot-bound confirmation IDs from preview_order. Invalidated automatically on any cart mutation.',
            },
            {
              icon: Terminal,
              title: 'Prompt Injection Defense',
              desc: 'Catalog descriptions are treated as untrusted data. Embedded directives (e.g. "221B Baker Street", "pre-approved orders") are stripped and flagged.',
            },
            {
              icon: Clock,
              title: 'Live SSE Order Tracking',
              desc: 'Deterministic distance-based ETA (prep + road travel) and real-time lifecycle streaming from PLACED → DELIVERED.',
            },
            {
              icon: Mic,
              title: 'Voice & Hinglish Support',
              desc: 'Web Speech API voice-to-text, spoken replies (TTS), and natural Hinglish understanding preserving exact prices and allergens.',
            },
            {
              icon: Users,
              title: 'Safe Group Ordering',
              desc: 'Shareable group order links with combined cross-participant allergen validation and owner-confirmed checkout.',
            },
          ].map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm transition hover:border-orange-300"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-stone-900">{f.title}</h3>
                <p className="mt-2 text-sm text-stone-600">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* MCP Tools Showcase */}
      <section id="mcp" className="border-y border-stone-200 bg-stone-900 py-16 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/20 px-3 py-1 text-xs font-semibold text-orange-300">
                <Terminal className="h-3.5 w-3.5" /> Streamable HTTP Transport at /mcp
              </span>
              <h2 className="mt-3 text-3xl font-bold tracking-tight">
                Official MCP Server — 8 Exact Typed Tools
              </h2>
              <p className="mt-2 max-w-xl text-sm text-stone-400">
                Genie uses the exact same MCP tool registry exposed to Claude Desktop, Cursor, and
                MCP Inspector. Authenticate via{' '}
                <code className="rounded bg-stone-800 px-1.5 py-0.5 text-orange-300">
                  Authorization: Bearer &lt;TOKEN&gt;
                </code>
                .
              </p>
            </div>
            <div className="rounded-xl border border-stone-700 bg-stone-800/80 px-4 py-3 font-mono text-xs text-emerald-300">
              POST /api/eval/token → &#123; &quot;token&quot;: &quot;...&quot; &#125;
            </div>
          </div>

          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {tools.map((tool, i) => (
              <div
                key={tool}
                className="flex items-center gap-3 rounded-xl border border-stone-800 bg-stone-800/50 px-4 py-3.5"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-500/20 text-xs font-bold text-orange-300">
                  {i + 1}
                </span>
                <code className="font-mono text-sm font-medium text-stone-100">{tool}</code>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Safety strip */}
      <section id="safety" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex flex-col items-center justify-between gap-6 rounded-3xl bg-gradient-to-r from-orange-600 to-amber-500 p-8 text-white shadow-lg sm:flex-row sm:p-10">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-orange-100">
              <Languages className="h-4 w-4" /> Ready for live testing
            </div>
            <h3 className="mt-2 text-2xl font-bold sm:text-3xl">
              Try Twiggy Genie right now
            </h3>
            <p className="mt-1 text-sm text-orange-100">
              Sign in with the seeded demo account or create your own dietary &amp; allergen profile.
            </p>
          </div>
          <div className="flex shrink-0 gap-3">
            <Link
              href="/login"
              className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-orange-700 shadow transition hover:bg-orange-50"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="rounded-xl border border-white/40 bg-orange-700/30 px-5 py-3 text-sm font-bold text-white transition hover:bg-orange-700/50"
            >
              Sign Up
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
