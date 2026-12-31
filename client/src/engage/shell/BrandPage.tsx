import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ErrorLine } from '../ui';
import { listWebsiteInstallations } from '../websiteApi';
import { WebsiteLook } from '../WebsiteLook';
import { LwButton, Notice } from './parts';

/** The look of the shop. It is still saved per website (ADR-041); one look for every channel comes with LW-15. */
export function BrandPage({ onSetUp }: { onSetUp: () => void }): JSX.Element {
  const [chosen, setChosen] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['engage', 'website', 'installations'], queryFn: listWebsiteInstallations });
  if (q.isPending) return <p className="lw-quiet" role="status">Loading your look…</p>;
  if (q.error) return <><ErrorLine error={q.error} /><LwButton onClick={() => void q.refetch()}>Try again</LwButton></>;
  const sites = q.data.installations;
  const site = sites.find((s) => s.id === chosen) ?? sites[0];
  if (!site) {
    return (
      <Notice testId="brand-no-website" action={<LwButton kind="main" onClick={onSetUp}>Connect your website</LwButton>}>
        Your colors, letters and logo can be read from your website. Connect it first.
      </Notice>
    );
  }
  return (
    <div className="lw-old lw-narrow">
      {sites.length > 1 && (
        <div className="lw-views" role="group" aria-label="Website">
          {sites.map((s) => <button key={s.id} type="button" aria-pressed={s.id === site.id} onClick={() => setChosen(s.id)}>{s.origin.replace(/^https?:\/\//, '')}</button>)}
        </div>
      )}
      <WebsiteLook key={site.id} id={site.id} />
      <p className="lw-foot">Emails do not use this look yet. An email keeps the colors of its own design.</p>
    </div>
  );
}
