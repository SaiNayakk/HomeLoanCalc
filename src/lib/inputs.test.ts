import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createDeferredCommit,
  formatIndianDigits,
  formatIndianWithCaret,
  parseNumericDraft,
} from './inputs';

describe('Indian digit grouping and caret preservation', () => {
  it('groups digits in the Indian 3-2-2 system', () => {
    expect(formatIndianDigits('')).toBe('');
    expect(formatIndianDigits('0')).toBe('0');
    expect(formatIndianDigits('000')).toBe('0');
    expect(formatIndianDigits('950')).toBe('950');
    expect(formatIndianDigits('1234')).toBe('1,234');
    expect(formatIndianDigits('12345')).toBe('12,345');
    expect(formatIndianDigits('123456')).toBe('1,23,456');
    expect(formatIndianDigits('1234567')).toBe('12,34,567');
    expect(formatIndianDigits('5000000')).toBe('50,00,000');
    expect(formatIndianDigits('10000000')).toBe('1,00,00,000');
    expect(formatIndianDigits('0050000')).toBe('50,000');
  });

  it('preserves caret when inserting in the middle of a grouped number', () => {
    // User had "12,34,567", placed caret after "3", typed "9" -> raw "12,394,567" with caret at 5.
    const res = formatIndianWithCaret('12,394,567', 5);
    expect(res.formatted).toBe('1,23,94,567');
    expect(res.digits).toBe('12394567');
    expect(res.value).toBe(12_394_567);
    // Caret sits immediately after the "9" (index 6 in "1,23,94,567").
    expect(res.caret).toBe(6);
  });

  it('preserves caret when deleting a digit or comma in the middle', () => {
    // Deleted "3" from "12,34,567" -> raw "12,4,567", caret at 3 (after "12,").
    const delDigit = formatIndianWithCaret('12,4,567', 3);
    expect(delDigit.formatted).toBe('1,24,567');
    expect(delDigit.value).toBe(124_567);
    expect(delDigit.caret).toBe(3); // after "1,2"

    // Deleted comma after "12" in "12,34,567" -> raw "1234,567", caret at 2.
    const delComma = formatIndianWithCaret('1234,567', 2);
    expect(delComma.formatted).toBe('12,34,567');
    expect(delComma.caret).toBe(2); // right after "12"
  });

  it('strips non-digits without jumping the caret to the end', () => {
    const res = formatIndianWithCaret('12a,345', 3);
    expect(res.formatted).toBe('12,345');
    expect(res.value).toBe(12_345);
    expect(res.caret).toBe(2);
  });

  it('parses money, integer, and decimal drafts cleanly', () => {
    expect(parseNumericDraft('12,34,567', { money: true })).toBe(1_234_567);
    expect(parseNumericDraft('', { money: true })).toBeNull();
    expect(parseNumericDraft('7.55', { allowDecimal: true })).toBe(7.55);
    expect(parseNumericDraft('.', { allowDecimal: true })).toBeNull();
    expect(parseNumericDraft('8.2.5', { allowDecimal: true })).toBe(8.25);
    expect(parseNumericDraft('20', { allowDecimal: false })).toBe(20);
    expect(parseNumericDraft('', { allowDecimal: false })).toBeNull();
  });
});

describe('deferred calculation scheduling', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ignores half-typed invalid values like ₹1 and only commits once valid and settled', () => {
    vi.useFakeTimers();
    const commit = vi.fn();
    const d = createDeferredCommit<number>(commit, 300);

    // User clears loan amount and types "1" -> "10" -> "100" -> "1,000" (all below 10,000 min).
    for (const partial of [1, 10, 100, 1000]) {
      d.schedule(partial, partial >= 10_000);
      vi.advanceTimersByTime(500);
      expect(commit).not.toHaveBeenCalled();
    }

    // Reaches valid territory while still typing fast toward 1,00,00,000.
    d.schedule(10_000, true);
    vi.advanceTimersByTime(100);
    d.schedule(100_000, true);
    vi.advanceTimersByTime(100);
    d.schedule(1_000_000, true);
    vi.advanceTimersByTime(100);
    d.schedule(10_000_000, true);
    expect(commit).not.toHaveBeenCalled();

    vi.advanceTimersByTime(300);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenCalledWith(10_000_000);
  });

  it('cancels a pending valid timer if the user backspaces into an invalid value', () => {
    vi.useFakeTimers();
    const commit = vi.fn();
    const d = createDeferredCommit<number>(commit, 300);

    d.schedule(50_000, true);
    vi.advanceTimersByTime(150);
    d.schedule(5, false);
    vi.advanceTimersByTime(400);

    expect(commit).not.toHaveBeenCalled();
    expect(d.hasPending()).toBe(false);
  });

  it('flushes immediately on blur/Enter only if valid, and supports cancel', () => {
    vi.useFakeTimers();
    const commit = vi.fn();
    const d = createDeferredCommit<number>(commit, 300);

    d.schedule(2_500_000, true);
    expect(d.flush()).toBe(true);
    expect(commit).toHaveBeenCalledWith(2_500_000);

    // Invalid fallback on blur is ignored.
    expect(d.flush({ value: 1, isValid: false })).toBe(false);
    expect(commit).toHaveBeenCalledTimes(1);

    // Preset click cancels pending typed draft.
    d.schedule(3_000_000, true);
    d.cancel();
    vi.advanceTimersByTime(400);
    expect(commit).toHaveBeenCalledTimes(1);
  });
});
