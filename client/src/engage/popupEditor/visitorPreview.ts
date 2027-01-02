import { createPopupPreviewLink } from '../websiteApi';

/**
 * Opens the website with one pop-up on it, as a visitor sees it. The tab opens in the click itself, so the browser does not take
 * it for an unwanted one, and gets its address once the link is there. Not with 'noopener': the browser then returns null, and
 * the tab stays blank for ever. The link back to this page is cut by hand instead.
 */
export async function openAsVisitor(installationId: string, campaignId: string): Promise<string> {
  const tab = window.open('', '_blank');
  if (!tab) throw new Error('Your browser blocked the new tab. Allow pop-ups for this page, then try again.');
  try {
    tab.opener = null;
    const { url } = await createPopupPreviewLink(installationId, campaignId);
    tab.location.href = url;
    return url;
  } catch (err) {
    tab.close();
    throw err;
  }
}
