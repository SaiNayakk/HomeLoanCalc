/**
 * Helpers for Indian money input formatting (with caret preservation),
 * numeric draft parsing, and debounced/validated commit scheduling.
 */

export interface FormattedInput {
  formatted: string;
  digits: string;
  value: number;
  caret: number;
}

/** Format a digit-only non-negative integer string using Indian grouping (12,34,567). */
export function formatIndianDigits(rawDigits: string): string {
  if (!rawDigits) return '';
  const digits = rawDigits.replace(/^0+(?=\d)/, '') || '0';
  if (digits.length <= 3) return digits;
  const head = digits.slice(0, -3);
  const tail = digits.slice(-3);
  return `${head.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${tail}`;
}

/**
 * Format raw input text into Indian-grouped digits while mapping the caret
 * position by digit count before the cursor so mid-string edits stay put.
 */
export function formatIndianWithCaret(raw: string, selectionStart: number): FormattedInput {
  const clampedSel = Math.max(0, Math.min(selectionStart, raw.length));
  const rawDigits = raw.replace(/\D/g, '');
  if (!rawDigits) {
    return { formatted: '', digits: '', value: 0, caret: 0 };
  }

  const digits = rawDigits.replace(/^0+(?=\d)/, '') || '0';
  const strippedLeading = rawDigits.length - digits.length;

  let digitsBefore = 0;
  for (let i = 0; i < clampedSel; i++) {
    if (/\d/.test(raw[i])) digitsBefore++;
  }
  const targetDigits = Math.max(0, digitsBefore - strippedLeading);
  const formatted = formatIndianDigits(digits);

  let caret = 0;
  if (targetDigits > 0) {
    let seen = 0;
    for (let i = 0; i < formatted.length; i++) {
      if (/\d/.test(formatted[i])) {
        seen++;
        if (seen === targetDigits) {
          caret = i + 1;
          break;
        }
      }
    }
    if (seen < targetDigits) caret = formatted.length;
  }

  return { formatted, digits, value: Number(digits), caret };
}

/** Parse a typed draft into a finite number, or null when empty / incomplete. */
export function parseNumericDraft(
  raw: string,
  opts: { money?: boolean; allowDecimal?: boolean } = {},
): number | null {
  if (opts.money) {
    const digits = raw.replace(/\D/g, '');
    return digits === '' ? null : Number(digits);
  }
  if (opts.allowDecimal) {
    const clean = raw.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');
    if (clean === '' || clean === '.') return null;
    const n = Number(clean);
    return Number.isFinite(n) ? n : null;
  }
  const digits = raw.replace(/\D/g, '');
  return digits === '' ? null : Number(digits);
}

export interface DeferredCommit<T> {
  schedule: (value: T, isValid: boolean) => void;
  flush: (fallback?: { value: T; isValid: boolean }) => boolean;
  cancel: () => void;
  hasPending: () => boolean;
}

/**
 * Defer committing typed values until they both pass validation and settle
 * for `delayMs`, preventing intermediate absurd recalculations mid-typing.
 */
export function createDeferredCommit<T>(
  onCommit: (value: T) => void,
  delayMs = 300,
): DeferredCommit<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: { value: T } | null = null;

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return {
    schedule(value: T, isValid: boolean) {
      clearTimer();
      if (!isValid) {
        pending = null;
        return;
      }
      pending = { value };
      timer = setTimeout(() => {
        timer = null;
        const next = pending;
        pending = null;
        if (next) onCommit(next.value);
      }, delayMs);
    },

    flush(fallback?: { value: T; isValid: boolean }): boolean {
      clearTimer();
      if (pending) {
        const next = pending;
        pending = null;
        onCommit(next.value);
        return true;
      }
      if (fallback && fallback.isValid) {
        onCommit(fallback.value);
        return true;
      }
      return false;
    },

    cancel() {
      clearTimer();
      pending = null;
    },

    hasPending() {
      return pending !== null;
    },
  };
}
