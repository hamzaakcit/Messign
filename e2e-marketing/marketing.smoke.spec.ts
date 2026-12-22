import { expect, test, type Page } from '@playwright/test';
import { installApi, signIn } from './mockApi';

/**
 * UX-09: every primary action on the kept marketing screens, with the API mocked (see mockApi.ts). The screens are the
 * offer list, Lucy Studio, the offer detail, the calendar, Builder (email designs) and Shop settings. The tests click what a
 * person clicks and check what the page then shows and which writes it made. A page error or an unmocked marketing
 * call fails the test, so a control that points at nothing cannot hide.
 */
// The shops are in Turkey: run in their time zone, where a local midnight is the previous day in UTC.
test.use({ timezoneId: 'Europe/Istanbul' });

test.beforeEach(async ({ page }) => { await signIn(page); });

test('saved Reel library opens an earlier MP4 without starting a render', async ({ page }) => {
  await installApi(page);
  const calls: string[] = [];
  await page.route('**/api/engage/reel-videos/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    calls.push(`${request.method()} ${url.pathname}`);
    if (url.pathname.endsWith('/library')) {
      return route.fulfill({ json: { items: [{ id: 'older-video', contentId: 'older-draft',
        profile: 'fast', seconds: 6, costCents: 60, status: 'ready', errorCode: null,
        createdAt: '2026-12-01T09:00:00Z', coverUrl: null }], nextCursor: null } });
    }
    if (url.pathname.endsWith('/older-draft/older-video/access')) {
      return route.fulfill({ json: { previewUrl: '/saved-reel.mp4', downloadUrl: '/saved-reel.mp4?download=1' } });
    }
    return route.fulfill({ status: 400 });
  });
  await page.route('**/saved-reel.mp4', route => route.fulfill({ body: '', headers: { 'Content-Type': 'video/mp4' } }));
  await page.goto('/marketing/offer/new');
  await page.getByRole('link', { name: 'Saved Reels' }).click();
  await expect(page.getByRole('heading', { name: 'Saved Reels' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Open video' }).click();
  await expect(page.getByLabel('Saved Reel preview')).toHaveAttribute('src', '/saved-reel.mp4');
  expect(calls).toContain('GET /api/engage/reel-videos/older-draft/older-video/access');
  expect(calls.every((call) => call.startsWith('GET '))).toBe(true);
});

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
  await panel.getByText('Advanced: motion, prompt and quality').click();
  await panel.getByLabel('Camera motion').selectOption('reveal');
  await panel.getByRole('button', { name: 'Generate video · est. $7.05' }).click();
  await expect(panel.getByLabel('Reel video preview')).toHaveAttribute('src', '/clip-1.mp4');
  await expect(panel.getByRole('link', { name: 'Download MP4' })).toHaveAttribute('href', '/clip-1.mp4?download=1');
  expect(mock.unmocked).toEqual([]);
});

test('Lucy asks a follow-up, quotes the Reel, then creates and opens the video after approval', async ({ page }) => {
  const errors = watchErrors(page);
  const mock = await installApi(page);
  const brief = {
    channel: 'reel', title: 'Kılıcı unutan Napolyon', language: 'tr', goal: 'Kısa bir sürpriz',
    audience: 'Instagram takipçileri', tone: 'Komik', creative: 'Tek kadrajda tarihi kostüm ve modern telefon.',
    shots: ['Napolyon hazırlanır.', 'Telefon çalar.', 'Kılıcı unuttuğunu fark eder.'], reelProfile: 'extended_15',
  };
  const requests: Array<{ messages: Array<{ role: string; text: string }> }> = [];
  let confirmed = 0;
  let videoRequests = 0;
  const profiles = [{ id: 'extended_15', seconds: 15, costCents: 353 }];
  const job = { id: 'clip-lucy', profile: 'extended_15', seconds: 15, costCents: 353, errorCode: null, status: 'queued' };
  let listedJobs: Array<typeof job> = [];
  await page.route('**/api/engage/reel-videos/options', route => route.fulfill({ json: { configured: true, canConfigure: true, profiles } }));
  await page.route(/\/api\/engage\/reel-videos\/ig-lucy(?:\/|$)/, route => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith('/refresh')) return route.fulfill({ json: { job: { ...job, status: 'ready' } } });
    if (pathname.endsWith('/access')) return route.fulfill({ json: { previewUrl: '/lucy.mp4', downloadUrl: '/lucy.mp4?download=1' } });
    if (route.request().method() === 'POST') {
      videoRequests += 1;
      expect(mock.rows.get('ig-lucy')?.image_url).toBe('/revised-cover.jpg');
      expect(route.request().postDataJSON()).toMatchObject({
        profile: 'extended_15', costCents: 353, prompt: expect.stringContaining(brief.shots[0]!),
      });
      listedJobs = [job];
      return route.fulfill({ status: 202, json: { job } });
    }
    return route.fulfill({ json: { configured: true, canConfigure: true, canGenerate: true, profiles, jobs: listedJobs } });
  });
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
    const { image_prompt, aspect_ratio } = route.request().postDataJSON();
    expect(aspect_ratio).toBe('9:16');
    const isRevision = image_prompt !== brief.creative;
    if (isRevision) expect(image_prompt).toContain('Telefon kadrajda görünsün');
    const cover = isRevision ? '/revised-cover.jpg' : '/mock-cover.jpg';
    mock.rows.set(child.id, { ...child, image_url: cover });
    return route.fulfill({ json: { success: true, image_url: cover } });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/marketing');
  await page.getByRole('button', { name: 'Ask Lucy' }).click();
  await expect(page.getByRole('heading', { name: 'Create with Lucy' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Manual form' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Instagram Reel', exact: true })).toHaveCount(0);
  await page.getByLabel('Message Lucy').fill('Napolyon hakkında kısa bir Reel istiyorum.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('Video kime hitap etsin?')).toBeVisible();
  await page.getByLabel('Message Lucy').fill('Instagram takipçilerime. Bir telefon bildirimi olsun.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('heading', { name: brief.title })).toBeVisible();
  expect(confirmed).toBe(0);
  expect(videoRequests).toBe(0);
  expect(requests[1]?.messages.map(({ role }) => role)).toEqual(['user', 'assistant', 'user']);
  await page.getByRole('button', { name: 'Approve & create Reel cover' }).click();
  const panel = page.getByRole('region', { name: 'Reel video' });
  await expect(panel.getByRole('img', { name: 'Reel cover' })).toHaveAttribute('src', '/mock-cover.jpg');
  expect(videoRequests).toBe(0);
  await page.getByText('Change the cover').click();
  await page.getByLabel('Cover adjustments').fill('Telefon kadrajda görünsün');
  await page.getByRole('button', { name: 'Regenerate cover' }).click();
  await expect(panel.getByRole('img', { name: 'Reel cover' })).toHaveAttribute('src', '/revised-cover.jpg');
  await page.route('**/api/marketing/content/instagram-publish-mode', route => route.fulfill({ json: { mode: 'live' } }));
  await page.route('**/api/marketing/content/instagram-connection', route => route.fulfill({
    json: { connected: true, accountId: '17841400000000000', username: 'messign', needsReconnect: false },
  }));
  await panel.getByRole('button', { name: 'Generate video · est. $3.53' }).click();
  expect(confirmed).toBe(1);
  expect(videoRequests).toBe(1);
  await expect(panel.getByLabel('Reel video preview')).toHaveAttribute('src', '/lucy.mp4');
  await expect(panel.getByRole('link', { name: 'Download MP4' })).toHaveAttribute('href', '/lucy.mp4?download=1');
  let publishCalls = 0;
  await page.route('**/api/marketing/content/ig-lucy/publish-instagram', route => {
    expect(route.request().postDataJSON()).toEqual({ jobId: 'clip-lucy' });
    publishCalls += 1;
    // Instagram needs a moment with a video: the screen waits and asks again by itself.
    return publishCalls === 1
      ? route.fulfill({ status: 202, json: { state: 'processing' } })
      : route.fulfill({ json: { state: 'published', mediaId: '12345', permalink: 'https://www.instagram.com/reel/abc/' } });
  });
  await panel.getByRole('button', { name: 'Publish Reel to Instagram' }).click();
  expect(publishCalls).toBe(0);
  await panel.getByRole('button', { name: 'Publish now' }).click();
  await expect(panel.getByText('Instagram is preparing the Reel.', { exact: false })).toBeVisible();
  await expect(panel.getByRole('link', { name: 'View on Instagram' })).toBeVisible();
  expect(publishCalls).toBe(2);
  await page.getByRole('button', { name: 'Open Reel editor' }).click();
  await expect(page.getByRole('heading', { name: 'Content Detail' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Reel video' })).toHaveCount(2);
  await expect(page).toHaveURL(/\/marketing\/offer\/new$/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Content Detail' })).toHaveCount(0);
  await expect(panel.getByRole('link', { name: 'Download MP4' })).toBeVisible();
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

test('Lucy uses single and multiple choices and a typed answer to build an approval-ready brief', async ({ page }) => {
  const mock = await installApi(page);
  let turn = 0;
  let draftRequested = false;
  await page.route('**/api/marketing/lucy-studio/draft', route => {
    draftRequested = true;
    return route.fulfill({ status: 500 });
  });
  await page.route('**/api/marketing/lucy-studio/turn', route => {
    const answer = route.request().postDataJSON().messages.at(-1);
    turn++;
    if (turn === 1) return route.fulfill({ json: { kind: 'question', message: 'Kime hitap edelim?',
      interaction: { type: 'single', language: 'tr', options: ['İlk kez alışveriş yapacaklar', 'Mevcut müşteriler'] } } });
    if (turn === 2 || turn === 3) {
      expect(answer).toEqual({ role: 'user', text: '', selected: [1] });
      if (turn === 2) return route.fulfill({ status: 502, json: { error: 'Geçici bağlantı sorunu' } });
      return route.fulfill({ json: { kind: 'question', message: 'Hangi noktaları vurgulayalım?',
        interaction: { type: 'multiple', language: 'tr', options: ['Yeni koleksiyon', 'Hediye fikri', 'Erken erişim'] } } });
    }
    if (turn === 4) {
      expect(answer).toEqual({ role: 'user', text: 'Samimi bir ton kullanalım.', selected: [0, 1] });
      return route.fulfill({ json: { kind: 'question', message: 'Koleksiyonun adı ne?', interaction: { type: 'text', language: 'tr' } } });
    }
    expect(answer).toEqual({ role: 'user', text: 'Bahar Seçkisi' });
    return route.fulfill({ json: { kind: 'brief', message: 'Brief hazır.', brief: {
      channel: 'email', language: 'tr', title: 'Bahar Seçkisi', goal: 'Yeni koleksiyonu hediye fikri olarak tanıtmak',
      audience: 'Mevcut müşteriler', tone: 'Samimi', creative: 'Kısa bir giriş ve öne çıkan hediye önerileri.',
    } } });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/marketing/offer/new');
  const composer = page.getByLabel('Message Lucy');
  await composer.fill('Yeni koleksiyon için bir e-posta hazırlayalım.');
  await page.getByRole('button', { name: 'Send', exact: true }).click();

  const select = page.getByRole('button', { name: 'Seçimi gönder' });
  await expect(select).toBeDisabled();
  await page.getByRole('radio', { name: 'İlk kez alışveriş yapacaklar' }).check();
  const audience = page.getByRole('radio', { name: 'Mevcut müşteriler' });
  await audience.check();
  await expect(page.getByRole('radio', { name: 'İlk kez alışveriş yapacaklar' })).not.toBeChecked();
  await select.click();
  await expect(page.getByRole('alert')).toContainText('Geçici bağlantı sorunu');
  await expect(audience).toBeChecked();
  await select.click();
  await page.getByRole('checkbox', { name: 'Hediye fikri' }).check();
  await page.getByRole('checkbox', { name: 'Yeni koleksiyon' }).check();
  await composer.fill('Samimi bir ton kullanalım.');
  await select.click();

  await expect(composer).toHaveAttribute('placeholder', 'Kısa yanıtını yaz…');
  await composer.fill('Bahar Seçkisi');
  await page.getByRole('button', { name: 'Yanıtı gönder' }).click();
  await expect(page.getByRole('heading', { name: 'Bahar Seçkisi' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve & create email' })).toBeEnabled();
  expect(draftRequested).toBe(false);
  expect(mock.unmocked).toEqual([]);
});

for (const channel of ['email', 'instagram'] as const) {
  test(`Lucy revises the ${channel} brief before creating its draft`, async ({ page }) => {
    const mock = await installApi(page);
    const title = channel === 'email' ? 'A quiet newsletter' : 'A quiet Instagram post';
    const brief = { channel, title, language: 'en', goal: 'Present the new collection', audience: 'Returning readers',
      tone: 'Calm', creative: 'A clear introduction with the collection as the focus.', ...(channel === 'instagram' ? { format: 'feed' } : {}) };
    let turns = 0;
    let created = 0;
    let pictures = 0;
    await page.route('**/api/marketing/lucy-studio/turn', route => {
      turns++;
      return route.fulfill({ json: { kind: 'brief', message: 'Review this direction when ready.', brief: { ...brief, tone: turns === 1 ? 'Cheerful' : 'Calm' } } });
    });
    const parent = { ...mock.rows.get('offer-dora')!, id: 'offer-edited', title };
    const child = { ...mock.rows.get('ig-dora')!, id: 'draft-edited', channel, title, parent_content_id: parent.id,
      content_type: channel === 'email' ? 'email' : 'social', tags: [], image_url: null, image_prompt: channel === 'instagram' ? brief.creative : null,
      body: channel === 'email'
        ? 'Email Studio is designing this message…\n\nSubject: A quiet newsletter\nGoal: Present the new collection\n\nUnsubscribe: {{unsubscribe_url}}'
        : 'A short introduction.',
      body_design: channel === 'email'
        ? { generatorSource: 'ai-email-studio', ai_email_project_id: '11111111-1111-1111-1111-111111111111', language: 'en' }
        : null };
    await page.route('**/api/marketing/lucy-studio/draft', route => {
      expect(route.request().postDataJSON()).toMatchObject({ brief });
      created++;
      mock.rows.set(parent.id, parent);
      mock.rows.set(child.id, child);
      return route.fulfill({ json: { offer: parent, draft: child } });
    });
    await page.route('**/api/marketing/content/draft-edited/regenerate-image', route => {
      pictures++;
      expect(route.request().postDataJSON()).toMatchObject({ aspect_ratio: '1:1', image_prompt: brief.creative });
      return route.fulfill({ json: { success: true, image_url: '/mock-post.jpg' } });
    });
    await page.goto('/marketing/offer/new');
    const composer = page.getByLabel('Message Lucy');
    const send = page.getByRole('button', { name: 'Send', exact: true });
    const approve = page.getByRole('button', { name: channel === 'email' ? 'Approve & create email' : 'Approve & create post' });
    await composer.fill(`Create a ${channel} for readers about our collection.`);
    await send.click();
    await expect(page.getByText('Cheerful', { exact: true })).toBeVisible();
    await composer.fill('Make the tone calmer, please.');
    await expect(approve).toBeDisabled();
    await send.click();
    await expect(page.getByText('Calm', { exact: true })).toBeVisible();
    expect(created).toBe(0);
    expect(pictures).toBe(0);
    await approve.click();
    if (channel === 'email') {
      await expect(page.getByText(/Email Studio/i)).toBeVisible();
      await expect(page.getByText(/Unlayer is not used/i)).toBeVisible();
    } else {
      await expect(page.getByRole('img', { name: 'Generated Instagram creative' })).toHaveAttribute('src', '/mock-post.jpg');
    }
    await expect(page.getByRole('button', { name: channel === 'email' ? 'Open email editor' : 'Open post editor' })).toBeVisible();
    expect(created).toBe(1);
    expect(pictures).toBe(channel === 'instagram' ? 1 : 0);
    expect(mock.writes.some((write) => /publish|schedule|send/.test(write))).toBe(false);
    expect(mock.unmocked).toEqual([]);
  });
}

test('a Reel link opens even when the item is missing from the offers list', async ({ page }) => {
  const mock = await installApi(page);
  await page.route('**/api/marketing/content/ig-linked', route => route.fulfill({ json: {
    ...mock.rows.get('ig-dora'), id: 'ig-linked', title: 'Linked Reel', tags: ['ig_format:reel'],
  } }));
  await page.route('**/api/engage/reel-videos/ig-linked', route => route.fulfill({ json: {
    configured: false, canConfigure: true, canGenerate: false, profiles: [], jobs: [],
  } }));
  await page.goto('/marketing?contentId=ig-linked');
  await expect(dora(page)).toBeVisible();
  await expect(page.getByTestId('instagram-studio')).toHaveAttribute('data-content-id', 'ig-linked');
  await expect(page.getByRole('heading', { name: 'Content Detail' })).toBeVisible();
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

test('builder keeps existing email designs and opens Lucy for new content', async ({ page }) => {
  const mock = await installApi(page);
  await page.goto('/marketing/builder');
  await expect(page.getByText('Spring newsletter')).toBeVisible();
  await expect(page.getByRole('button', { name: 'New email' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ask Lucy', exact: true }).click();
  await expect(page.getByLabel('Message Lucy')).toBeVisible();
  expect(mock.writes).toEqual([]);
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
