import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { simulate } from './engine/simulate';
import { simulatePlan, type PlanSnapshot } from './lib/plan';
import { fromQuery, toQuery, type PlanState } from './lib/state';
import { duration, inr, short, words } from './lib/format';
import { Field, MoneyInput } from './ui/Field';
import { Flow, PayOff, Rates, Schedule, Summary, Tax } from './ui/Sections';
import { Faq, Tools } from './ui/Tools';

function Mark() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="var(--ink)" />
      <path d="M8 16.5 16 9l8 7.5" fill="none" stroke="var(--paper)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11 15v8h10v-8" fill="none" stroke="var(--paper)" strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx="16" cy="19" r="1.9" fill="var(--green)" />
    </svg>
  );
}

function useTheme() {
  const [dark, setDark] = useState(() => {
    try { const t = localStorage.getItem('theme'); if (t) return t === 'dark'; } catch { /* storage blocked */ }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#121311' : '#f5f2ea');
  }, [dark]);
  const toggle = () => setDark((d) => { try { localStorage.setItem('theme', d ? 'light' : 'dark'); } catch { /* ignore */ } return !d; });
  return { dark, toggle };
}

export default function App() {
  const [s, setS] = useState<PlanState>(() => fromQuery(window.location.search));
  const set = useCallback((patch: Partial<PlanState>) => setS((prev) => ({ ...prev, ...patch })), []);
  const [pinnedState, setPinnedState] = useState<PlanState | null>(null);
  const { dark, toggle } = useTheme();
  const [copied, setCopied] = useState(false);

  // The address bar always holds the current calculation, so reloading or sharing keeps it.
  useEffect(() => {
    const t = setTimeout(() => window.history.replaceState(null, '', `?${toQuery(s)}`), 250);
    return () => clearTimeout(t);
  }, [s]);

  const { base, plan, planned, fiveK } = useMemo(() => {
    const result = simulatePlan(s);
    const five = simulate(result.input, { prepayment: { extraEMIMonthly: 5000 } });
    return {
      ...result,
      fiveK: {
        saved: result.base.totalInterest - five.totalInterest,
        earlier: result.base.actualTenureMonths - five.actualTenureMonths,
      },
    };
  }, [s]);

  const pinned: PlanSnapshot | null = useMemo(
    () => (pinnedState ? { state: pinnedState, sim: simulatePlan(pinnedState).plan } : null),
    [pinnedState],
  );

  // On phones, keep the EMI in view once the big figure scrolls away.
  const hero = useRef<HTMLDivElement>(null);
  const [dock, setDock] = useState(false);
  useEffect(() => {
    if (!hero.current) return;
    const io = new IntersectionObserver(([e]) => setDock(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(hero.current);
    return () => io.disconnect();
  }, []);

  function share() {
    navigator.clipboard?.writeText(window.location.href).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); });
  }

  const dockBaseline = pinned?.sim ?? base;
  const dockSaved = Math.round((dockBaseline.totalInterest - plan.totalInterest) * 100) / 100;
  const dockPillClass = dockSaved > 0 ? 'dock-pill save' : dockSaved < 0 ? 'dock-pill cost' : 'dock-pill neutral';
  const dockPillText = dockSaved > 0
    ? `Saves ${short(dockSaved)} vs baseline`
    : dockSaved < 0
      ? `+${short(-dockSaved)} vs baseline`
      : pinned
        ? 'Same as baseline'
        : '₹0 saved vs baseline';

  const props = {
    s,
    set,
    plan,
    base,
    planned,
    pinned,
    onPin: () => setPinnedState(s),
    onUnpin: () => setPinnedState(null),
  };

  return (
    <>
      <header className="wrap top">
        <a className="brand" href="/" aria-label="HomeLoanCalc home"><Mark /><span className="brand-name">HomeLoan<i>Calc</i></span></a>
        <div className="top-actions">
          <button className="icon-btn" onClick={share}>{copied ? 'Link copied' : 'Share'}</button>
          <button className="icon-btn" onClick={toggle} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}>{dark ? 'Light' : 'Dark'}</button>
        </div>
      </header>

      <main className="wrap layout">
        <aside className="panel" aria-label="Your loan">
          <h1 className="panel-title">Home loan EMI calculator</h1>
          <p className="panel-sub">Change anything; everything updates as you type.</p>
          <Field label="Loan amount" money value={s.amount} onChange={(v) => set({ amount: Math.round(v) })} min={500_000} max={30_000_000} step={100_000} minValid={10_000}
            hint={`₹${words(s.amount)}`} presets={[{ label: '25 L', value: 2_500_000 }, { label: '50 L', value: 5_000_000 }, { label: '75 L', value: 7_500_000 }, { label: '1 Cr', value: 10_000_000 }]} />
          <Field label="Interest rate" value={s.rate} onChange={(v) => set({ rate: Math.min(30, v) })} min={6} max={14} step={0.05} decimals={2} minValid={0} suffix="%" hint="per year, floating" ticks={['6%', '14%']} />
          <Field label="Tenure" value={s.years} onChange={(v) => set({ years: Math.min(40, Math.max(1, Math.round(v))) })} min={1} max={30} step={1} minValid={1} suffix="years" ticks={['1 year', '30 years']}
            presets={[10, 15, 20, 25, 30].map((y) => ({ label: `${y} y`, value: y }))} />
          <div className="field">
            <div className="field-head"><label htmlFor="start">First EMI</label><span className="field-words">used for dates and tax years</span></div>
            <div className="field-box"><input id="start" type="month" value={s.start} onChange={(e) => e.target.value && set({ start: e.target.value })} /></div>
          </div>
          <div className="field">
            <div className="field-head"><label htmlFor="fees">Processing fee</label><span className="field-words">optional</span></div>
            <div className="field-box"><span className="field-affix">₹</span><MoneyInput id="fees" value={s.fees} onCommit={(v) => set({ fees: v })} /></div>
          </div>
        </aside>

        <div>
          <Summary {...props} heroRef={hero} />
          <Flow {...props} />
          <PayOff {...props} fiveK={fiveK} />
          <Rates {...props} />
          <Tax {...props} />
          <Schedule {...props} />
          <Tools />
          <Faq />
        </div>
      </main>

      <footer className="wrap foot">
        <span>HomeLoanCalc · made by <a href="https://saiworks.nncs.in">Sai</a>, served from an old Android phone.</span>
        <span>Estimates for planning. Your bank&apos;s figures are final.</span>
      </footer>

      <div className={`dock${dock ? ' show' : ''}`} aria-hidden={!dock}>
        <div className="dock-main">
          <b>{inr(plan.monthlyEMI)}</b>
          <span>a month for {duration(plan.actualTenureMonths)}</span>
          <span
            className={dockPillClass}
            aria-label={
              dockSaved > 0
                ? `Interest saved vs baseline: ${inr(dockSaved)}`
                : dockSaved < 0
                  ? `Extra interest vs baseline: ${inr(-dockSaved)}`
                  : 'No interest difference vs baseline'
            }
          >
            {dockPillText}
          </span>
        </div>
        <button
          className="icon-btn dock-edit"
          tabIndex={dock ? 0 : -1}
          onClick={() => window.scrollTo({
            top: 0,
            behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
          })}
        >
          Edit loan
        </button>
      </div>
    </>
  );
}
