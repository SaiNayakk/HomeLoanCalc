import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { simulatePlan } from '../lib/plan';
import { defaults } from '../lib/state';
import { byLoanYear } from '../lib/years';
import { Schedule } from './Sections';
import { Tools } from './Tools';

describe('Tools tabs WAI-ARIA markup', () => {
  it('links tablist, tabs, and tabpanel with id, aria-controls, aria-labelledby, and roving tabIndex', () => {
    const html = renderToStaticMarkup(<Tools />);

    expect(html).toContain('role="tablist"');

    const tabs = [...html.matchAll(/<button[^>]*role="tab"[^>]*>/g)].map((m) => m[0]);
    expect(tabs.length).toBeGreaterThanOrEqual(2);

    const activeTabs = tabs.filter((t) => t.includes('aria-selected="true"'));
    const inactiveTabs = tabs.filter((t) => t.includes('aria-selected="false"'));
    expect(activeTabs).toHaveLength(1);
    expect(inactiveTabs.length).toBe(tabs.length - 1);

    // Roving tabIndex: only active tab has tabIndex="0"; others have "-1"
    expect(activeTabs[0]).toContain('tabindex="0"');
    for (const t of inactiveTabs) {
      expect(t).toContain('tabindex="-1"');
    }

    // Active tab's id and aria-controls match the rendered tabpanel
    const activeId = activeTabs[0].match(/id="([^"]+)"/)?.[1];
    const activeControls = activeTabs[0].match(/aria-controls="([^"]+)"/)?.[1];
    expect(activeId).toBeTruthy();
    expect(activeControls).toBeTruthy();

    const panel = html.match(/<div[^>]*role="tabpanel"[^>]*>/)?.[0];
    expect(panel).toBeTruthy();
    expect(panel).toContain(`id="${activeControls}"`);
    expect(panel).toContain(`aria-labelledby="${activeId}"`);
  });
});

describe('Schedule year rows', () => {
  it('renders every year row returned by byLoanYear including partial final years', () => {
    const state = { ...defaults(), amount: 2_000_000, rate: 8.5, years: 20, extra: 30_000, start: '2026-10' };
    const { base, plan, planned } = simulatePlan(state);
    const years = byLoanYear(plan.schedule, state.start);

    expect(plan.actualTenureMonths % 12).not.toBe(0);
    const html = renderToStaticMarkup(
      <Schedule s={state} set={() => {}} plan={plan} base={base} planned={planned} />,
    );
    const expandButtons = [...html.matchAll(/aria-expanded="false"/g)];
    expect(expandButtons).toHaveLength(years.length);
  });
});
