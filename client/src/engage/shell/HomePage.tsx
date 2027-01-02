import { useNavigate } from 'react-router-dom';
import { Bell, Clock, FileText, Mail, MousePointerClick, PenLine, type LucideIcon } from 'lucide-react';
import { ROUTES } from '@/lib/routes';
import { useAuthStore } from '@/stores/authStore';
import type { Panel, Tab } from '../engageWorkspace';
import { HoldNotice } from './HoldNotice';
import type { SiteStart } from '../WebsiteView';
import { LwButton, Notice, PageHead } from './parts';

/**
 * The first page of the new look: what a person can make today, each leading to the screen that exists for it. What waits,
 * what runs and what Lucy suggests come here once Campaigns, Results and Settings can answer those questions (LW-19).
 */

function greeting(hour: number): string {
  return hour < 5 ? 'Good evening' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

export function HomePage({ isAdmin, held, attention, go, show, openSite }: {
  isAdmin: boolean; held: boolean; attention: number; go: (tab: Tab) => void; show: (tab: Tab, panel: Panel) => void; openSite: (start: SiteStart) => void;
}): JSX.Element {
  const navigate = useNavigate();
  const name = useAuthStore((s) => s.user?.name)?.trim().split(/\s+/)[0];
  const title = `${greeting(new Date().getHours())}${name ? `, ${name}` : ''}`;

  if (!isAdmin) {
    return (
      <>
        <PageHead title={title} text="You can look at everything your shop makes." />
        <HoldNotice isAdmin={false} go={go} />
        <Notice action={<div className="lw-row"><LwButton onClick={() => go('campaigns')}>Open Campaigns</LwButton><LwButton onClick={() => go('customers')}>Open Customers</LwButton></div>}>
          Only an admin of your shop can make, change and send things.
        </Notice>
      </>
    );
  }

  const make: Array<{ id: string; icon: LucideIcon; title: string; text: string; onClick: () => void }> = [
    { id: 'design', icon: PenLine, title: 'Design an email with Lucy', text: 'Describe it. Lucy writes and designs it, you change what you like.', onClick: () => void navigate(ROUTES.MARKETING_EMAIL_STUDIO) },
    { id: 'send', icon: Mail, title: 'Send an email', text: 'Choose a design and a group. You see who gets it before it goes out.', onClick: () => show('campaigns', { kind: 'campaign-new' }) },
    { id: 'automatic', icon: Clock, title: 'Set up an automatic message', text: 'It goes out by itself, for example when somebody leaves a cart.', onClick: () => show('journeys', { kind: 'journey-new' }) },
    { id: 'popup', icon: MousePointerClick, title: 'Make a pop-up', text: 'For your website: collect sign-ups or announce something.', onClick: () => go('site-popups') },
    { id: 'notification', icon: Bell, title: 'Send a notification', text: 'A short message on the screen of everybody who allowed it on your website.', onClick: () => openSite({ area: 'push' }) },
    { id: 'text', icon: FileText, title: 'Write one message for every channel', text: 'Lucy drafts it for email, SMS and WhatsApp. You copy it.', onClick: () => go('lucy-messages') },
  ];
  return (
    <>
      <PageHead title={title} text="What do you want to make?" />
      <HoldNotice isAdmin go={go} />
      {!held && attention > 0 && (
        <Notice testId="home-attention" action={<LwButton onClick={() => go('settings')}>Open Settings</LwButton>}>
          {attention === 1 ? 'One thing needs your attention.' : `${attention} things need your attention.`}
        </Notice>
      )}
      <ul className="lw-make">
        {make.map((m) => (
          <li key={m.id}>
            <button type="button" onClick={m.onClick} data-testid={`make-${m.id}`}>
              <span className="lw-tile" aria-hidden><m.icon size={30} strokeWidth={1.8} /></span>
              <span><b>{m.title}</b><small>{m.text}</small></span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
