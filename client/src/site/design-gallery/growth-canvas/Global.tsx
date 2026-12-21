import { useState } from 'react';
import { ArrowRight, Braces, Check, GitBranch, Globe2, Network, Radio } from 'lucide-react';
import { SectionLink } from './controls';
import type { GrowthCopy } from './copy';
import type { RefinementCopy } from './refinementCopy';
import globe from './assets/network.webp';
import './global.css';

const infrastructure = [Globe2, Radio, Network];
const routeIcons = [Braces, GitBranch, Check];

export function Global({ copy, labels }: { copy: GrowthCopy; labels: RefinementCopy['global'] }) {
  const [path, setPath] = useState(0);
  const t = copy.global;
  const names = [labels.submit, labels.route, labels.report];
  const hints = [labels.interface, labels.policies, labels.lifecycle];

  return <section id="messaging" className="gc-global gc-section" data-block="messaging" aria-labelledby="gc-global-title">
    <div className="gc-container gc-global-layout">
      <div className="gc-global-copy">
        <p className="gc-kicker"><span className="gc-tick" />{t.label}</p>
        <h2 id="gc-global-title">{t.title.replace('. ', '.|').split('|').map((line) => <span key={line}>{line}{' '}</span>)}</h2>
        <p>{t.description}</p>
        <ul>{t.capabilities.map((name, i) => {
          const Icon = infrastructure[i]!;
          return <li key={name}><Icon size={15} aria-hidden />{name}</li>;
        })}</ul>
        <div className="gc-global-links"><SectionLink route="messaging">{t.link}</SectionLink><SectionLink route="messagingDevelopers">{t.dev}</SectionLink></div>
      </div>
      <div className="gc-network-display">
        <img className="gc-network-globe" src={globe} alt="" width="1120" height="747" loading="lazy" decoding="async" />
        <div className="gc-network-path">
          <p>{labels.topology}</p>
          <div className="gc-network-stages" role="group" aria-label={labels.topology}>
            {names.map((name, i) => { const Icon = routeIcons[i]!; return <button type="button" key={name} aria-pressed={path === i} data-passed={i < path} onClick={() => setPath(i)}>
              <Icon size={20} aria-hidden /><strong>{name}</strong><small>{hints[i]}</small>{i < 2 && <ArrowRight className="gc-network-arrow" size={15} aria-hidden />}
            </button>; })}
          </div>
          <div role="status"><span key={path}>{labels.states[path]}</span></div>
        </div>
      </div>
    </div>
  </section>;
}
