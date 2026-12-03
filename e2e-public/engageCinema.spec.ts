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
  await expect(launching.nth(0)).toHaveAttribute('style', /--flight-direction: 1/);
  await expect(launching.nth(1)).toHaveAttribute('style', /--flight-direction: -1/);
  await expect(cinema.getByRole('heading', { name: 'Order confirmed' })).toBeVisible();
  await expect(cinema.getByText('Powered by Messign')).toBeVisible();
  await expect(cinema.locator('.receipt-flight-plane svg')).toHaveCount(1);
  await expect(cinema.locator('[data-placement="parked"]')).toHaveCount(8);
});
