import { ExternalLink } from 'lucide-react';
import { EmailCard } from '../product/EmailDemo';
import { PopupWindow } from '../product/OnSiteDemo';
import { onSiteCopy } from '../product/onSiteCopy';
import { Notification } from '../product/PushDemo';
import '../product/whatsappDemo.css';
import { experienceCopy } from '../experience/experienceCopy';
import { sectorArt, sectorIdea, type Sector } from './sectors';
import type { Message, SolutionCopy } from './solutionTypes';

export type Lang = 'en' | 'tr';

/** A picture's description, in the page's language. */
export const pictureAlt = (t: SolutionCopy, lang: Lang, id: ReturnType<typeof sectorArt>['tallAlt']) =>
  id === 'window' ? t.windowAlt : experienceCopy[lang].art[id];

/** One message from a sector's brand, drawn as its channel would show it. A drawing: nothing in it can be pressed. */
export function MessageView({ t, lang, sector, message }: { t: SolutionCopy; lang: Lang; sector: Sector; message: Message }) {
  const art = sectorArt(sector);
  const drawing = () => {
    switch (message.channel) {
      case 'email':
        return <>
          <div className="gc-mail-inbox"><b lang="en">{art.brand}</b><small>{t.inbox}</small><strong>{message.subject}</strong></div>
          <EmailCard brand={art.brand} image={art.wide} alt={pictureAlt(t, lang, art.wideAlt)} headline={message.headline} body={message.body}
            button={message.button} footer={experienceCopy[lang].work.unsubscribe} />
        </>;
      case 'whatsapp':
        return <div className="gc-sl-chat">
          <p className="gc-wa-bar"><span className="gc-wa-avatar" aria-hidden="true">{art.initial}</span><b lang="en">{art.brand}</b></p>
          <div className="gc-wa-wall"><div className="gc-wa-bubble">
            <p>{message.body}</p>
            <p className="gc-wa-action"><ExternalLink size={15} aria-hidden />{message.button}</p>
          </div></div>
        </div>;
      case 'push':
        return <Notification t={{ site: art.site }} title={message.title} body={message.body} image={art.wide} initial={art.initial}
          action={<span className="gc-push-action">{message.button}</span>} />;
      case 'popup':
        return <PopupWindow t={onSiteCopy[lang].demo} draft={{ format: message.format, parts: message.coupon ? ['image', 'coupon'] : ['image'], headline: message.headline }}
          image={art.square} site={art.site} body={message.body} button={message.button} code={art.code} />;
    }
  };
  return <div className="gc-demo-screen gc-sl-message" data-idea={sectorIdea[sector]} data-channel={message.channel}>
    <p className="gc-demo-label">{t.messageLabel[message.channel]}</p>
    {drawing()}
  </div>;
}
