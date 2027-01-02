import { useQuery } from '@tanstack/react-query';
import { getWelcomePush, saveWelcomePush, stopWelcomePush, welcomePushKey, type WebsiteInstallation } from './websiteApi';
import { ReadyPushCard } from './ReadyPushCard';
import { ErrorLine } from './ui';

/** PX-09 (ADR-049): the one push that every new subscriber gets by itself. */

const SUGGESTED = {
  Turkish: { title: 'Aramıza hoş geldiniz', body: 'Yeni ürünleri ve kampanyaları ilk siz öğreneceksiniz.' },
  English: { title: 'Welcome', body: 'You will be the first to hear about new products and offers.' },
};

export function PushWelcome({ installation, start }: { installation: WebsiteInstallation; start?: boolean }): JSX.Element | null {
  const q = useQuery({ queryKey: welcomePushKey(installation.id), queryFn: () => getWelcomePush(installation.id) });
  if (q.isError) return <ErrorLine error={q.error} />;
  if (!q.data) return null;
  const { on, content, simple } = q.data;
  return (
    <ReadyPushCard start={start} installation={installation} id="push-welcome" title="Welcome push" data={q.data} queryKey={welcomePushKey(installation.id)} suggested={SUGGESTED}
      summary={on && content ? <>Every new subscriber gets &ldquo;{content.title}&rdquo;{simple ? ' right after subscribing.' : ' and what else its journey says.'}</>
        : 'One push that every new subscriber gets by itself, right after subscribing.'}
      stopTitle="Turn off the welcome push?" stopText="New subscribers get nothing any more, and what still waits is not sent. The text is kept."
      formNote="It goes to whoever subscribes from now on, once per browser. Someone who subscribes in your quiet hours gets it when those end, and it counts for the weekly limit."
      save={(content) => saveWelcomePush(installation.id, content)} stop={() => stopWelcomePush(installation.id)} />
  );
}
