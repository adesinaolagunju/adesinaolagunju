"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

/** One label, optional hint, required marker and error text. The control is linked by id and aria-describedby. */
function FieldFrame({ id, label, hint, error, required, children }: {
  id: string; label: string; hint?: string; error?: string; required?: boolean; children: ReactNode;
}) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return <div className="grid gap-1.5">
    <label htmlFor={id} className="ds-label"><span>{label}{required && <span aria-hidden="true" className="text-red-700"> *</span>}
      {required && <span className="sr-only"> (required)</span>}</span></label>
    {children}
    {hint && !error && <p id={hintId} className="ds-muted text-xs">{hint}</p>}
    {error && <p id={errorId} role="alert" className="text-sm text-red-700">{error}</p>}
  </div>;
}

function describedBy(id: string, hint?: string, error?: string) {
  if (error) return `${id}-error`;
  return hint ? `${id}-hint` : undefined;
}

type Common = { id?: string; label: string; hint?: string; error?: string; required?: boolean };

export function TextField({ label, hint, error, required, id, ...input }: Common & InputHTMLAttributes<HTMLInputElement>) {
  const generated = useId();
  const field = id ?? generated;
  return <FieldFrame id={field} label={label} hint={hint} error={error} required={required}>
    <input id={field} className="ds-input" required={required} aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(field, hint, error)} {...input} />
  </FieldFrame>;
}

export function TextArea({ label, hint, error, required, id, ...input }: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const generated = useId();
  const field = id ?? generated;
  return <FieldFrame id={field} label={label} hint={hint} error={error} required={required}>
    <textarea id={field} className="ds-input min-h-28" required={required} aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(field, hint, error)} {...input} />
  </FieldFrame>;
}

export function Select({ label, hint, error, required, id, children, ...input }: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  const generated = useId();
  const field = id ?? generated;
  return <FieldFrame id={field} label={label} hint={hint} error={error} required={required}>
    <select id={field} className="ds-input" required={required} aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(field, hint, error)} {...input}>{children}</select>
  </FieldFrame>;
}

/** An on/off switch. Labelled by its text; the switch role is announced to assistive technology. */
export function Toggle({ label, hint, checked, onChange, id }: {
  id?: string; label: string; hint?: string; checked: boolean; onChange: (value: boolean) => void;
}) {
  const generated = useId();
  const field = id ?? generated;
  return <div className="flex items-start gap-3">
    <input id={field} type="checkbox" role="switch" className="mt-1 h-5 w-9" checked={checked}
      aria-describedby={hint ? `${field}-hint` : undefined} onChange={(event) => onChange(event.target.checked)} />
    <div><label htmlFor={field} className="ds-label">{label}</label>{hint && <p id={`${field}-hint`} className="ds-muted text-xs">{hint}</p>}</div>
  </div>;
}

export type DatePrecision = "" | "year" | "month" | "day";
export type DateValue = { precision: DatePrecision; year: number | null; month: number | null; day: number | null };

/** Splits the stored partial date fields into the control's value and back. */
export function dateToText(value: DateValue): string {
  if (!value.precision || !value.year) return "";
  const year = String(value.year).padStart(4, "0");
  if (value.precision === "year") return year;
  if (!value.month) return "";
  const month = String(value.month).padStart(2, "0");
  if (value.precision === "month") return `${year}-${month}`;
  return value.day ? `${year}-${month}-${String(value.day).padStart(2, "0")}` : "";
}

/** Parses the control's text. Incomplete text keeps the chosen precision with empty parts (saved as "no date"). */
export function textToDate(precision: DatePrecision, text: string): DateValue {
  const incomplete: DateValue = { precision, year: null, month: null, day: null };
  if (!text) return incomplete;
  if (precision === "year" && /^\d{4}$/.test(text)) return { precision, year: Number(text), month: null, day: null };
  if (precision === "month" && /^\d{4}-\d{2}$/.test(text)) {
    return { precision, year: Number(text.slice(0, 4)), month: Number(text.slice(5, 7)), day: null };
  }
  if (precision === "day" && /^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return { precision, year: Number(text.slice(0, 4)), month: Number(text.slice(5, 7)), day: Number(text.slice(8, 10)) };
  }
  return incomplete;
}

/** Year, month or exact date in one compact control. The precision chooses which input is shown. */
export function DateWithPrecision({ label, value, onChange, hint, error }: {
  label: string; value: DateValue; onChange: (value: DateValue) => void; hint?: string; error?: string;
}) {
  const id = useId();
  // The typed text is kept here so a partial entry (for example "20") does not reset the control.
  const [text, setText] = useState(() => dateToText(value));
  const type = value.precision === "month" ? "month" : value.precision === "day" ? "date" : "number";
  function setPrecision(precision: DatePrecision) {
    setText("");
    onChange(textToDate(precision, ""));
  }
  function setInput(next: string) {
    setText(next);
    onChange(textToDate(value.precision, next));
  }
  return <FieldFrame id={`${id}-input`} label={label} hint={hint} error={error}>
    <div className="flex flex-wrap gap-2">
      <select aria-label={`${label} precision`} className="ds-input w-auto" value={value.precision}
        onChange={(event) => setPrecision(event.target.value as DatePrecision)}>
        <option value="">No date</option><option value="year">Year</option><option value="month">Month</option><option value="day">Exact date</option>
      </select>
      {value.precision && <input id={`${id}-input`} className="ds-input w-auto" type={type} min={type === "number" ? 1000 : undefined}
        max={type === "number" ? 9999 : undefined} value={text} aria-invalid={error ? true : undefined}
        onChange={(event) => setInput(event.target.value)} />}
    </div>
  </FieldFrame>;
}
