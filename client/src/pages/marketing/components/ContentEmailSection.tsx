import type { ReactNode } from 'react';
import type { ContentItem } from '@/lib/marketingApi';
import { isEmailContentItem } from '../lib/contentEmailGuards';
import { ContentEmailUnlayerControls } from './ContentEmailUnlayerControls';
import {
  ContentEmailStudioControls,
  isAiEmailStudioContent,
} from './ContentEmailStudioControls';

/**
 * Shared email builder entry for Marketing page and Cockpit detail panels.
 * Studio-backed rows never mount Unlayer; legacy Unlayer `body.rows` designs keep the old editor.
 */
export function ContentEmailSection({
  content,
  onUpdated,
  surface = 'page',
  onAskDoraRegenerate,
}: {
  content: ContentItem;
  onUpdated: () => void | Promise<void>;
  surface?: 'page' | 'cockpit';
  onAskDoraRegenerate?: (message: string) => void;
}): ReactNode {
  if (!isEmailContentItem(content)) return null;
  if (isAiEmailStudioContent(content)) {
    return <ContentEmailStudioControls content={content} onUpdated={onUpdated} />;
  }
  return (
    <ContentEmailUnlayerControls
      content={content}
      onUpdated={onUpdated}
      surface={surface}
      onAskDoraRegenerate={onAskDoraRegenerate}
    />
  );
}
