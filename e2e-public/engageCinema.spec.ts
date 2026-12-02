import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('the homepage film can start from a tap when mobile autoplay is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.classList.contains('film') && !navigator.userActivation.isActive) {
        return Promise.reject(new DOMException('Autoplay blocked', 'NotAllowedError'));
      }
      return play.call(this);
    };
  });

  await page.goto('/');
  const cinema = page.getByTestId('engage-cinema');
  const video = cinema.locator('video');
  const play = cinema.getByRole('button', { name: 'Play story' });
  await expect(play).toBeVisible();
  await expect(cinema.getByRole('button', { name: 'Skip to channels' })).toBeVisible();
  await expect(cinema.getByTestId('cinema-ending')).toHaveCount(0);

  await play.tap();
  await expect.poll(() => video.evaluate((film: HTMLVideoElement) => film.currentTime)).toBeGreaterThan(0);
  await expect(play).toHaveCount(0);
});
