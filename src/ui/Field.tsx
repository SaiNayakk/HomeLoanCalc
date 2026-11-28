import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import {
  createDeferredCommit,
  formatIndianDigits,
  formatIndianWithCaret,
  parseNumericDraft,
  type DeferredCommit,
} from '../lib/inputs';

interface DeferredTextOpts {
  displayValue: string;
  money?: boolean;
  allowDecimal?: boolean;
  allowNegative?: boolean;
  minValid?: number;
  allowEmptyZero?: boolean;
  onCommit: (n: number) => void;
}

function cleanNonMoney(raw: string, allowDecimal: boolean, allowNegative: boolean): string {
  const neg = allowNegative && raw.startsWith('-') ? '-' : '';
  const body = allowNegative && neg ? raw.slice(1) : raw;
  if (allowDecimal) {
    return neg + body.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');
  }
  return neg + body.replace(/\D/g, '');
}

function parseValue(raw: string, money: boolean, allowDecimal: boolean, allowNegative: boolean): number | null {
  if (money) return parseNumericDraft(raw, { money: true });
  if (allowNegative && raw.startsWith('-')) {
    const rest = parseNumericDraft(raw.slice(1), { allowDecimal });
    return rest === null ? null : -rest;
  }
  return parseNumericDraft(raw, { allowDecimal });
}

function useDeferredNumericInput(
  inputRef: RefObject<HTMLInputElement | null>,
  {
    displayValue,
    money = false,
    allowDecimal = false,
    allowNegative = false,
    minValid = 0,
    allowEmptyZero = false,
    onCommit,
  }: DeferredTextOpts,
) {
  const pendingCaretRef = useRef<number | null>(null);
  const commitRef = useRef(onCommit);
  const schedulerRef = useRef<DeferredCommit<number> | null>(null);

  useEffect(() => {
    commitRef.current = onCommit;
  }, [onCommit]);

  useEffect(() => {
    const s = createDeferredCommit<number>((v) => commitRef.current(v), 300);
    schedulerRef.current = s;
    return () => {
      s.cancel();
      schedulerRef.current = null;
    };
  }, []);

  const [draft, setDraft] = useState<{ text: string; seq: number } | null>(null);
  const text = draft?.text ?? displayValue;

  useLayoutEffect(() => {
    const pos = pendingCaretRef.current;
    if (pos === null) return;
    pendingCaretRef.current = null;
    const el = inputRef.current;
    if (el && document.activeElement === el) {
      const clamped = Math.min(pos, el.value.length);
      el.setSelectionRange(clamped, clamped);
    }
  });

  function isValidCandidate(n: number | null): n is number {
    return n !== null && Number.isFinite(n) && n >= minValid;
  }

  function handleFocus() {
    setDraft((prev) => ({ text: displayValue, seq: (prev?.seq ?? 0) + 1 }));
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value;
    if (money) {
      const sel = e.target.selectionStart ?? raw.length;
      const res = formatIndianWithCaret(raw, sel);
      pendingCaretRef.current = res.caret;
      setDraft((prev) => ({ text: res.formatted, seq: (prev?.seq ?? 0) + 1 }));
      const candidate = res.digits === '' ? (allowEmptyZero ? 0 : null) : res.value;
      schedulerRef.current?.schedule(candidate ?? 0, isValidCandidate(candidate));
      return;
    }

    const clean = cleanNonMoney(raw, allowDecimal, allowNegative);
    setDraft((prev) => ({ text: clean, seq: (prev?.seq ?? 0) + 1 }));
    const parsed = parseValue(clean, false, allowDecimal, allowNegative);
    const candidate = clean === '' ? (allowEmptyZero ? 0 : null) : parsed;
    schedulerRef.current?.schedule(candidate ?? 0, isValidCandidate(candidate));
  }

  function flushCurrent() {
    if (draft === null) return;
    const parsed = parseValue(draft.text, money, allowDecimal, allowNegative);
    const candidate = draft.text === '' ? (allowEmptyZero ? 0 : null) : parsed;
    schedulerRef.current?.flush(
      isValidCandidate(candidate)
        ? { value: candidate, isValid: true }
        : { value: 0, isValid: false },
    );
  }

  function handleBlur() {
    flushCurrent();
    setDraft(null);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      flushCurrent();
    }
  }

  function clearImmediate(value: number) {
    schedulerRef.current?.cancel();
    setDraft(null);
    commitRef.current(value);
  }

  return {
    text,
    handleFocus,
    handleChange,
    handleBlur,
    handleKeyDown,
    clearImmediate,
  };
}

interface FieldProps {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
  /** Money fields are grouped the Indian way (50,00,000) and show a ₹ prefix. */
  money?: boolean;
  suffix?: string;
  decimals?: number;
  minValid?: number;
  hint?: string;
  ticks?: [string, string];
  presets?: { label: string; value: number }[];
}

/** A big editable figure with a slider under it. Typing can go past the slider's range. */
export function Field({ label, value, onChange, min, max, step, money, suffix, decimals = 0, minValid, hint, ticks, presets }: FieldProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const displayValue = money
    ? formatIndianDigits(String(Math.round(value)))
    : decimals
      ? String(Number(value.toFixed(decimals)))
      : String(value);

  const effectiveMinValid = minValid ?? (decimals > 0 ? 0 : 1);
  const input = useDeferredNumericInput(inputRef, {
    displayValue,
    money,
    allowDecimal: decimals > 0,
    minValid: effectiveMinValid,
    onCommit: onChange,
  });

  const fill = `${Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100))}%`;

  return (
    <div className="field">
      <div className="field-head">
        <label htmlFor={id}>{label}</label>
        {hint && <span className="field-words">{hint}</span>}
      </div>
      <div className="field-box">
        {money && <span className="field-affix">₹</span>}
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode={decimals ? 'decimal' : 'numeric'}
          value={input.text}
          onFocus={input.handleFocus}
          onBlur={input.handleBlur}
          onKeyDown={input.handleKeyDown}
          onChange={input.handleChange}
        />
        {suffix && <span className="field-affix">{suffix}</span>}
      </div>
      <input
        type="range"
        aria-label={`${label} slider`}
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        style={{ ['--fill' as string]: fill }}
        onChange={(e) => input.clearImmediate(Number(e.target.value))}
      />
      {ticks && <div className="ticks"><span>{ticks[0]}</span><span>{ticks[1]}</span></div>}
      {presets && (
        <div className="chips">
          {presets.map((p) => (
            <button key={p.label} type="button" className="chip" aria-pressed={value === p.value} onClick={() => input.clearImmediate(p.value)}>{p.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Standalone Indian-grouped money input with caret preservation and deferred commit. */
export function MoneyInput({
  id,
  value,
  onCommit,
  minValid = 0,
  placeholder = '0',
}: {
  id: string;
  value: number;
  onCommit: (v: number) => void;
  minValid?: number;
  placeholder?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const displayValue = value > 0 ? formatIndianDigits(String(Math.round(value))) : '';
  const input = useDeferredNumericInput(inputRef, {
    displayValue,
    money: true,
    minValid,
    allowEmptyZero: minValid === 0,
    onCommit,
  });

  return (
    <input
      ref={inputRef}
      id={id}
      type="text"
      inputMode="numeric"
      placeholder={placeholder}
      value={input.text}
      onFocus={input.handleFocus}
      onBlur={input.handleBlur}
      onKeyDown={input.handleKeyDown}
      onChange={input.handleChange}
    />
  );
}

/** Small labelled input for secondary settings. */
export function Mini({
  label,
  value,
  onChange,
  money,
  suffix,
  type = 'number',
  min,
  max,
  step,
  minValid,
}: {
  label: string;
  value: number | string;
  onChange: (v: string) => void;
  money?: boolean;
  suffix?: string;
  type?: 'number' | 'month';
  min?: number;
  max?: number;
  step?: number;
  minValid?: number;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const isMonth = type === 'month';
  const allowNegative = min !== undefined && min < 0;
  const allowDecimal = !money && (step === undefined || step < 1 || !Number.isInteger(step));
  const numVal = value === '' ? 0 : Number(value);
  const displayValue = money
    ? (value === '' || !Number.isFinite(numVal) || numVal <= 0 ? '' : formatIndianDigits(String(Math.round(numVal))))
    : String(value);

  const effectiveMinValid = minValid ?? (min !== undefined ? min : 0);
  const allowEmptyZero = money ? effectiveMinValid === 0 : value === '';

  const input = useDeferredNumericInput(inputRef, {
    displayValue,
    money,
    allowDecimal,
    allowNegative,
    minValid: effectiveMinValid,
    allowEmptyZero,
    onCommit: (n) => onChange(String(n)),
  });

  if (isMonth) {
    return (
      <div className="mini">
        <label htmlFor={id}>{label}{suffix ? ` (${suffix})` : ''}</label>
        <input id={id} type="month" value={value} min={min} max={max} step={step} onChange={(e) => onChange(e.target.value)} />
      </div>
    );
  }

  return (
    <div className="mini">
      <label htmlFor={id}>{label}{suffix ? ` (${suffix})` : ''}{money ? ' (₹)' : ''}</label>
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode={money || !allowDecimal ? 'numeric' : 'decimal'}
        placeholder={money ? '0' : undefined}
        value={input.text}
        onFocus={input.handleFocus}
        onBlur={input.handleBlur}
        onKeyDown={input.handleKeyDown}
        onChange={input.handleChange}
      />
    </div>
  );
}

export function Toggle({ on, onChange, title, sub }: { on: boolean; onChange: (v: boolean) => void; title: string; sub?: string }) {
  return (
    <div className="switch-row">
      <p>{title}{sub && <small>{sub}</small>}</p>
      <button type="button" role="switch" aria-checked={on} aria-label={title} className="switch" onClick={() => onChange(!on)} />
    </div>
  );
}
