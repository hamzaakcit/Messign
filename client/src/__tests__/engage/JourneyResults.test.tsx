import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JourneyResults, PushJourneyResults, upliftText } from '@/engage/JourneyResults';
import type { JourneyResults as Results } from '@/engage/builderApi';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const group = (n: number, converted: number, revenue: number) => ({ n, converted, conversionRate: n ? converted / n : null, revenue, revenuePerCustomer: n ? revenue / n : null });
const RESULT = (windowHours: number, over: Partial<Results['conversion']['uplift']> = {}): Results => ({
  windowHours, asOf: '2026-11-10T00:00:00Z',
  enrollments: { treatment: { entered: 100, mature: 90, active: 0, completed: 90, exited: 0, failed: 0 }, holdout: { entered: 100, mature: 90, active: 0, completed: 90, exited: 0, failed: 0 } },
  conversion: {
    treatment: group(1000, 300, 30000), holdout: group(1000, 200, 20000),
    uplift: { treatmentRate: 0.3, holdoutRate: 0.2, difference: 0.1, low: 0.0623, high: 0.1377, relative: 0.5, significant: true, ...over },
    revenueDifferencePerCustomer: 10,
  },
  messages: { created: 90, byStatus: { sent: 88, failed: 2 }, heldOut: 90 },
  browsers: { entered: 0, gone: 0 }, pushes: [],
  note: `Only customers whose ${windowHours}-hour window has ended are counted.`,
});

describe('journey results panel (WP-21)', () => {
  const original = globalThis.fetch;
  let urls: string[];
  afterEach(() => { globalThis.fetch = original; });
  const show = (handler: (url: string) => Response) => {
    urls = [];
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => { const url = String(input); urls.push(url); return handler(url); }) as typeof fetch;
    return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><JourneyResults journeyId="j1" /></QueryClientProvider>);
  };

  it('shows the uplift in words with its interval, both groups, and the messages', async () => {
    show((url) => json(RESULT(Number(new URL(url, 'http://x').searchParams.get('windowHours')))));
    expect(await screen.findByTestId('uplift-text')).toHaveTextContent('The journey helped: +10.00 points (95% interval +6.23 points to +13.77 points).');
    expect(screen.getByText('Journey')).toBeInTheDocument();
    expect(screen.getByText('Holdout (no messages)')).toBeInTheDocument();
    expect(screen.getByText('30.0%')).toBeInTheDocument();
    expect(screen.getByText('20.0%')).toBeInTheDocument();
    expect(screen.getByText(/90 created, 90 held out. sent: 88. failed: 2./)).toBeInTheDocument();
  });

  it('says that there is not enough data, whatever the interval looks like', () => {
    expect(upliftText(RESULT(72, { difference: 0.01, low: -0.02, high: 0.04, significant: false })))
      .toBe('Not enough data yet to say whether the journey makes a difference. So far the difference is +1.00 points (95% interval -2.00 points to +4.00 points), and that can be chance.');
    // 3 of 10 against 0 of 10: the interval excludes zero, and the sentence must not claim otherwise or name a result.
    const few = upliftText(RESULT(72, { difference: 0.3, low: 0.016, high: 0.584, significant: false }));
    expect(few).toBe('Not enough data yet to say whether the journey makes a difference. So far the difference is +30.00 points (95% interval +1.60 points to +58.40 points), and that can be chance.');
    expect(few).not.toMatch(/helped|worse|zero/);
    expect(upliftText(RESULT(24, { difference: null, low: null, high: null, significant: false }))).toBe('Not enough data yet: both groups need customers whose 24-hour window has ended.');
  });

  it('says when a journey did worse, and that the interval is too rough when it does not fit the result', () => {
    expect(upliftText(RESULT(72, { difference: -0.05, low: -0.09, high: -0.01, significant: true }))).toBe('The journey did worse: -5.00 points (95% interval -9.00 points to -1.00 points).');
    // 0 of 900 against 2 of 10 held back: clear by the exact test, although the interval includes zero.
    expect(upliftText(RESULT(72, { difference: -0.2, low: -0.4479, high: 0.0479, significant: true })))
      .toBe('The journey did worse: -20.00 points. How big the difference really is stays uncertain with so little data: the 95% interval (-44.79 points to +4.79 points) is too rough here.');
  });

  it('asks again for the chosen window', async () => {
    show((url) => json(RESULT(Number(new URL(url, 'http://x').searchParams.get('windowHours')))));
    await screen.findByTestId('journey-results');
    fireEvent.change(screen.getByLabelText('Conversion window'), { target: { value: '24' } });
    await waitFor(() => expect(urls.some((u) => u.endsWith('/engage/journeys/j1/analytics?windowHours=24'))).toBe(true));
  });

  it('shows how far each push of a journey for new subscribers came (PX-09)', async () => {
    globalThis.fetch = vi.fn(async () => json({ ...RESULT(72), browsers: { entered: 1204, gone: 2 }, pushes: [{ step: 'welcome', waiting: 1, sent: 1200, received: 900, clicked: 80, notSent: 1 }] })) as typeof fetch;
    render(<QueryClientProvider client={new QueryClient()}><PushJourneyResults journeyId="j1" /></QueryClientProvider>);
    const card = await screen.findByTestId('push-journey-results');
    expect(card).toHaveTextContent('1,204 new subscribers entered. 2 had unsubscribed again before a push.');
    expect(screen.getByText('welcome').closest('tr')).toHaveTextContent('welcome11,200900801');
  });

  it('shows a clear error, not a crash, when results cannot be loaded', async () => {
    show(() => json({ error: 'Journey not found' }, 404));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not found.');
  });
});
