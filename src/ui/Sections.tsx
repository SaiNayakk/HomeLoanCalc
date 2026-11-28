import { Fragment, useId, useMemo, useState } from 'react';
import type { Simulation } from '../engine/simulate';
import { solvePrepaymentForTargetYear, type PrepaymentFrequency } from '../engine/solver';
import { taxBenefits } from '../engine/tax';
import type { PlanState } from '../lib/state';
import { comparePlans, loanInputFromState, simulationOptionsFromState, type PlanSnapshot } from '../lib/plan';
import { duration, inr, monthDate, monthYear, short, ymOf } from '../lib/format';
import { Chart } from './Chart';
import { byLoanYear } from '../lib/years';
import { Mini, Toggle } from './Field';

type Set = (patch: Partial<PlanState>) => void;
interface Props {
  s: PlanState;
  set: Set;
  plan: Simulation;
  base: Simulation;
  planned: boolean;
  pinned?: PlanSnapshot | null;
  onPin?: () => void;
  onUnpin?: () => void;
}

const endOf = (s: PlanState, months: number) => monthYear(monthDate(s.start, months - 1));

function cadenceText(every: PrepaymentFrequency): string {
  if (every === 1) return 'every month';
  if (every === 3) return 'every 3 months';
  if (every === 6) return 'every 6 months';
  return 'once a year';
}

function Kicker({ n, children }: { n: string; children: React.ReactNode }) {
  return <p className="kicker"><b>{n}</b>{children}</p>;
}

/* ── 01 · The EMI ─────────────────────────────────────────────── */
export function Summary({
  s, plan, base, planned, pinned, onPin, onUnpin, heroRef,
}: Props & { heroRef: React.Ref<HTMLDivElement> }) {
  const interestShare = (plan.totalInterest / s.amount) * 100;
  const saved = base.totalInterest - plan.totalInterest;
  const earlier = base.actualTenureMonths - plan.actualTenureMonths;
  const total = s.amount + plan.totalInterest;
  const pShare = (s.amount / total) * 100;

  const comparison = useMemo(
    () => (pinned ? comparePlans(pinned, { state: s, sim: plan }) : null),
    [pinned, s, plan],
  );

  return (
    <section className="sheet" aria-labelledby="emi-h">
      <div className="summary-head">
        <Kicker n="01">Your monthly EMI</Kicker>
        {(onPin || onUnpin) && (
          <button
            type="button"
            className={pinned ? 'icon-btn pin-active no-print' : 'icon-btn no-print'}
            aria-pressed={!!pinned}
            onClick={pinned ? onUnpin : onPin}
          >
            {pinned ? 'Unpin baseline' : 'Pin as baseline'}
          </button>
        )}
      </div>
      <div ref={heroRef} className="hero-emi" id="emi-h">{inr(plan.monthlyEMI)}<small>a month</small></div>
      <p className="story">
        Over <strong>{duration(plan.actualTenureMonths)}</strong> you&apos;ll pay <strong className="clay">{short(plan.totalInterest)}</strong> in interest,{' '}
        {interestShare >= 100 ? <>more than you borrowed</> : <>{Math.round(interestShare)}% of what you borrow</>}.
        {' '}Your last EMI is in <strong>{endOf(s, plan.actualTenureMonths)}</strong>.
        {planned && saved > 0 && <> Your plan saves <strong>{short(saved)}</strong>{earlier > 0 && <> and ends the loan <strong>{duration(earlier)}</strong> early</>}.</>}
      </p>
      <div className="split" aria-hidden="true"><span className="p" style={{ width: `${pShare}%` }} /><span className="i" style={{ width: `${100 - pShare}%` }} /></div>
      <div className="legend"><span><i style={{ background: 'var(--green)' }} />Principal {Math.round(pShare)}%</span><span><i style={{ background: 'var(--clay)' }} />Interest {Math.round(100 - pShare)}%</span></div>
      <ul className="ledger">
        <li><span>Loan amount</span><span>{inr(s.amount)}</span></li>
        <li><span>Total interest</span><span>{inr(plan.totalInterest)}</span></li>
        {s.fees > 0 && <li><span>Processing fee</span><span>{inr(s.fees)}</span></li>}
        {plan.totalExtraPayments > 0 && <li><span>Of which you prepay</span><span>{inr(plan.totalExtraPayments)}</span></li>}
        <li className="total"><span>Total you pay the bank</span><span>{inr(plan.totalPayable)}</span></li>
      </ul>
      {pinned && comparison && (
        <div className="compare" aria-label="Pinned baseline versus Plan B comparison">
          <div className="compare-head">
            <span>Pinned baseline vs Plan B</span>
            {onUnpin && <button type="button" className="link-btn no-print" onClick={onUnpin}>Unpin</button>}
          </div>
          <div className="compare-table" role="table" aria-label="Scenario comparison">
            <div className="compare-row compare-cols" role="row">
              <span className="compare-metric" role="columnheader">Metric</span>
              <span className="compare-val" role="columnheader">Baseline</span>
              <span className="compare-val" role="columnheader">Plan B</span>
            </div>
            <div className="compare-row" role="row">
              <span className="compare-metric" role="rowheader">Monthly EMI</span>
              <div className="compare-pair" role="none">
                <span className="compare-val" role="cell"><small>Baseline</small>{inr(pinned.sim.monthlyEMI)}</span>
                <span className="compare-val" role="cell"><small>Plan B</small>{inr(plan.monthlyEMI)}</span>
              </div>
            </div>
            <div className="compare-row" role="row">
              <span className="compare-metric" role="rowheader">Total interest</span>
              <div className="compare-pair" role="none">
                <span className="compare-val" role="cell"><small>Baseline</small>{inr(pinned.sim.totalInterest)}</span>
                <span className="compare-val" role="cell"><small>Plan B</small>{inr(plan.totalInterest)}</span>
              </div>
            </div>
            <div className="compare-row" role="row">
              <span className="compare-metric" role="rowheader">Tenure</span>
              <div className="compare-pair" role="none">
                <span className="compare-val" role="cell"><small>Baseline</small>{duration(pinned.sim.actualTenureMonths)}</span>
                <span className="compare-val" role="cell"><small>Plan B</small>{duration(plan.actualTenureMonths)}</span>
              </div>
            </div>
            <div className="compare-row" role="row">
              <span className="compare-metric" role="rowheader">Payoff date</span>
              <div className="compare-pair" role="none">
                <span className="compare-val" role="cell"><small>Baseline</small>{endOf(pinned.state, pinned.sim.actualTenureMonths)}</span>
                <span className="compare-val" role="cell"><small>Plan B</small>{endOf(s, plan.actualTenureMonths)}</span>
              </div>
            </div>
          </div>
          {comparison.isUnchanged ? (
            <p className="note">Baseline pinned. Change any input or prepayment to compare Plan B side by side.</p>
          ) : (
            <div className={comparison.interestSaved < 0 ? 'callout warn' : 'callout'}>
              <span
                className="callout-num"
                style={comparison.interestSaved < 0 ? { color: 'var(--clay)' } : undefined}
              >
                {comparison.interestSaved > 0
                  ? short(comparison.interestSaved)
                  : comparison.interestSaved < 0
                    ? `+${short(-comparison.interestSaved)}`
                    : '₹0'}
              </span>
              <span>
                {comparison.interestSaved > 0 && (
                  <>
                    saved in interest ({inr(comparison.interestSaved)} less than baseline)
                    {comparison.tenureMonthsSaved > 0 && <> and ends <b>{duration(comparison.tenureMonthsSaved)}</b> earlier</>}
                    {comparison.tenureMonthsSaved < 0 && <> with <b>{duration(-comparison.tenureMonthsSaved)}</b> longer tenure</>}
                    .
                  </>
                )}
                {comparison.interestSaved < 0 && (
                  <>
                    more interest than baseline ({inr(-comparison.interestSaved)} extra)
                    {comparison.tenureMonthsSaved < 0 && <> and ends <b>{duration(-comparison.tenureMonthsSaved)}</b> later</>}
                    {comparison.tenureMonthsSaved > 0 && <> while ending <b>{duration(comparison.tenureMonthsSaved)}</b> earlier</>}
                    .
                  </>
                )}
                {comparison.interestSaved === 0 && (
                  <>
                    interest difference vs baseline
                    {comparison.tenureMonthsSaved !== 0 && (
                      <>
                        ; ends <b>{duration(Math.abs(comparison.tenureMonthsSaved))}</b>{' '}
                        {comparison.tenureMonthsSaved > 0 ? 'earlier' : 'later'}
                      </>
                    )}
                    .
                  </>
                )}
              </span>
            </div>
          )}
        </div>
      )}
      {plan.emiRaised && (
        <p className="callout warn">At the higher rate, the EMI wouldn&apos;t cover the month&apos;s interest, so it&apos;s been raised to keep the loan shrinking. Banks do the same, usually after asking you.</p>
      )}
    </section>
  );
}

/* ── 02 · Where the money goes ────────────────────────────────── */
export function Flow({ s, plan, base, planned, pinned }: Props) {
  const years = useMemo(() => byLoanYear(plan.schedule, s.start), [plan, s.start]);
  const compareYears = useMemo(() => {
    if (pinned) return byLoanYear(pinned.sim.schedule, pinned.state.start);
    return planned ? byLoanYear(base.schedule, s.start) : undefined;
  }, [pinned, planned, base, s.start]);
  const firstYear = years[0];
  const firstShare = firstYear ? (firstYear.interest / (firstYear.interest + firstYear.principal)) * 100 : 0;
  return (
    <section className="sheet section">
      <Kicker n="02">Where the money goes</Kicker>
      <h2 className="h2">Early EMIs are mostly interest</h2>
      <p className="lede">In the first year, {Math.round(firstShare)}% of what you pay is interest. That share falls every year, which is why money prepaid early saves the most.</p>
      <Chart
        years={years}
        baseYears={compareYears}
        principal={s.amount}
        basePrincipal={pinned?.state.amount}
        isPinnedBaseline={!!pinned}
      />
    </section>
  );
}

/* ── 03 · Pay it off sooner ───────────────────────────────────── */
export function PayOff({ s, set, plan, base, fiveK }: Props & { fiveK: { saved: number; earlier: number } }) {
  const saved = base.totalInterest - plan.totalInterest;
  const earlier = base.actualTenureMonths - plan.actualTenureMonths;
  const perRupee = plan.totalExtraPayments > 0 ? saved / plan.totalExtraPayments : 0;

  const freqId = useId();
  const [targetYears, setTargetYears] = useState(() => Math.max(1, Math.min(s.years - 5, Math.round(s.years / 2))));
  const [solverEvery, setSolverEvery] = useState<PrepaymentFrequency>(s.every);

  const solved = useMemo(() => {
    const input = loanInputFromState(s);
    const { options } = simulationOptionsFromState(s, input);
    return solvePrepaymentForTargetYear({
      input,
      targetYears,
      frequencyMonths: solverEvery,
      options,
    });
  }, [s, targetYears, solverEvery]);

  const targetPresets = useMemo(
    () => [5, 8, 10, 12, 15, 20].filter((y) => y < s.years).slice(0, 4),
    [s.years],
  );

  return (
    <section className="sheet section">
      <Kicker n="03">Pay it off sooner</Kicker>
      <h2 className="h2">Small extras, big difference</h2>
      <p className="lede">Anything you pay beyond the EMI goes straight to the principal. Most banks don&apos;t charge for prepaying a floating-rate home loan.</p>
      <div className="grid2">
        <Mini label="Extra payment" money value={s.extra || ''} onChange={(v) => set({ extra: Math.max(0, Number(v) || 0) })} />
        <div className="mini">
          <label htmlFor="every">How often</label>
          <select id="every" value={s.every} onChange={(e) => set({ every: Number(e.target.value) as PlanState['every'] })}>
            <option value={1}>Every month</option><option value={3}>Every 3 months</option><option value={6}>Every 6 months</option><option value={12}>Once a year</option>
          </select>
        </div>
        <Mini label="Starting" type="month" value={s.extraFrom} onChange={(v) => v && set({ extraFrom: v })} />
      </div>
      <div className="grid2" style={{ marginTop: 14 }}>
        <Mini label="One-time lump sum" money value={s.lump || ''} onChange={(v) => set({ lump: Math.max(0, Number(v) || 0) })} />
        <Mini label="Paid in" type="month" value={s.lumpAt} onChange={(v) => v && set({ lumpAt: v })} />
      </div>
      <div style={{ marginTop: 18 }}>
        <Toggle on={s.stepOn} onChange={(v) => set({ stepOn: v })} title="Raise the EMI as your salary grows" sub="A small yearly increase closes the loan years early." />
        {s.stepOn && (
          <div className="grid2" style={{ paddingBottom: 6 }}>
            <Mini label="Increase by" suffix="%" value={s.stepPct} onChange={(v) => set({ stepPct: Math.min(50, Math.max(0, Number(v) || 0)) })} />
            <Mini label="Every" suffix="years" value={s.stepYears} step={1} minValid={1} onChange={(v) => set({ stepYears: Math.min(10, Math.max(1, Math.round(Number(v) || 1))) })} />
          </div>
        )}
      </div>
      {saved > 0 ? (
        <div className="callout">
          <span className="callout-num">{short(saved)}</span>
          <span>less interest{earlier > 0 && <>, and the loan ends in <b>{endOf(s, plan.actualTenureMonths)}</b> instead of {endOf(s, base.actualTenureMonths)}</>}.
            {perRupee > 0 && <> Every rupee you prepay saves about <b>₹{perRupee.toFixed(2)}</b> of interest.</>}</span>
        </div>
      ) : (
        <p className="note">
          For example, ₹5,000 extra a month on this loan would save <b>{short(fiveK.saved)}</b> of interest and end it {duration(fiveK.earlier)} early.{' '}
          <button className="link-btn" onClick={() => set({ extra: 5000, every: 1 })}>Try it</button>
        </p>
      )}

      <div className="solver-box">
        <div className="solver-head">
          <p className="solver-title">Debt-free target solver</p>
          <span className="field-words">I want to be debt-free by year {targetYears}</span>
        </div>
        <div className="grid2">
          <Mini
            label="Debt-free by year"
            suffix="years"
            value={targetYears}
            min={1}
            max={40}
            step={1}
            minValid={1}
            onChange={(v) => setTargetYears(Math.min(40, Math.max(1, Math.round(Number(v) || 1))))}
          />
          <div className="mini">
            <label htmlFor={freqId}>Solve for prepayment</label>
            <select
              id={freqId}
              value={solverEvery}
              onChange={(e) => setSolverEvery(Number(e.target.value) as PrepaymentFrequency)}
            >
              <option value={1}>Every month</option>
              <option value={3}>Every 3 months</option>
              <option value={6}>Every 6 months</option>
              <option value={12}>Once a year</option>
            </select>
          </div>
        </div>
        {targetPresets.length > 0 && (
          <div className="chips" aria-label="Target year presets">
            {targetPresets.map((y) => (
              <button
                key={y}
                type="button"
                className="chip"
                aria-pressed={targetYears === y}
                onClick={() => setTargetYears(y)}
              >
                Year {y}
              </button>
            ))}
          </div>
        )}
        {solved.status === 'solved' && (
          <div className="callout">
            <span className="callout-num">{short(solved.requiredExtra)}</span>
            <div className="solver-body">
              <span>
                Pay <b>{inr(solved.requiredExtra)}</b> {cadenceText(solverEvery)} to be debt-free in{' '}
                <b>{duration(solved.resultingTenureMonths)}</b> ({endOf(s, solved.resultingTenureMonths)}), saving{' '}
                <b>{short(solved.interestSaved)}</b> in interest.
              </span>
              <div>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => set({ extra: solved.requiredExtra, every: solverEvery })}
                >
                  Apply to plan
                </button>
              </div>
            </div>
          </div>
        )}
        {solved.status === 'already-met' && (
          <p className="note">
            Target already met — without extra recurring prepayments, the loan already finishes in{' '}
            <b>{duration(solved.resultingTenureMonths)}</b> ({endOf(s, solved.resultingTenureMonths)}).
          </p>
        )}
        {solved.status === 'impossible' && (
          <div className="callout warn">
            <span>
              {solved.reason === 'invalid-target'
                ? 'Choose a target of at least 1 year.'
                : `Year ${targetYears} cannot be reached with extra payments starting in ${s.extraFrom}. Move "Starting" earlier or pick a later year.`}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

/* ── 04 · If rates change ─────────────────────────────────────── */
export function Rates({ s, set, plan }: Props) {
  const add = () => {
    const last = s.changes.at(-1);
    const at = last ? ymOf(monthDate(last.at, 12)) : ymOf(monthDate(s.start, 12));
    set({ ratesOn: true, changes: [...s.changes, { at, rate: Math.max(0, Number(((last?.rate ?? s.rate) - 0.25).toFixed(2))) }] });
  };
  return (
    <section className="sheet section">
      <Kicker n="04">If rates change</Kicker>
      <h2 className="h2">Floating rates move with the repo rate</h2>
      <p className="lede">When your rate changes, banks usually keep the EMI and change the tenure. You can ask for the opposite.</p>
      <Toggle on={s.ratesOn} onChange={(v) => { if (v && !s.changes.length) add(); else set({ ratesOn: v }); }} title="Model a rate change" />
      {s.ratesOn && (
        <>
          {s.changes.map((c, i) => (
            <div className="rate-row" key={i}>
              <div className="rate-from"><Mini label="From" type="month" value={c.at} onChange={(v) => v && set({ changes: s.changes.map((x, j) => (j === i ? { ...x, at: v } : x)) })} /></div>
              <div className="rate-pair">
                <div style={{ flex: 1, minWidth: 0 }}><Mini label="New rate" suffix="%" value={c.rate} step={0.05} onChange={(v) => set({ changes: s.changes.map((x, j) => (j === i ? { ...x, rate: Math.min(30, Math.max(0, Number(v) || 0)) } : x)) })} /></div>
                <button className="remove" aria-label="Remove this rate change" onClick={() => { const changes = s.changes.filter((_, j) => j !== i); set({ changes, ratesOn: changes.length > 0 }); }}>×</button>
              </div>
            </div>
          ))}
          <div className="row" style={{ justifyContent: 'space-between', marginTop: 6 }}>
            <button className="link-btn" onClick={add}>Add another change</button>
            <div className="seg" role="group" aria-label="When the rate changes">
              <button aria-pressed={s.rateMode === 'reduce-tenure'} onClick={() => set({ rateMode: 'reduce-tenure' })}>Keep EMI</button>
              <button aria-pressed={s.rateMode === 'reduce-emi'} onClick={() => set({ rateMode: 'reduce-emi' })}>Keep tenure</button>
            </div>
          </div>
          <p className="note">With these changes the loan runs {duration(plan.actualTenureMonths)} and costs {short(plan.totalInterest)} in interest.</p>
        </>
      )}
    </section>
  );
}

/* ── 05 · Tax ─────────────────────────────────────────────────── */
export function Tax({ s, set, plan }: Props) {
  const t = useMemo(() => taxBenefits(plan.schedule, `${s.start}-01`, { regime: s.regime, slabRate: s.slab, used80C: s.used80C, borrowers: s.borrowers }), [plan, s.start, s.regime, s.slab, s.used80C, s.borrowers]);
  const [all, setAll] = useState(false);
  const rows = all ? t.years : t.years.slice(0, 6);
  return (
    <section className="sheet section">
      <Kicker n="05">Income tax</Kicker>
      <h2 className="h2">What the loan saves you in tax</h2>
      <p className="lede">For a house you live in. The answer depends first on your tax regime.</p>
      <div className="row" style={{ marginBottom: 16 }}>
        <div className="seg" role="group" aria-label="Tax regime">
          <button aria-pressed={s.regime === 'old'} onClick={() => set({ regime: 'old' })}>Old regime</button>
          <button aria-pressed={s.regime === 'new'} onClick={() => set({ regime: 'new' })}>New regime</button>
        </div>
      </div>
      {s.regime === 'new' ? (
        <p className="callout warn">Under the new regime, the default since 2023-24, a home loan on a house you live in gives no deduction: no 80C for principal and no 24(b) for interest. If the loan is a big part of your deductions, compare both regimes on your full income before you file.</p>
      ) : (
        <>
          <div className="grid2">
            <div className="mini">
              <label>Your tax slab</label>
              <div className="seg" role="group" aria-label="Tax slab">{[5, 20, 30].map((r) => <button key={r} aria-pressed={s.slab === r} onClick={() => set({ slab: r })}>{r}%</button>)}</div>
            </div>
            <div className="mini">
              <label>Borrowers</label>
              <div className="seg" role="group" aria-label="Borrowers">
                <button aria-pressed={s.borrowers === 1} onClick={() => set({ borrowers: 1 })}>Just me</button>
                <button aria-pressed={s.borrowers === 2} onClick={() => set({ borrowers: 2 })}>Two, jointly</button>
              </div>
            </div>
            <Mini label={`80C already used${s.borrowers === 2 ? ' by each' : ''} (EPF, PPF, insurance)`} money value={s.used80C || ''} onChange={(v) => set({ used80C: Math.min(150_000, Math.max(0, Number(v) || 0)) })} />
          </div>
          <div className="callout">
            <span className="callout-num">{short(t.totalSaving)}</span>
            <span>in tax saved over the loan, including 4% cess.{t.years[1] && <> A full year like {t.years[1].fy} saves <b>{inr(t.years[1].saving)}</b>.</>}</span>
          </div>
          {t.cappedYears > 0 && (
            <p className="note">In {t.cappedYears} year{t.cappedYears === 1 ? '' : 's'}, interest is above the ₹2 lakh 24(b) limit{s.borrowers === 2 ? ' for each borrower' : ''}, so part of it isn&apos;t deductible.{s.borrowers === 1 && ' A co-owner who is also a co-borrower can claim their own ₹2 lakh.'}</p>
          )}
          <div className="table-wrap" style={{ marginTop: 16 }}>
            <table>
              <thead><tr><th>Financial year</th><th>Interest paid</th><th>24(b)</th><th>Principal paid</th><th>80C</th><th>Tax saved</th></tr></thead>
              <tbody>
                {rows.map((y) => (
                  <tr key={y.fy} style={{ cursor: 'default' }}>
                    <td>{y.fy}</td><td>{inr(y.interest)}</td><td>{inr(y.deduction24b)}</td><td>{inr(y.principal)}</td><td>{inr(y.deduction80C)}</td><td className="green">{inr(y.saving)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {t.years.length > 6 && <button className="link-btn" style={{ marginTop: 10 }} onClick={() => setAll(!all)}>{all ? 'Show fewer years' : `Show all ${t.years.length} years`}</button>}
        </>
      )}
      <p className="note">An estimate for planning, not tax advice. It ignores surcharge, the pre-construction interest rule and rented-out property. Limits: 24(b) ₹2,00,000 and 80C ₹1,50,000 a year, per borrower.</p>
    </section>
  );
}

/* ── 06 · Year by year ────────────────────────────────────────── */
export function Schedule({ s, plan }: Props) {
  const years = useMemo(() => byLoanYear(plan.schedule, s.start), [plan, s.start]);
  const [open, setOpen] = useState<number | null>(null);
  const hasExtra = plan.totalExtraPayments > 0;
  function csv() {
    const head = 'Month,EMI,Principal,Prepaid,Interest,Balance,Rate';
    const body = plan.schedule.map((r) => [ymOf(monthDate(s.start, r.month - 1)), r.emiPayment, r.principal, r.extraPrincipal, r.interest, r.closingBalance, r.currentRate].join(','));
    const url = URL.createObjectURL(new Blob([[head, ...body].join('\n')], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: `home-loan-schedule-${s.start}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return (
    <section className="sheet section">
      <Kicker n="06">Year by year</Kicker>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
        <h2 className="h2" style={{ margin: 0 }}>The full schedule</h2>
        <div className="row no-print">
          <button className="icon-btn" onClick={csv}>Download CSV</button>
          <button className="icon-btn" onClick={() => window.print()}>Print</button>
        </div>
      </div>
      <p className="lede">Tap a year to see its months.</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Year</th><th>Principal</th>{hasExtra && <th>Prepaid</th>}<th>Interest</th><th>Balance</th></tr></thead>
          <tbody>
            {years.map((y, i) => (
              <Fragment key={i}>
                <tr onClick={() => setOpen(open === i ? null : i)}>
                  <td>
                    <button
                      type="button"
                      className="row-btn"
                      aria-expanded={open === i}
                      aria-label={`Year ${y.label}, ${open === i ? 'hide' : 'show'} monthly breakdown`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpen(open === i ? null : i);
                      }}
                    >
                      <span aria-hidden="true">{open === i ? '▾' : '▸'}</span>
                      <span>{y.label}</span>
                    </button>
                  </td>
                  <td className="green">{inr(y.principal)}</td>{hasExtra && <td>{inr(y.extra)}</td>}<td className="clay">{inr(y.interest)}</td><td>{inr(y.balance)}</td>
                </tr>
                {open === i && plan.schedule.slice(i * 12, i * 12 + 12).map((r) => (
                  <tr className="sub" key={r.month}>
                    <td>&nbsp;&nbsp;{monthYear(monthDate(s.start, r.month - 1))}</td><td>{inr(r.principal)}</td>{hasExtra && <td>{inr(r.extraPrincipal)}</td>}<td>{inr(r.interest)}</td><td>{inr(r.closingBalance)}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
