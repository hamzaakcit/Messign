import { ArrowRight, Check, FileSpreadsheet, GitBranch, Image, Mail, MessageCircle, Network, RadioTower, Send, ShoppingBag, UserRound } from 'lucide-react';
import { OPERATIONS } from '../developers/examples';
import { useLocale } from '../i18n/LocaleContext';
import { navigationCopy } from './messages';
import type { ItemId, MenuId } from './registry';

const ENGAGE_STEPS = {
  profiles: 0, segmentation: 1, journeys: 1, email: 2,
} as const satisfies Partial<Record<ItemId, number>>;

const outcomeKey = (selected: ItemId | null) =>
  selected === 'automationGoal' ? 'automation' : selected === 'enterprise' || selected === 'retention' ? selected : 'engagement';

export function MenuPreview({ menu, selected, campaignImage = '/nav-campaign.webp' }: {
  menu: Exclude<MenuId, 'company'>;
  selected: ItemId | null;
  campaignImage?: string;
}) {
  const { menus, examples } = navigationCopy(useLocale().id);
  const copy = menus[menu];

  switch (menu) {
    case 'products': {
      const active = ENGAGE_STEPS[selected as keyof typeof ENGAGE_STEPS] ?? 0;
      return (
        <figure className="mn-preview" data-theme={menu}>
          <figcaption>{copy.preview}</figcaption>
          <ol className="mn-journey">
            <li data-active={active === 0}><UserRound aria-hidden size={18} /><strong>{copy.states[0]}</strong><span>Alex</span></li>
            <li data-active={active === 1}><GitBranch aria-hidden size={18} /><strong>{copy.states[1]}</strong><span>{examples.cart}</span></li>
            <li data-active={active === 2}><span className="mn-journey__channels"><Mail aria-hidden size={16} /><MessageCircle aria-hidden size={16} /></span>
              <strong>{copy.states[2]}</strong><span>{examples.emailWhatsApp}</span></li>
          </ol>
        </figure>
      );
    }
    case 'lucy':
      return (
        <figure className="mn-preview" data-theme={menu}>
          <figcaption>{copy.preview}</figcaption>
          <div className="mn-creative">
            <div className="mn-creative__prompt"><strong>{examples.prompt}</strong><ArrowRight size={13} aria-hidden /></div>
            <div className="mn-creative__outputs" data-review={selected === 'reviewCreative'}>
              <div><span><Mail size={12} aria-hidden />{copy.states[0]}</span><b>Safari Runner</b></div>
              <div><span><Image size={12} aria-hidden />{copy.states[1]}</span><img src={campaignImage} width={320} height={140} alt="" /></div>
              <div><span><MessageCircle size={12} aria-hidden />{copy.states[2]}</span><b>{examples.socialLine}</b></div>
            </div>
          </div>
        </figure>
      );
    case 'messaging':
      return (
        <figure className="mn-preview" data-theme={menu}>
          <figcaption>{copy.preview}</figcaption>
          <ol className="mn-delivery" data-receipt={selected === 'wholesale'}>
            <li><span><Send size={18} aria-hidden /></span><strong>{copy.states[0]}</strong></li>
            <li><span><RadioTower size={21} aria-hidden /></span><strong>{copy.states[1]}</strong></li>
            <li><span><Check size={21} aria-hidden /></span><strong>{copy.states[2]}</strong></li>
          </ol>
        </figure>
      );
    case 'solutions': {
      const example = examples.outcomes[outcomeKey(selected)];
      const Icon = selected === 'enterprise' ? Check : selected === 'automationGoal' ? GitBranch : ShoppingBag;
      return (
        <figure className="mn-preview" data-theme={menu}>
          <figcaption>{copy.preview}</figcaption>
          <div className="mn-outcome">
            <span className="mn-outcome__icon"><Icon size={22} aria-hidden /></span>
            <div><strong>{example.title}</strong><p>{example.signal}<ArrowRight size={14} aria-hidden /><span>{example.result}</span></p></div>
          </div>
        </figure>
      );
    }
    case 'resources': {
      const integration = selected === 'integrations';
      const profile = OPERATIONS.find(({ id }) => id === 'profile')!;
      const Icon = integration ? FileSpreadsheet : Network;
      return (
        <figure className="mn-preview" data-theme={menu}>
          <figcaption>{copy.preview}</figcaption>
          <div className="mn-code">
            <span><Icon size={15} aria-hidden />{copy.states[integration ? 1 : 0]}</span>
            {integration
              ? <code><b>CSV</b> → {examples.importLabel}</code>
              : <code><b>{profile.method}</b><wbr /> {profile.path}</code>}
          </div>
        </figure>
      );
    }
  }
}
