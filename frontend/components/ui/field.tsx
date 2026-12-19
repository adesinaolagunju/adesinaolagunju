"use client";

import { AlertCircle, ChevronDown } from "lucide-react";
import { Switch as SwitchPrimitive } from "radix-ui";
import {
  createContext, useContext, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes,
} from "react";
import { cn } from "./cn";

type FieldContext = { id: string; describedBy?: string; invalid: boolean; required: boolean };
const Context = createContext<FieldContext | null>(null);

/** Props the control inside a Field receives: its id, aria-describedby (hint, error, counter) and aria-invalid. */
function useControlProps(id?: string, describedBy?: string) {
  const field = useContext(Context);
  return {
    id: id ?? field?.id,
    "aria-describedby": [field?.describedBy, describedBy].filter(Boolean).join(" ") || undefined,
    "aria-invalid": field?.invalid ? true : undefined,
    required: field?.required || undefined,
  };
}

/**
 * A labelled form control with an optional hint, error and character counter, all linked to the control with
 * aria-describedby. Required fields say "(required)" in text, not only in colour. The error is announced (role=alert).
 *
 * `<Field label="Email" hint="I reply within two days." error={errors.email} required><Input type="email" /></Field>`
 */
export function Field({ label, hint, error, required = false, count, max, id, className, children }: {
  label: ReactNode; hint?: ReactNode; error?: ReactNode; required?: boolean;
  /** Current length and limit for a counter under the control. */
  count?: number; max?: number; id?: string; className?: string; children: ReactNode;
}) {
  const generated = useId();
  const controlId = id ?? `field-${generated}`;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const counterId = max !== undefined ? `${controlId}-count` : undefined;
  const describedBy = [hintId, errorId, counterId].filter(Boolean).join(" ") || undefined;
  return <div className={cn("ui-field", className)}>
    <label className="ui-label" htmlFor={controlId}>{label}{required && <span className="ui-field-required">(required)</span>}</label>
    {hint && <p id={hintId} className="ui-hint">{hint}</p>}
    <Context.Provider value={{ id: controlId, describedBy, invalid: Boolean(error), required }}>{children}</Context.Provider>
    {max !== undefined && <p id={counterId} className="ui-counter" data-over={(count ?? 0) > max ? "" : undefined}>
      {count ?? 0} / {max}<span className="sr-only"> characters</span></p>}
    {error && <p id={errorId} className="ui-error" role="alert"><AlertCircle aria-hidden="true" size={16} />{error}</p>}
  </div>;
}

export function Input({ className, id, "aria-describedby": describedBy, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("ui-input", className)} {...useControlProps(id, describedBy)} {...props} />;
}

/** Grows with its content (CSS field-sizing) up to a limit, then scrolls. */
export function TextArea({ className, id, "aria-describedby": describedBy, rows = 4, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn("ui-input", className)} rows={rows} {...useControlProps(id, describedBy)} {...props} />;
}

/** A native select (best on phones and with screen readers) styled like the other fields. */
export function Select({ className, id, "aria-describedby": describedBy, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <span className={cn("ui-select", className)}>
    <select className="ui-input" {...useControlProps(id, describedBy)} {...props}>{children}</select>
    <ChevronDown aria-hidden="true" size={18} />
  </span>;
}

/** A checkbox with its label; the whole row is the click target. */
export function Checkbox({ label, className, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: ReactNode }) {
  return <label className={cn("ui-check", className)}><input type="checkbox" {...props} />{label}</label>;
}

/** An on/off switch (Radix Switch: role="switch", Space toggles). */
export function Switch({ label, checked, onCheckedChange, disabled, id, className }: {
  label: ReactNode; checked: boolean; onCheckedChange: (checked: boolean) => void; disabled?: boolean; id?: string; className?: string;
}) {
  const generated = useId();
  const switchId = id ?? `switch-${generated}`;
  return <span className={cn("ui-switch-row", className)}>
    <SwitchPrimitive.Root id={switchId} className="ui-switch" checked={checked} onCheckedChange={onCheckedChange} disabled={disabled}>
      <SwitchPrimitive.Thumb className="ui-switch-thumb" />
    </SwitchPrimitive.Root>
    <label htmlFor={switchId}>{label}</label>
  </span>;
}
