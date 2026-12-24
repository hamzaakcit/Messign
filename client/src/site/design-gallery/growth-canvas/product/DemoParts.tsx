import { Fragment, type ReactNode } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { useLocale } from '../../../i18n/LocaleContext';
import { Tabs } from '../controls';
import './demo.css';

/** Whose work a step shows. `example` marks a step that no Messign product does: it only illustrates. */
export type DemoOwner = 'lucy' | 'engage' | 'example';

/**
 * The frame of a product page's example: numbered step tabs, the open step with who does it, and a button to the next
 * one. All state belongs to the page's demo.
 */
export function DemoFrame<T extends string>({ prefix, steps, step, onStep, label, names, owner, ownerText, next, children }: {
  /** Names the tab and panel ids. */
  prefix: string;
  steps: readonly T[]; step: T; onStep: (step: T) => void;
  label: string; names: Record<T, string>;
  owner: DemoOwner; ownerText: string; next: string;
  children: ReactNode;
}) {
  const following = steps[(steps.indexOf(step) + 1) % steps.length]!;
  const advance = () => {
    onStep(following);
    // The new step's tab takes focus, which also brings the top of the step into view and names it to a screen reader.
    document.getElementById(`${prefix}-${following}`)?.focus();
  };

  return <div className="gc-demo" data-count={steps.length}>
    <Tabs items={steps} selected={step} onSelect={onStep} label={label} prefix={prefix}>
      {(id) => <><span aria-hidden="true">{steps.indexOf(id) + 1}</span>{names[id]}</>}
    </Tabs>
    <div className="gc-demo-stage" role="tabpanel" id={`${prefix}-panel`} aria-labelledby={`${prefix}-${step}`} data-step={step}>
      <p className="gc-demo-owner" data-owner={owner}>{ownerText}</p>
      {children}
    </div>
    <div className="gc-demo-next">
      <button type="button" className="gc-primary" onClick={advance}>{next}<ArrowRight size={18} aria-hidden /></button>
    </div>
  </div>;
}

/** The hero picture: a few stops joined top to bottom. It is one image to a screen reader, described by its label. */
export function HeroPath({ label, stops }: { label: string; stops: readonly ReactNode[] }) {
  return <div className="gc-demo-path" role="img" aria-label={label}>
    {stops.map((stop, index) => <Fragment key={index}>{index > 0 && <i />}{stop}</Fragment>)}
  </div>;
}

export function HeroStop({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return <p className="gc-demo-stop">{icon}<small>{label}</small><span>{children}</span></p>;
}

export function Gates({ items }: { items: readonly string[] }) {
  return <ul className="gc-demo-gates">{items.map((item) => <li key={item}><Check size={14} aria-hidden />{item}</li>)}</ul>;
}

export type ResultRow = { id: string; label: string; value: number; detail?: string[] };

/** Sample outcomes of one send, each as a count and a bar against everyone it started from. */
export function Results({ title, sample, total, max, rows, footnote }: {
  title: string; sample: string; total: string; max: number; rows: readonly ResultRow[]; footnote?: string | false;
}) {
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale.tag);
  return <div className="gc-demo-results">
    <h3>{title}</h3>
    <p className="gc-demo-hint">{sample}</p>
    <p className="gc-demo-total">{total}</p>
    <dl>{rows.map((row) => <div key={row.id} data-row={row.id}>
      <dt>{row.label}</dt>
      <dd>
        <b>{number.format(row.value)}</b>
        <i aria-hidden="true"><i style={{ inlineSize: `${(row.value / max) * 100}%` }} /></i>
        {row.detail?.map((line) => <span key={line}>{line}</span>)}
      </dd>
    </div>)}</dl>
    {footnote && <p className="gc-demo-hint">{footnote}</p>}
  </div>;
}
