"use client";

import { motion, useReducedMotion } from "motion/react";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export function Reveal({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  return <motion.div initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : 0.25 }} >{children}</motion.div>;
}

export function Tabs({ items }: { items: { label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(0);
  const prefix = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  function navigate(event: KeyboardEvent<HTMLButtonElement>) {
    let index = active;
    if (event.key === "ArrowRight") index = (active + 1) % items.length;
    else if (event.key === "ArrowLeft") index = (active - 1 + items.length) % items.length;
    else if (event.key === "Home") index = 0;
    else if (event.key === "End") index = items.length - 1;
    else return;
    event.preventDefault();
    setActive(index);
    buttons.current[index]?.focus();
  }
  return <div><div role="tablist" aria-label="Component examples" className="ds-tabs">{items.map((item, index) => <button key={item.label} ref={(element) => { buttons.current[index] = element; }} type="button" role="tab" id={`${prefix}-tab-${index}`} aria-controls={`${prefix}-panel-${index}`} aria-selected={active === index} tabIndex={active === index ? 0 : -1} onClick={() => setActive(index)} onKeyDown={navigate} className="ds-tab">{item.label}</button>)}</div>{items.map((item, index) => <div key={item.label} role="tabpanel" id={`${prefix}-panel-${index}`} aria-labelledby={`${prefix}-tab-${index}`} hidden={active !== index} tabIndex={0} className="py-4">{item.content}</div>)}</div>;
}

export function ExampleDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const title = useId();
  return <><button ref={trigger} type="button" className="ds-button ds-button-secondary" onClick={() => ref.current?.showModal()}>Open dialog</button><dialog ref={ref} aria-labelledby={title} className="ds-dialog" onClose={() => trigger.current?.focus()} onCancel={(event) => { event.preventDefault(); ref.current?.close(); }}><h2 id={title} className="text-xl font-semibold">A considered decision</h2><p className="ds-muted mt-3">Use a short explanation before an important action.</p><div className="mt-6 flex justify-end"><button type="button" autoFocus className="ds-button ds-button-primary" onClick={() => ref.current?.close()}>Close dialog</button></div></dialog></>;
}
