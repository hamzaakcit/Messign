import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('the homepage starts the portrait film inline without buttons', async ({ page }) => {
  await page.goto('/');
  const cinema = page.getByTestId('engage-cinema');
  const video = cinema.locator('video');
  await expect(video).toHaveAttribute('src', /portrait\.mp4$/);
  await expect.poll(() => video.evaluate((film: HTMLVideoElement) => film.currentTime)).toBeGreaterThan(0);
  await expect(cinema.locator('button')).toHaveCount(0);
});

test('the story plays automatically when the browser rejects video autoplay', async ({ page }) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.classList.contains('film')) {
        return Promise.reject(new DOMException('Autoplay blocked', 'NotAllowedError'));
      }
      return play.call(this);
    };
  });

  await page.goto('/');
  const cinema = page.getByTestId('engage-cinema');
  const animation = cinema.locator('.film-animation');
  await expect(animation).toHaveAttribute('src', /portrait\.webp$/);
  await expect.poll(() => animation.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(cinema.locator('video, button')).toHaveCount(0);
  const launching = cinema.locator('[data-placement="moving"]');
  await expect(launching).toHaveCount(8, { timeout: 16000 });
  const phoneShot = cinema.locator('.reveal-plane');
  const launchShot = (await phoneShot.boundingBox())!;
  const stage = (await cinema.boundingBox())!;
  // The photographed phone center is 66.53% of the source frame.
  expect(Math.abs(launchShot.x + launchShot.width * .6653 - (stage.x + stage.width / 2))).toBeLessThan(1);

  await expect(cinema.locator('.order-screen[data-step="checkout"]')).toBeVisible();
  expect(await phoneShot.boundingBox()).toEqual(launchShot);

  await expect(cinema.getByRole('heading', { name: 'Order confirmed' })).toBeVisible();
  await expect(cinema.getByText('Powered by Messign')).toBeVisible();
  await expect(cinema.locator('.receipt-flight-plane svg')).toHaveCount(1);
  await expect(cinema.locator('[data-placement="parked"]')).toHaveCount(8);
  await expect(cinema.getByRole('link', { name: 'WhatsApp' })).toHaveCount(0);

  const choices = cinema.getByRole('navigation', { name: 'Which channel will you start with?' });
  await expect(choices.getByRole('link')).toHaveCount(8);
  await expect(choices.getByText('Select a channel to see a cart recovery example.')).toHaveCount(0);
  const whatsApp = choices.getByRole('link', { name: 'WhatsApp' });
  await expect(whatsApp.locator('.channel-emblem img')).toBeVisible();
  await expect(whatsApp.locator('.channel-arrow')).toBeVisible();
  await whatsApp.focus();
  await whatsApp.press('Enter');
  await expect(page).toHaveURL(/\/engage#channel-whatsapp$/);
  await expect(page.getByRole('heading', { name: 'WhatsApp', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Back to channels' }).click();
  await expect(choices.getByRole('link')).toHaveCount(8);
  await expect(cinema.locator('video')).toHaveCount(0);
});
