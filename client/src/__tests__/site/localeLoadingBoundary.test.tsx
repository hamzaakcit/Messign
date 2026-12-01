import { act, cleanup, fireEvent, render as renderWithoutRouter, screen, type RenderResult } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CatalogLoadError, readCatalog } from '@/site/i18n/catalogs';
import { PublicLocaleBoundary } from '@/site/i18n/LocaleLoading';
import { LOCALE_REGISTRY, type LocaleEntry } from '@/site/i18n/locales';
import { STATUS_COPY } from '@/site/i18n/statusCopy';

/**
 * The boundary around a published locale's page: a status in that language while its catalog loads, an alert with a retry
 * when it cannot load, and no automatic loop. The Turkish chunk is held behind a gate in one test, so a slow request can be
 * overtaken by a newer language, as it would be on a slow connection.
 */
const gate = vi.hoisted(() => ({ open: Promise.resolve() as Promise<void> }));
vi.mock('@/site/i18n/messages/tr', async () => {
  await gate.open;
  return await vi.importActual<typeof import('@/site/i18n/messages/tr')>('@/site/i18n/messages/tr');
});

/** The language selector inside the status view needs a router, as it does on the site. */
function render(ui: JSX.Element): RenderResult & { rerender: (next: JSX.Element) => void } {
  const result = renderWithoutRouter(<MemoryRouter>{ui}</MemoryRouter>);
  return {
    ...result,
    rerender: (next: JSX.Element) => result.rerender(<MemoryRouter>{next}</MemoryRouter>),
  };
}

const entry = (id: string): LocaleEntry => LOCALE_REGISTRY.find((item) => item.id === id)!;
const TITLE = {
  tr: 'Müşteri mesajları, gönderilmeden önce onaylanır.',
  ar: 'رسائل العملاء، تُعتمد قبل تشغيلها.',
  es: 'Mensajes a clientes, aprobados antes de ejecutarse.',
} as const;

/** A page that reads its catalog, as every public page does. */
function Page({ id }: { id: string }): JSX.Element {
  const catalog = readCatalog(entry(id));
  return <h1>{catalog.home.hero.title}</h1>;
}

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('lang');
  document.documentElement.removeAttribute('dir');
});

describe('PublicLocaleBoundary', () => {
  it('while the Arabic catalog loads, shows the status in Arabic, with lang and dir set before any text is shown', async () => {
    render(
      <PublicLocaleBoundary entry={entry('ar')}>
        <Page id="ar" />
      </PublicLocaleBoundary>,
    );
    expect(screen.getByRole('status')).toHaveTextContent(STATUS_COPY.ar!.loading);
    // The language choice stays available while the catalog loads, labelled in the same language.
    expect(screen.getByRole('combobox', { name: STATUS_COPY.ar!.language })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(screen.queryByText(STATUS_COPY.en!.loading)).toBeNull();
    expect(await screen.findByRole('heading', { name: TITLE.ar })).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('a catalog that cannot load shows an alert in that language, with a retry, and never English page copy', () => {
    render(
      <PublicLocaleBoundary entry={entry('tr')}>
        <Failing id="tr" />
      </PublicLocaleBoundary>,
    );
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(STATUS_COPY.tr!.failedTitle);
    expect(alert).toHaveTextContent(STATUS_COPY.tr!.failedText);
    expect(screen.getByRole('button', { name: STATUS_COPY.tr!.retry })).toBeInTheDocument();
    expect(screen.queryByText(STATUS_COPY.en!.failedTitle)).toBeNull();
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('"Try again" hands over to the shell, which asks the browser for the page again', () => {
    // A browser that has cached a failed module import would fail the same import again in place, so the retry loads the page.
    const onRetry = vi.fn();
    render(
      <PublicLocaleBoundary entry={entry('tr')} onRetry={onRetry}>
        <Failing id="tr" />
      </PublicLocaleBoundary>,
    );
    fireEvent.click(screen.getByRole('button', { name: STATUS_COPY.tr!.retry }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('a failure is shown once and does not loop: the page is not tried again without the visitor asking', async () => {
    let attempts = 0;
    function Failing2(): JSX.Element {
      attempts += 1;
      throw new CatalogLoadError('tr', new Error('network'));
    }
    render(
      <PublicLocaleBoundary entry={entry('tr')}>
        <Failing2 />
      </PublicLocaleBoundary>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    const afterFailure = attempts;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });
    // Nothing re-renders the page on its own: the count does not move while the alert waits for the visitor.
    expect(attempts).toBe(afterFailure);
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('an error that is not a loading failure is not described as one, and goes to the outer boundary', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    function Broken(): JSX.Element {
      throw new Error('boom');
    }
    expect(() =>
      render(
        <PublicLocaleBoundary entry={entry('tr')}>
          <Broken />
        </PublicLocaleBoundary>,
      ),
    ).toThrow('boom');
    expect(screen.queryByRole('alert')).toBeNull();
    spy.mockRestore();
  });

  it('moving to another language starts with a fresh boundary, so a failure does not carry over', async () => {
    const { rerender } = render(
      <PublicLocaleBoundary entry={entry('tr')}>
        <Failing id="tr" />
      </PublicLocaleBoundary>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    rerender(
      <PublicLocaleBoundary entry={entry('es')}>
        <Page id="es" />
      </PublicLocaleBoundary>,
    );
    expect(await screen.findByRole('heading', { name: TITLE.es })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a slower earlier request cannot replace a newer language: the page shows the newest one, and stays on it', async () => {
    let release!: () => void;
    gate.open = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { rerender } = render(
      <PublicLocaleBoundary entry={entry('tr')}>
        <Page id="tr" />
      </PublicLocaleBoundary>,
    );
    expect(screen.getByRole('status')).toHaveTextContent(STATUS_COPY.tr!.loading);

    rerender(
      <PublicLocaleBoundary entry={entry('es')}>
        <Page id="es" />
      </PublicLocaleBoundary>,
    );
    expect(await screen.findByRole('heading', { name: TITLE.es })).toBeInTheDocument();

    await act(async () => {
      release();
      await new Promise((resolve) => setTimeout(resolve, 40));
    });
    expect(screen.getByRole('heading', { name: TITLE.es })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: TITLE.tr })).toBeNull();
    // This bare boundary has no locale provider, so lang is not asserted here. It must never be set to the older language.
    expect(document.documentElement.lang).not.toBe('tr');
  });
});

/** A page whose catalog cannot load: it throws the failure the way a read of a failed catalog does. */
function Failing({ id }: { id: string }): JSX.Element {
  throw new CatalogLoadError(id, new Error('network'));
}
