import { describe, expect, it } from 'vitest';
import { duration, grouped, inr, monthDate, monthYear, pct, short, words, ymOf } from './format';

describe('format helpers', () => {
  it('formats INR with Indian grouping, zero, negatives, and rounding', () => {
    expect(inr(0)).toBe('₹0');
    expect(inr(-0)).toBe('₹0');
    expect(inr(-0.4)).toBe('₹0');
    expect(inr(500)).toBe('₹500');
    expect(inr(40_280)).toBe('₹40,280');
    expect(inr(40_280.49)).toBe('₹40,280');
    expect(inr(40_280.5)).toBe('₹40,281');
    expect(inr(100_000)).toBe('₹1,00,000');
    expect(inr(5_000_000)).toBe('₹50,00,000');
    expect(inr(12_500_000)).toBe('₹1,25,00,000');
    expect(inr(-500)).toBe('−₹500');
    expect(inr(-125_000)).toBe('−₹1,25,000');
  });

  it('formats grouped digits without currency symbol', () => {
    expect(grouped(0)).toBe('0');
    expect(grouped(-0.4)).toBe('0');
    expect(grouped(999)).toBe('999');
    expect(grouped(1_234)).toBe('1,234');
    expect(grouped(5_000_000)).toBe('50,00,000');
    expect(grouped(10_000_000)).toBe('1,00,00,000');
    expect(grouped(-123_456)).toBe('-1,23,456');
  });

  it('formats short Indian money (L / Cr / full INR) with negatives and rounding', () => {
    expect(short(0)).toBe('₹0');
    expect(short(-0.4)).toBe('₹0');
    expect(short(999)).toBe('₹999');
    expect(short(40_280)).toBe('₹40,280');
    expect(short(-40_280)).toBe('−₹40,280');
    expect(short(100_000)).toBe('₹1 L');
    expect(short(150_000)).toBe('₹1.5 L');
    expect(short(4_667_000)).toBe('₹46.67 L');
    expect(short(-250_000)).toBe('−₹2.5 L');
    expect(short(10_000_000)).toBe('₹1 Cr');
    expect(short(12_500_000)).toBe('₹1.25 Cr');
    expect(short(1_000_000_000)).toBe('₹100 Cr');
    expect(short(-12_500_000)).toBe('−₹1.25 Cr');
    expect(short(1_234_567)).toBe('₹12.35 L');
  });

  it('formats Indian money in words', () => {
    expect(words(0)).toBe('0');
    expect(words(-0.4)).toBe('0');
    expect(words(500)).toBe('500');
    expect(words(75_000)).toBe('75 thousand');
    expect(words(1_500)).toBe('1.5 thousand');
    expect(words(5_000_000)).toBe('50 lakh');
    expect(words(12_000_000)).toBe('1.2 crore');
    expect(words(1_500_000_000)).toBe('150 crore');
    expect(words(-500_000)).toBe('−5 lakh');
  });

  it('formats durations across zero, single, plural, mixed, negative, and fractional months', () => {
    expect(duration(0)).toBe('0 months');
    expect(duration(-5)).toBe('0 months');
    expect(duration(1)).toBe('1 month');
    expect(duration(5)).toBe('5 months');
    expect(duration(12)).toBe('1 year');
    expect(duration(13)).toBe('1 year 1 month');
    expect(duration(24)).toBe('2 years');
    expect(duration(207)).toBe('17 years 3 months');
    expect(duration(240)).toBe('20 years');
    expect(duration(11.6)).toBe('1 year');
  });

  it('formats dates and percentages', () => {
    const oct = monthDate('2026-10');
    expect(monthYear(oct)).toBe('Oct 2026');
    expect(ymOf(oct)).toBe('2026-10');
    expect(monthYear(monthDate('2026-10', 5))).toBe('Mar 2027');
    expect(pct(7.55, 2)).toBe('7.55%');
    expect(pct(8, 0)).toBe('8%');
  });
});
