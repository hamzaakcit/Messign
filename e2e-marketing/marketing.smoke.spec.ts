import { expect, test, type Page } from '@playwright/test';
import { installApi, signIn } from './mockApi';

/**
 * UX-09: every primary action on the kept marketing screens, with the API mocked (see mockApi.ts). The screens are the
 * offer list, New offer, the offer detail, the calendar, Builder (email designs) and Shop settings. The tests click what a
 * person clicks and check what the page then shows and which writes it made. A page error or an unmocked marketing
 * call fails the test, so a control that points at nothing cannot hide.
 */
// The shops are in Turkey: run in their time zone, where a local midnight is the previous day in UTC.
test.use({ timezoneId: 'Europe/Istanbul' });

test.beforeEach(async ({ page }) => { await signIn(page); });

/** The Dora offer card in the page (the sidebar has a Dora button too). */
const dora = (page: Page) => page.locator('#main-content').getByRole('button', { name: /^Dora/ });

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

test('offers: the list, its status filters, and opening an offer', async ({ page }) => {
  const errors = watchErrors(page);
  const mock = await installApi(page);
  await page.goto('/marketing');

  await expect(dora(page)).toBeVisible();

  // Filters: "In review" has nothing yet; "In progress" brings the drafts back.
  await page.getByRole('button', { name: 'In review' }).click();
  await expect(page.getByText('No offers in this view.')).toBeVisible();
  await page.getByRole('button', { name: 'In progress' }).click();
  await expect(dora(page)).toBeVisible();
  await page.getByRole('button', { name: 'All' }).click();

  // Opening an offer shows its one primary action.
  await dora(page).click();
  await expect(page.getByRole('heading', { name: /Dora/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Looks good' })).toBeEnabled();

  expect(errors).toEqual([]);
  expect(mock.unmocked).toEqual([]);
});

test('offer detail: Looks good sends the post to review, then a manager approves it', async ({ page }) => {
  const mock = await installApi(page);
  await page.goto('/marketing?contentId=offer-dora');

  await page.getByRole('button', { name: 'Looks good' }).click();
  await expect.poll(() => mock.writes).toContain('PUT /marketing/content/ig-dora');
  expect(mock.rows.get('ig-dora')?.status).toBe('in_review');
  const detail = page.getByTestId('offer-detail');
  await expect(detail.getByRole('button', { name: 'Approve', exact: true })).toBeVisible();

  await detail.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect.poll(() => mock.rows.get('ig-dora')?.status).toBe('approved');
  await expect(detail.getByRole('button', { name: 'Approved', exact: true })).toBeDisabled();
});

test('offer detail: Write caption has the model write the caption, and then Looks good is ready', async ({ page }) => {
  const mock = await installApi(page);
  const post = mock.rows.get('ig-dora');
  if (post) post.body = '';
  await page.goto('/marketing?contentId=offer-dora');

  const detail = page.getByTestId('offer-detail');
  await expect(detail.getByText('No caption yet.')).toBeVisible();
  await expect(detail.getByRole('button', { name: 'Looks good' })).toBeDisabled();

  await detail.getByRole('button', { name: 'Write caption' }).click();
  await expect(detail.getByText('A caption written by the model.')).toBeVisible();
  expect(mock.writes).toContain('POST /marketing/content/ig-dora/caption');
  await expect(detail.getByRole('button', { name: 'Rewrite caption' })).toBeVisible();
  await expect(detail.getByRole('button', { name: 'Looks good' })).toBeEnabled();
});

test('Reel draft: mobile controls generate a long clip and open the saved video', async ({ page }) => {
  const mock = await installApi(page);
  const draft = mock.rows.get('ig-dora')!;
  mock.rows.set(draft.id, { ...draft, tags: [...draft.tags, 'ig_format:reel'] });
  await page.setViewportSize({ width: 390, height: 844 });
  const profiles = [
    { id: 'studio', seconds: 8, costCents: 160 },
    { id: 'extended_30', seconds: 30, costCents: 705 },
  ];
  const job = { id: 'clip-1', profile: 'extended_30', seconds: 30, costCents: 705, status: 'queued' };
  await page.route(/\/api\/engage\/reel-videos\/ig-dora(?:\/|$)/, async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith('/access')) return route.fulfill({ json: { previewUrl: '/clip-1.mp4', downloadUrl: '/clip-1.mp4?download=1' } });
    if (pathname.endsWith('/refresh')) return route.fulfill({ json: { job: { ...job, status: 'ready' } } });
    if (route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toMatchObject({ profile: 'extended_30', motion: 'reveal', costCents: 705 });
      return route.fulfill({ status: 202, json: { job } });
    }
    return route.fulfill({ json: { configured: true, canConfigure: true, canGenerate: true, monthlyLimitCents: 2500, profiles, jobs: [] } });
  });

  await page.goto('/marketing?contentId=offer-dora');
  const panel = page.getByRole('region', { name: 'Reel video' });
  await expect(panel.getByRole('img', { name: 'Reel cover' })).toBeVisible();
  const layout = panel.locator('.reel-video__layout');
  expect(await layout.evaluate(element => element.clientWidth >= element.scrollWidth)).toBe(true);
  await panel.getByText('Kling 4.0 · $7.05').click();
  await panel.getByLabel('Camera motion').selectOption('reveal');
  await panel.getByRole('button', { name: 'Generate video · est. $7.05' }).click();
  await expect(panel.getByRole('status')).toContainText('Queued');
  await panel.getByRole('button', { name: 'Open video' }).click();
  await expect(panel.getByLabel('Reel video preview')).toHaveAttribute('src', '/clip-1.mp4');
  await expect(panel.getByRole('link', { name: 'Download MP4' })).toHaveAttribute('href', '/clip-1.mp4?download=1');
  expect(mock.unmocked).toEqual([]);
});

test('Lucy Studio asks a follow-up, refines the brief, and creates a Reel after confirmation', async ({ page }) => {
  const errors = watchErrors(page);
  const mock = await installApi(page);
  const brief = {
    channel: 'reel', title: 'Kılıcı unutan Napolyon', language: 'tr', goal: 'Kısa bir sürpriz',
    audience: 'Instagram takipçileri', tone: 'Komik', creative: 'Tek kadrajda tarihi kostüm ve modern telefon.',
    shots: ['Napolyon hazırlanır.', 'Telefon çalar.', 'Kılıcı unuttuğunu fark eder.'],
  };
  const requests: Array<{ messages: Array<{ role: string; text: string }> }> = [];
  let confirmed = 0;
  await page.route('**/api/marketing/lucy-studio/turn', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: requests.length === 1
      ? { kind: 'question', message: 'Video kime hitap etsin?' }
      : { kind: 'brief', message: 'Telefon bildirimini komedinin dönüm noktası yapalım.', brief } });
  });
  const parent = { ...mock.rows.get('offer-dora')!, id: 'offer-lucy', title: brief.title };
  const child = { ...mock.rows.get('ig-dora')!, id: 'ig-lucy', title: brief.title, tags: ['ig_format:reel'],
    parent_content_id: parent.id, image_url: null, image_prompt: brief.creative, body: 'Kılıç nerede?' };
  await page.route('**/api/marketing/lucy-studio/draft', route => {
    expect(route.request().postDataJSON()).toMatchObject({ brief });
    confirmed += 1;
    mock.rows.set(parent.id, parent);
    mock.rows.set(child.id, child);
    return route.fulfill({ status: 201, json: { offer: parent, draft: child } });
  });
  await page.route('**/api/marketing/content/ig-lucy/regenerate-image', route => {
    expect(route.request().postDataJSON()).toMatchObject({ aspect_ratio: '9:16', image_prompt: brief.creative });
    return route.fulfill({ json: { success: true, image_url: '/mock-cover.jpg' } });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/marketing/offer/new');
  await expect(page.getByRole('heading', { name: 'Create with Lucy' })).toBeVisible();
  await page.getByLabel('Message Lucy').fill('Napolyon hakkında kısa bir Reel istiyorum.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('Video kime hitap etsin?')).toBeVisible();
  await page.getByLabel('Message Lucy').fill('Instagram takipçilerime. Bir telefon bildirimi olsun.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('heading', { name: brief.title })).toBeVisible();
  expect(confirmed).toBe(0);
  expect(requests[1]?.messages.map(({ role }) => role)).toEqual(['user', 'assistant', 'user']);
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.getByRole('img', { name: 'Generated Reel cover' })).toHaveAttribute('src', '/mock-cover.jpg');
  await expect(page.getByRole('button', { name: 'Open draft' })).toBeEnabled();
  expect(confirmed).toBe(1);
  expect(errors).toEqual([]);
  expect(mock.unmocked).toEqual([]);
});

test('Lucy dictation appends editable speech and waits for Send', async ({ page }) => {
  const mock = await installApi(page);
  const requests: unknown[] = [];
  await page.route('**/api/marketing/lucy-studio/turn', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { kind: 'question', message: 'Who is the email for?' } });
  });
  await page.addInitScript(() => {
    class TestRecognition {
      lang = '';
      onstart?(): void;
      onend?(): void;
      onerror?(event: { error: string }): void;
      onresult?(event: { resultIndex: number; results: unknown[] }): void;

      start() {
        if (this.lang === 'tr-TR') {
          this.onerror?.({ error: 'not-allowed' });
          return;
        }
        this.onstart?.();
        this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: 'an email' }], { isFinal: false })] });
      }

      stop() {
        this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: 'an email' }], { isFinal: true })] });
        this.onend?.();
      }

      abort() { this.onend?.(); }
    }
    Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: undefined });
    Object.defineProperty(window, 'webkitSpeechRecognition', { configurable: true, value: TestRecognition });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/marketing/offer/new');
  const message = page.getByLabel('Message Lucy');
  const send = page.getByRole('button', { name: 'Send', exact: true });
  await message.fill('Please write');
  await page.getByRole('button', { name: 'Start dictation' }).click();
  await expect(page.getByRole('alert')).toHaveText('Allow microphone access in your browser to use dictation.');
  await expect(message).toHaveValue('Please write');

  await page.getByLabel('Dictation language').selectOption('en-US');
  await page.getByRole('button', { name: 'Start dictation' }).click();
  await expect(page.getByRole('status')).toContainText('Listening');
  await expect(send).toBeDisabled();
  await expect(message).toHaveValue('Please write');
  await page.getByRole('button', { name: 'Stop dictation' }).click();
  await expect(message).toHaveValue('Please write an email');
  expect(requests).toEqual([]);

  await message.fill('Please write an email in English.');
  await send.click();
  await expect(page.getByText('Who is the email for?')).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({ messages: [{ role: 'user', text: 'Please write an email in English.' }] });
  expect(mock.unmocked).toEqual([]);
});

test('campaigns: a name typed on New offer groups the offers, and the list filters by it', async ({ page }) => {
  const errors = watchErrors(page);
  const mock = await installApi(page);
  await page.goto('/marketing/offer/new?mode=manual');
  const main = page.locator('#main-content');

  // No create-campaign step: the name is a field on the offer.
  await expect.poll(() => main.locator('#offer-product option').count()).toBeGreaterThan(1); // the placeholder plus the shop's products
  const options = await main.locator('#offer-product option').evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value).filter(Boolean));
  await main.locator('#offer-product').selectOption(options[0]);
  await main.locator('#offer-campaign').fill('Smoke week');
  await main.getByRole('button', { name: 'Next' }).click(); // Picture
  await main.getByRole('button', { name: 'Next' }).click(); // Words
  await main.locator('#offer-topic').fill('Smoke test drop');
  await main.getByRole('button', { name: 'Next' }).click(); // Preview
  await main.getByRole('button', { name: 'Next' }).click(); // Looks good
  await expect(main.getByText('Campaign: Smoke week')).toBeVisible();
  await main.getByRole('button', { name: 'Looks good' }).click();
  await expect(page).toHaveURL(/\/marketing$/);

  expect(mock.writes).toContain('POST /marketing/campaigns');
  expect([...mock.campaigns.values()].map((c) => c.name)).toEqual(['Smoke week']);
  const grouped = [...mock.rows.values()].filter((r) => r.campaign_name === 'Smoke week');
  expect(grouped.length).toBeGreaterThanOrEqual(2); // the offer and its post

  // Close the new offer; the list reloads and offers a campaign filter.
  await expect(page.getByTestId('offer-detail')).toBeVisible(); // the panel loads lazily: wait to see it before closing it
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('offer-detail')).toHaveCount(0);
  const list = main.locator('ul > li');
  await expect(main.getByLabel('Campaign')).toBeVisible();
  const before = await list.count();
  expect(before).toBeGreaterThan(1);
  await main.getByLabel('Campaign').selectOption({ label: 'Smoke week' });
  await expect(list).toHaveCount(1);
  await expect(list.first()).toContainText('Smoke week');
  await main.getByLabel('Campaign').selectOption({ label: 'All campaigns' });
  await expect(list).toHaveCount(before);
  expect(errors).toEqual([]);
  expect(mock.unmocked).toEqual([]);
});

test('campaigns: the offer view names an offer under a campaign, and the post moves with it', async ({ page }) => {
  const mock = await installApi(page);
  await page.goto('/marketing?contentId=offer-dora');
  const detail = page.getByTestId('offer-detail');
  await detail.getByLabel('Campaign').fill('Launch week');
  await detail.getByLabel('Campaign').press('Enter');
  await expect.poll(() => mock.rows.get('offer-dora')?.campaign_name).toBe('Launch week');
  expect(mock.rows.get('ig-dora')?.campaign_name).toBe('Launch week');
  expect(mock.rows.get('em-dora')?.campaign_name).toBe('Launch week');
  expect(mock.writes).toContain('POST /marketing/campaigns');

  // Emptying the field takes the offer out of the campaign again.
  await detail.getByLabel('Campaign').fill('');
  await detail.getByLabel('Campaign').press('Enter');
  await expect.poll(() => mock.rows.get('offer-dora')?.campaign_id).toBeNull();
  expect(mock.rows.get('ig-dora')?.campaign_id).toBeNull();
});

test('new offer: an email-only offer has four steps and keeps the tone it was given', async ({ page }) => {
  const errors = watchErrors(page);
  const mock = await installApi(page);
  await page.goto('/marketing/offer/new?mode=manual');
  const main = page.locator('#main-content');
  await main.locator('#offer-recipe').selectOption('cart');
  await expect(main.getByRole('listitem')).toHaveText(['Product', 'Words', 'Preview', 'Looks good']);
  await expect.poll(() => main.locator('#offer-product option').count()).toBeGreaterThan(1);
  const options = await main.locator('#offer-product option').evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value).filter(Boolean));
  await main.locator('#offer-product').selectOption(options[0]);
  await main.getByRole('button', { name: 'Next' }).click(); // straight to Words: no Picture step
  await expect(main.locator('#offer-topic')).toBeVisible();
  await expect(main.getByText('Direction for the email')).toBeVisible();
  await main.locator('#offer-topic').fill('Still in your cart: a reminder');
  await main.locator('#offer-tone').fill('quiet and literary');
  await main.getByRole('button', { name: 'Next' }).click(); // Preview
  await main.getByRole('button', { name: 'Next' }).click(); // Looks good
  await main.getByRole('button', { name: 'Looks good' }).click();
  await expect(page).toHaveURL(/\/marketing$/);
  const offer = [...mock.rows.values()].find((r) => r.content_type === 'offer' && r.title === 'Still in your cart: a reminder');
  expect(offer?.user_brief?.split('\n').slice(0, 2)).toEqual(['Still in your cart: a reminder', 'Tone: quiet and literary']);
  // A cart offer makes only the email.
  expect([...mock.rows.values()].filter((r) => r.channel === 'instagram' && r.title === 'Still in your cart: a reminder')).toHaveLength(0);
  expect(errors).toEqual([]);
});

test('offer detail: a post in review goes back to draft from the ⋯ menu', async ({ page }) => {
  const mock = await installApi(page);
  await page.goto('/marketing?contentId=offer-dora');
  const detail = page.getByTestId('offer-detail');
  await detail.getByRole('button', { name: 'Looks good' }).click();
  await expect.poll(() => mock.rows.get('ig-dora')?.status).toBe('in_review');
  await detail.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Back to draft' }).click();
  await expect.poll(() => mock.rows.get('ig-dora')?.status).toBe('draft');
  await expect(detail.getByRole('button', { name: 'Looks good' })).toBeEnabled();
});

test('offer detail: the ⋯ menu lists the post and the email, and Escape closes only the menu', async ({ page }) => {
  await installApi(page);
  await page.goto('/marketing?contentId=offer-dora');
  await page.getByRole('button', { name: /More actions|⋯|Offer actions/ }).first().click();
  await expect(page.getByRole('menuitem', { name: 'Open Instagram post' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Open email' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menuitem', { name: 'Open Instagram post' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Looks good' })).toBeVisible();
});

test('new offer: five steps, a product drop needs a product, and Looks good saves a draft without posting', async ({ page }) => {
  const errors = watchErrors(page);
  const mock = await installApi(page);
  await page.goto('/marketing/offer/new?mode=manual');
  const main = page.locator('#main-content');

  // A product drop cannot leave the first step without a product.
  await main.getByRole('button', { name: 'Next' }).click();
  await expect(main.getByText(/Pick a product from this org/)).toBeVisible();

  const options = await main.locator('#offer-product option').evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value).filter(Boolean));
  expect(options.length).toBeGreaterThan(0);
  await main.locator('#offer-product').selectOption(options[0]);
  await main.getByRole('button', { name: 'Next' }).click(); // Picture
  await main.getByRole('button', { name: 'Next' }).click(); // Words
  await main.locator('#offer-topic').fill('Smoke test drop');
  await main.getByRole('button', { name: 'Next' }).click(); // Preview
  await main.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(main.locator('#offer-topic')).toHaveValue('Smoke test drop');
  await main.getByRole('button', { name: 'Next' }).click(); // Preview
  await main.getByRole('button', { name: 'Next' }).click(); // Looks good
  await expect(main.getByText('It does not schedule or post.')).toBeVisible();

  await main.getByRole('button', { name: 'Looks good' }).click();
  await expect(page).toHaveURL(/\/marketing$/);
  expect(mock.writes.filter((w) => w === 'POST /marketing/content').length).toBeGreaterThanOrEqual(2);
  expect(mock.writes.some((w) => /publish|schedule/.test(w))).toBe(false);
  expect([...mock.rows.values()].every((r) => r.status === 'draft' || r.status === 'approved' || r.status === 'in_review')).toBe(true);
  expect(errors).toEqual([]);
  expect(mock.unmocked).toEqual([]);
});

test('calendar: an approved post waits in the tray and is scheduled by dragging it onto a day', async ({ page }) => {
  const errors = watchErrors(page);
  const mock = await installApi(page);
  await page.clock.setFixedTime(new Date('2026-11-18T10:00:00'));
  await page.goto('/marketing/calendar');

  const tray = page.getByTestId('ready-tray');
  await expect(tray.getByText('Window post')).toBeVisible();
  // Only what can go out: not a LinkedIn post, not an Instagram post with no picture.
  await expect(tray.getByText('Old LinkedIn post')).toHaveCount(0);
  await expect(tray.getByText('Caption without a picture')).toHaveCount(0);
  await expect(page.getByTestId('live-send-warning')).toHaveCount(0);
  // No create-on-click: the calendar only schedules.
  await expect(page.getByRole('dialog', { name: /New Content/i })).toHaveCount(0);

  // Drag and drop as the page sees it: dragstart on the post, then dragover and drop on the day.
  const transfer = await page.evaluateHandle(() => new DataTransfer());
  await tray.getByRole('button', { name: /Window post/ }).dispatchEvent('dragstart', { dataTransfer: transfer });
  const day = page.getByTestId('day-2026-11-20');
  await day.dispatchEvent('dragover', { dataTransfer: transfer });
  await day.dispatchEvent('drop', { dataTransfer: transfer });
  await expect.poll(() => mock.writes).toContain('POST /marketing/content/ig-ready/schedule');
  expect(mock.rows.get('ig-ready')?.status).toBe('scheduled');
  await expect(tray.getByText('Nothing approved yet.')).toBeVisible();
  // The post now sits on its day in the grid.
  await expect(page.getByTestId('day-2026-11-20')).toContainText('Window post');
  expect(errors).toEqual([]);
  expect(mock.unmocked).toEqual([]);
});

test('calendar: when live sending is on the page says so', async ({ page }) => {
  await installApi(page);
  await page.route('**/api/marketing/content/instagram-publish-mode', (route) => route.fulfill({ json: { mode: 'live' } }));
  await page.goto('/marketing/calendar');
  await expect(page.getByTestId('live-send-warning')).toContainText('Live sending is on');
});

test('builder: email designs are listed, and New email opens its form and closes again', async ({ page }) => {
  const errors = watchErrors(page);
  const mock = await installApi(page);
  await page.goto('/marketing/builder');

  await expect(page.getByText('Spring newsletter')).toBeVisible();
  await page.getByRole('button', { name: 'New email' }).click();
  await expect(page.getByRole('heading', { name: 'New email', level: 2 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Choose a template' })).toBeVisible();

  // Creating without a design is refused with a reason, and nothing is written.
  const form = page.locator('form');
  await form.locator('input').nth(0).fill('Smoke email');
  await form.locator('input').nth(1).fill('Smoke subject');
  await page.getByRole('button', { name: 'Create email' }).click();
  await expect(page.getByText(/Apply HTML & design/)).toBeVisible();
  expect(mock.writes.filter((w) => w.includes('/emails'))).toEqual([]);

  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'New email', level: 2 })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('shop settings: opened from More, with content setup for each shop and the brand profiles', async ({ page }) => {
  const errors = watchErrors(page);
  const mock = await installApi(page);
  await page.goto('/marketing');
  await expect(dora(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Brands' })).toHaveCount(0);
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: 'Shop settings' }).click();

  await expect(page).toHaveURL(/\/marketing\/shop$/);
  await expect(page.getByRole('heading', { name: 'Shop settings' })).toBeVisible();
  await expect(page.getByText('Content setup')).toBeVisible();
  for (const shop of ['Messign', 'Lilyana', 'Kitapyurdu']) {
    await expect(page.getByRole('article').filter({ hasText: shop }).first()).toBeVisible();
  }
  await expect(page.getByRole('region', { name: 'Brand profiles' })).toBeVisible();

  // The same page is a tab on the other marketing screens.
  await page.getByRole('button', { name: 'Calendar' }).click();
  await expect(page).toHaveURL(/\/marketing\/calendar$/);
  await page.getByRole('button', { name: 'Shop settings' }).click();
  await expect(page).toHaveURL(/\/marketing\/shop$/);
  expect(errors).toEqual([]);
  expect(mock.unmocked).toEqual([]);
});
