import type { ContentItem } from '@/lib/marketingApi';
import { MarketingReadOnlyNote } from './MarketingReadOnlyNote';

/**
 * A post, email or offer for somebody who may read marketing but not change it: what it says, what it looks like and
 * when it goes out, with no controls. An offer shows its post and its email.
 */
export function ContentReadOnlyView({ content, related }: { content: ContentItem; related: ContentItem[] }): JSX.Element {
  const parts = content.content_type === 'offer' && related.length > 0 ? related : [content];
  return (
    <div className="h-full min-h-0 overflow-y-auto bg-[#f4efe8] p-6 text-[#1c1917]" data-testid="content-read-only">
      <div className="mx-auto max-w-xl space-y-4">
        <MarketingReadOnlyNote />
        <h3 className="text-2xl font-medium">{content.title}</h3>
        <p className="text-sm text-[#78716c]">{content.campaign_name || 'No campaign'}</p>
        {parts.map((part) => (
          <Part key={part.id} item={part} />
        ))}
      </div>
    </div>
  );
}

function Part({ item }: { item: ContentItem }): JSX.Element {
  const html = item.channel === 'email' ? item.body_html?.trim() : '';
  return (
    <article className="overflow-hidden rounded-2xl border border-[#e7e0d6] bg-white">
      {item.image_url ? <img src={item.image_url} alt="" className="w-full" /> : null}
      <div className="space-y-2 p-4">
        <p className="text-xs text-[#78716c]">
          {[item.channel || 'No channel', item.status, item.scheduled_date ? `${item.scheduled_date}${item.scheduled_time ? ` · ${item.scheduled_time}` : ''}` : 'Not scheduled'].join(' · ')}
        </p>
        <p className="text-sm font-medium">{item.title}</p>
        {html ? (
          <iframe title={`Email preview: ${item.title}`} sandbox="" srcDoc={html} className="h-[480px] w-full rounded-lg border border-[#e7e0d6]" />
        ) : (
          <p className="whitespace-pre-wrap text-sm leading-6">{item.body || 'No text yet.'}</p>
        )}
      </div>
    </article>
  );
}
