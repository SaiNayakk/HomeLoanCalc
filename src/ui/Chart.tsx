import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { inr, short } from '../lib/format';
import { findInflectionYear, type YearRow } from '../lib/years';

const H = 236, PAD_T = 18, PAD_B = 26, PAD_L = 0, PAD_R = 44;

/** Per-year bars (principal under interest) with the balance line over them. */
export function Chart({
  years,
  baseYears,
  principal,
  basePrincipal,
  isPinnedBaseline = false,
}: {
  years: YearRow[];
  baseYears?: YearRow[];
  principal: number;
  basePrincipal?: number;
  isPinnedBaseline?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const barRefs = useRef<(SVGRectElement | null)[]>([]);
  const [w, setW] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const width = Math.round(el.getBoundingClientRect().width || el.clientWidth);
      if (width > 0) setW(Math.max(180, width));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => {
      const width = Math.round(e.contentRect.width);
      if (width > 0) setW(Math.max(180, width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const inflection = useMemo(() => findInflectionYear(years), [years]);
  const n = Math.max(years.length, baseYears?.length ?? 0);
  const maxBalance = Math.max(principal, basePrincipal ?? 0, 1);
  const chartW = w ?? 0;
  const g = useMemo(() => {
    const innerW = Math.max(1, chartW - PAD_L - PAD_R), innerH = H - PAD_T - PAD_B;
    const band = innerW / Math.max(1, n);
    const barW = Math.max(3, Math.min(26, band * 0.62));
    const maxPaid = Math.max(...years.map((y) => y.principal + y.extra + y.interest), 1);
    const yBar = (v: number) => (v / maxPaid) * innerH;
    const yBal = (v: number) => PAD_T + innerH - (v / maxBalance) * innerH;
    const xMid = (i: number) => PAD_L + band * i + band / 2;
    const line = (rows: YearRow[], startBal: number) => [
      `M${PAD_L},${yBal(startBal)}`,
      ...rows.map((r, i) => `L${xMid(i)},${yBal(r.balance)}`),
    ].join(' ');
    return { innerW, innerH, band, barW, yBar, yBal, xMid, line, maxPaid };
  }, [chartW, n, years, maxBalance]);

  const maxLabels = Math.max(2, Math.floor(g.innerW / 44));
  const every = Math.max(1, Math.ceil(n / maxLabels));
  const h = hover !== null ? years[hover] : null;
  const tipPad = w !== null ? Math.min(95, w / 2) : 95;
  const inflectX = inflection ? g.xMid(inflection.index) : 0;
  const inflectTagX = w !== null ? Math.min(Math.max(inflectX, 18), Math.max(18, w - PAD_R - 18)) : inflectX;

  function onBarKeyDown(e: React.KeyboardEvent<SVGRectElement>, index: number) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setHover((cur) => (cur === index ? null : index));
    } else if (e.key === 'Escape') {
      setHover(null);
    } else if (e.key === 'ArrowRight' && index + 1 < years.length) {
      e.preventDefault();
      barRefs.current[index + 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index - 1 >= 0) {
      e.preventDefault();
      barRefs.current[index - 1]?.focus();
    }
  }

  return (
    <div className="chart" ref={box} onMouseLeave={() => setHover(null)}>
      {w === null ? (
        <div style={{ height: H }} aria-hidden="true" />
      ) : (
        <svg
          width={w}
          height={H}
          role="group"
          aria-label={`Payments per year for ${years.length} years: principal and interest, and the balance left at the end of each year.${inflection ? ` Year ${inflection.yearNumber}: more goes to principal than interest.` : ''}`}
        >
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <line key={f} className="grid" x1={PAD_L} x2={w - PAD_R} y1={PAD_T + g.innerH * (1 - f)} y2={PAD_T + g.innerH * (1 - f)} />
          ))}
          <text className="axis" x={w - PAD_R + 6} y={g.yBal(maxBalance) + 4}>{short(maxBalance)}</text>
          <text className="axis" x={w - PAD_R + 6} y={g.yBal(0)}>₹0</text>
          {hover !== null && <rect className="hover-col" x={PAD_L + g.band * hover} y={PAD_T} width={g.band} height={g.innerH} />}
          {years.map((y, i) => {
            const p = g.yBar(y.principal + y.extra), it = g.yBar(y.interest);
            const x = g.xMid(i) - g.barW / 2, base = PAD_T + g.innerH;
            return (
              <g key={i} aria-hidden="true">
                <rect className="bar-p" x={x} y={base - p} width={g.barW} height={p} rx={1.5} />
                <rect className="bar-i" x={x} y={base - p - it} width={g.barW} height={Math.max(0, it - 1)} rx={1.5} />
                {i % every === 0 && <text className="axis" x={g.xMid(i)} y={H - 6} textAnchor="middle">{y.label}</text>}
              </g>
            );
          })}
          {baseYears && <path className="bal-base" d={g.line(baseYears, basePrincipal ?? principal)} />}
          <path className="bal" d={g.line(years, principal)} />
          {inflection && (
            <g className="inflect-marker" aria-hidden="true">
              <line className="inflect-line" x1={inflectX} x2={inflectX} y1={PAD_T + 10} y2={PAD_T + g.innerH} />
              <circle className="inflect-dot" cx={inflectX} cy={PAD_T + 10} r={3.5} />
              <text className="inflect-tag" x={inflectTagX} y={PAD_T - 2} textAnchor="middle">Yr {inflection.yearNumber}</text>
            </g>
          )}
          {years.map((y, i) => {
            const label = `${y.label}: Principal ${inr(y.principal)}${y.extra > 0 ? `, Prepaid ${inr(y.extra)}` : ''}, Interest ${inr(y.interest)}, Balance after ${inr(y.balance)}`;
            return (
              <rect
                key={`t${i}`}
                ref={(el) => { barRefs.current[i] = el; }}
                className="bar-hit"
                tabIndex={0}
                role="button"
                aria-label={label}
                x={PAD_L + g.band * i + 1}
                y={PAD_T + 1}
                width={Math.max(1, g.band - 2)}
                height={g.innerH + PAD_B - 2}
                rx={4}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onClick={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover((cur) => (cur === i ? null : cur))}
                onKeyDown={(e) => onBarKeyDown(e, i)}
              />
            );
          })}
        </svg>
      )}
      {w !== null && h && hover !== null && (
        <div className="tip" aria-hidden="true" style={{ left: Math.min(Math.max(g.xMid(hover), tipPad), w - tipPad), top: PAD_T + 4 }}>
          <b>{h.label}</b>
          <div><span>Principal</span><span>{short(h.principal)}</span></div>
          {h.extra > 0 && <div><span>Prepaid</span><span>{short(h.extra)}</span></div>}
          <div><span>Interest</span><span>{short(h.interest)}</span></div>
          <div><span>Balance after</span><span>{short(h.balance)}</span></div>
        </div>
      )}
      {inflection && (
        <p className="chart-inflection">
          <span className="inflect-pill">Inflection</span>
          <span>Year {inflection.yearNumber} ({inflection.row.label}): more goes to principal than interest</span>
        </p>
      )}
      <div className="legend">
        <span><i style={{ background: 'var(--green)' }} />Principal</span>
        <span><i style={{ background: 'var(--clay)' }} />Interest</span>
        <span><i style={{ background: 'var(--ink)', height: 2, verticalAlign: 3 }} />Balance left</span>
        {baseYears && (
          <span>
            <i style={{ background: 'var(--muted)', height: 2, verticalAlign: 3 }} />
            {isPinnedBaseline ? 'Pinned baseline balance' : 'Balance without your plan'}
          </span>
        )}
      </div>
    </div>
  );
}
