import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getConsentPolicy, publishConsentPolicy, saveConsentDraft,
  type ConsentCategory, type ConsentPolicyVersion, type ConsentPolicyView, type WebsiteInstallation,
} from './websiteApi';
import { Button, ErrorLine, formatTime } from './ui';
import { joinPolicyText, splitPolicyText } from '../../../sdk/src/policyLanguages';

/** Draft and publish flow for one installation's website consent policy. */

const TEXT_MAX = 20_000;

const CATEGORIES = [
  {
    id: 'essential',
    title: 'Essential',
    purpose: 'Keeps an anonymous visitor identifier in this browser. A new visitor can be stored only after Essential is granted. Once Essential is part of the published policy, it is not an optional choice for that storage.',
  },
  {
    id: 'analytics',
    title: 'Analytics',
    purpose: 'Measures how the website is used.',
  },
  {
    id: 'personalization',
    title: 'Personalization',
    purpose: 'Remembers on-site preferences that are not required to store the visitor identifier.',
  },
  {
    id: 'website_marketing',
    title: 'Website marketing',
    purpose: 'Allows marketing on this website for this browser. This is separate from customer consent for email, SMS, calls, or WhatsApp.',
  },
] as const satisfies ReadonlyArray<{ id: ConsentCategory; title: string; purpose: string }>;

const STATUS_LABEL: Record<ConsentPolicyVersion['status'], string> = {
  draft: 'Draft',
  published: 'Published',
  retired: 'Retired',
};

function installationName(label: string | null, origin: string): string {
  return label?.trim() ? label : origin;
}

function ordered(categories: readonly string[]): ConsentCategory[] {
  return CATEGORIES.map((category) => category.id).filter((id) => categories.includes(id));
}

function canon(policyText: string, categories: readonly ConsentCategory[]): string {
  return JSON.stringify({ policyText, categories: ordered(categories) });
}

/** The two languages of the consent bar, in the order the published text keeps them. */
const LANGUAGES = [{ id: 'tr', label: 'Turkish text' }, { id: 'en', label: 'English text' }] as const;
type LanguageTexts = Record<(typeof LANGUAGES)[number]['id'], string>;

/** What the editor holds: one text for everyone, or one per language. Both are saved as one policy text. */
type EditorText = string | LanguageTexts;

function editorTextOf(policyText: string): EditorText {
  const parts = splitPolicyText(policyText);
  return parts?.tr !== undefined && parts.en !== undefined ? { tr: parts.tr, en: parts.en } : policyText;
}

function policyTextOf(value: EditorText): string {
  return typeof value === 'string' ? value : joinPolicyText(value);
}

function draftOf(view: ConsentPolicyView): { policyText: string; categories: ConsentCategory[] } {
  return {
    policyText: view.draft?.policyText ?? '',
    categories: ordered(view.draft?.categories ?? []),
  };
}

function nextVersion(view: ConsentPolicyView): number {
  return view.versions.reduce((max, row) => (typeof row.version === 'number' ? Math.max(max, row.version) : max), 0) + 1;
}

function statusOf(error: unknown): number | undefined {
  return (error as { status?: number } | null)?.status;
}

function Fact({ label, children, testId }: { label: string; children: string; testId?: string }): JSX.Element {
  return (
    <div className="grid grid-cols-1 gap-0.5 border-t border-app-border py-2 sm:grid-cols-[12rem_1fr] sm:gap-3" data-testid={testId}>
      <dt className="text-xs font-medium uppercase tracking-wide text-app-muted">{label}</dt>
      <dd className="text-sm text-app-text">{children}</dd>
    </div>
  );
}

function overviewCopy(view: ConsentPolicyView): { status: string; choice: string } {
  const published = view.published;
  if (published && view.draft) {
    return {
      status: `Version ${published.version} remains published. A newer draft is not live.`,
      choice: `Browsers that stored a different version must choose again for version ${published.version}. Earlier grants are not carried forward. Publishing the draft will require that choice again.`,
    };
  }
  if (published) {
    return {
      status: `Version ${published.version} is published.`,
      choice: `Browsers that stored a different version must choose again for version ${published.version}. Earlier grants are not carried forward.`,
    };
  }
  if (view.draft) {
    return {
      status: 'A draft is saved. No policy is published.',
      choice: 'Publishing will ask browsers to choose. Until then, no consent policy is live.',
    };
  }
  return {
    status: 'No policy published.',
    choice: 'Browsers are not asked to choose until a policy is published.',
  };
}

function PolicyOverview({ view }: { view: ConsentPolicyView }): JSX.Element {
  const copy = overviewCopy(view);
  return (
    <div data-testid="consent-overview" className="mt-4">
      <dl>
        <Fact label="Status" testId="consent-status">{copy.status}</Fact>
        <Fact label="Published version">{view.published?.version != null ? String(view.published.version) : 'None'}</Fact>
        <Fact label="Last publication">{formatTime(view.published?.publishedAt)}</Fact>
        <Fact label="Draft">{view.draft ? 'Saved' : 'None'}</Fact>
        <Fact label="Browser choice">{copy.choice}</Fact>
        <Fact label="Consent subjects" testId="consent-subject-count">The policy API does not include a consent subject count.</Fact>
      </dl>
    </div>
  );
}

function VersionHistory({ view, selectedId, onSelect }: {
  view: ConsentPolicyView;
  selectedId: string | null;
  onSelect: (id: string) => void;
}): JSX.Element {
  const rows = [...(view.draft ? [view.draft] : []), ...view.versions];
  const selected = rows.find((row) => row.id === selectedId) ?? null;
  return (
    <section className="mt-8" data-testid="consent-history" aria-labelledby="consent-history-title">
      <h3 id="consent-history-title" className="text-sm font-semibold uppercase tracking-wide text-app-muted">Version history</h3>
      {rows.length === 0 && <p className="mt-3 text-sm text-app-muted">No versions yet. A saved draft will appear here, and publishing gives it a version number.</p>}
      {rows.length > 0 && (
        <ul className="mt-3 divide-y divide-app-border border-y border-app-border">
          {rows.map((row) => {
            const current = row.status === 'published';
            return (
              <li key={row.id} data-testid={`consent-history-row-${row.version ?? 'draft'}`} data-current={current ? 'true' : 'false'} className={current ? 'border-l-2 border-blue-600 bg-blue-500/5' : ''}>
                <button type="button" onClick={() => onSelect(row.id)} aria-pressed={selectedId === row.id} className="flex w-full flex-wrap items-baseline gap-x-4 gap-y-1 px-3 py-3 text-left text-sm hover:bg-app-muted/10">
                  <span className="font-medium text-app-text">{row.version == null ? 'Working draft' : `Version ${row.version}`}</span>
                  <span className="text-app-text">{STATUS_LABEL[row.status]}</span>
                  <span className="text-app-muted">{row.publishedAt ? formatTime(row.publishedAt) : 'Not published'}</span>
                  {row.retiredAt && <span className="text-app-muted">Retired {formatTime(row.retiredAt)}</span>}
                  {current && <span className="text-blue-700">Current published version</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {selected && selected.status !== 'draft' && (
        <div className="mt-3">
          <p className="text-sm text-app-muted">Version {selected.version} is {STATUS_LABEL[selected.status].toLowerCase()} and cannot be edited.</p>
          <textarea
            readOnly
            value={selected.policyText}
            aria-label={`Policy text for version ${selected.version}`}
            data-testid="consent-version-text"
            className="input-theme mt-2 min-h-32 w-full resize-y text-sm"
          />
          {selected.textHash && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-app-muted">Text hash</summary>
              <p className="mt-1 break-all font-mono text-xs text-app-muted" data-testid="consent-text-hash">{selected.textHash}</p>
            </details>
          )}
        </div>
      )}
      {selected?.status === 'draft' && <p className="mt-3 text-sm text-app-muted">The draft is edited above. This row is not a separate copy.</p>}
    </section>
  );
}

function PolicyTextBox({ id, testId, label, lang, rows, value, invalid, onChange }: {
  id: string;
  testId: string;
  label: string;
  lang?: string;
  rows: number;
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
}): JSX.Element {
  return (
    <label className="mt-4 block text-sm" htmlFor={id}>
      <span className="font-medium text-app-text">{label}</span>
      <textarea
        id={id}
        lang={lang}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={TEXT_MAX}
        rows={rows}
        aria-describedby="consent-char-count"
        aria-invalid={invalid}
        data-testid={testId}
        className={`input-theme mt-1 w-full resize-y text-sm ${rows > 10 ? 'min-h-48' : 'min-h-32'}`}
      />
    </label>
  );
}

/**
 * Edits the working draft for one installation and publishes it through the consent policy endpoint.
 * Published and retired versions stay read-only. The subject count is omitted because the policy response does not include one.
 */
export function ConsentPolicies({ installation, onDirtyChange }: {
  installation: WebsiteInstallation;
  onDirtyChange: (dirty: boolean) => void;
}): JSX.Element {
  const qc = useQueryClient();
  const queryKey = ['engage', 'website', 'consent-policy', installation.id] as const;
  const query = useQuery({ queryKey, queryFn: () => getConsentPolicy(installation.id) });
  const hydrated = useRef(false);
  const [editor, setEditor] = useState<EditorText>('');
  const text = policyTextOf(editor);
  const [categories, setCategories] = useState<ConsentCategory[]>([]);
  const [baseline, setBaseline] = useState(canon('', []));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  function adopt(view: ConsentPolicyView): void {
    const next = draftOf(view);
    setEditor(editorTextOf(next.policyText));
    setCategories(next.categories);
    setBaseline(canon(policyTextOf(editorTextOf(next.policyText)), next.categories));
  }

  useEffect(() => {
    if (!query.data || hydrated.current) return;
    hydrated.current = true;
    adopt(query.data);
  }, [query.data]);

  const dirty = canon(text, categories) !== baseline;
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (!dirty) return undefined;
    const onLeave = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [dirty]);

  const save = useMutation({
    mutationFn: () => saveConsentDraft(installation.id, { policyText: text, categories: ordered(categories) }),
    onMutate: () => setNotice(null),
    onSuccess: (view) => {
      qc.setQueryData(queryKey, view);
      adopt(view);
      setNotice('Draft saved.');
    },
  });

  const publish = useMutation({
    mutationFn: () => publishConsentPolicy(installation.id),
    onMutate: () => setNotice(null),
    onSuccess: (view) => {
      qc.setQueryData(queryKey, view);
      adopt(view);
      setConfirming(false);
      setSelectedId(view.published?.id ?? null);
      const version = view.published?.version;
      const previous = version != null ? view.versions.find((row) => row.version === version - 1 && row.status === 'retired') : undefined;
      setNotice(previous ? `Version ${version} is now published. Version ${previous.version} is retired.` : `Version ${version} is now published.`);
    },
  });

  if (query.isPending) {
    return (
      <div data-testid="consent-policy" aria-busy="true" aria-label="Loading consent policy" className="mt-4 space-y-2">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-10 animate-pulse rounded-md bg-app-muted/20" />)}
      </div>
    );
  }
  if (query.isError || !query.data) {
    return (
      <div data-testid="consent-policy" className="mt-4 space-y-2">
        <ErrorLine error={query.error ?? new Error('Not found')} />
        {statusOf(query.error) !== 403 && <Button onClick={() => void query.refetch()} testId="retry-consent-policy">Try again</Button>}
      </div>
    );
  }

  const view = query.data;
  const name = installationName(installation.label, installation.origin);
  const tooLong = text.length > TEXT_MAX;
  const missing = typeof editor === 'string' ? [] : LANGUAGES.filter((language) => editor[language.id].trim() === '');
  const empty = typeof editor === 'string' ? editor.trim() === '' : missing.length === LANGUAGES.length;
  const publishReason = tooLong
    ? `Policy text must be ${TEXT_MAX.toLocaleString()} characters or fewer.`
    : dirty
      ? 'Save the draft before publishing.'
      : !view.draft
        ? 'Save a draft before publishing.'
        : empty
          ? 'Add policy text before publishing.'
          : missing.length > 0
            ? `Add the ${missing[0].label} before publishing.`
          : categories.length === 0
            ? 'Choose at least one category before publishing.'
            : null;
  const version = nextVersion(view);

  return (
    <div data-testid="consent-policy" className="mt-4">
      <h2 className="text-base font-semibold text-app-text">{name}</h2>
      <p className="mt-1 text-sm text-app-muted">{installation.origin}</p>
      <p className="mt-2 max-w-3xl text-sm text-app-text">This is the consent policy for this installation. The text below is what visitors can be shown. It is not generated, and saving it is not a legal review.</p>
      <PolicyOverview view={view} />
      {notice && <p role="status" data-testid={notice.startsWith('Draft saved') ? 'consent-saved' : 'consent-published'} className="mt-4 text-sm text-emerald-700">{notice}</p>}

      <div data-testid="consent-layout" className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
        <section aria-labelledby="consent-editor-title">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="consent-editor-title" className="text-sm font-semibold uppercase tracking-wide text-app-muted">Draft</h3>
            {dirty && <p role="status" data-testid="consent-unsaved" className="text-sm text-amber-800">Unsaved changes</p>}
          </div>
          <p className="mt-2 text-sm text-app-muted">{view.draft ? 'Only this draft can be edited. Published and retired versions stay as they were.' : 'Nothing is saved for this installation yet. Write the policy, then create the draft.'}</p>
          <label className="mt-4 flex gap-3 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={typeof editor !== 'string'}
              onChange={() => {
                // Going back to one text keeps every word, one language after the other.
                setEditor(typeof editor === 'string' ? { tr: '', en: editor } : [editor.tr, editor.en].map((part) => part.trim()).filter(Boolean).join('\n\n'));
                setNotice(null);
              }}
              data-testid="consent-per-language"
            />
            <span>
              <span className="font-medium text-app-text">Write a Turkish and an English text</span>
              <span className="mt-1 block text-app-muted">Visitors read the one in the language of the consent bar. Both are published together as one version.</span>
            </span>
          </label>
          {typeof editor === 'string' ? (
            <PolicyTextBox id="consent-policy-text" testId="consent-text" label="Policy text" rows={12} value={editor} invalid={tooLong} onChange={(value) => { setEditor(value); setNotice(null); }} />
          ) : LANGUAGES.map((language) => (
            <PolicyTextBox
              key={language.id}
              id={`consent-policy-text-${language.id}`}
              testId={`consent-text-${language.id}`}
              label={language.label}
              lang={language.id}
              rows={7}
              value={editor[language.id]}
              invalid={tooLong}
              onChange={(value) => { setEditor({ ...editor, [language.id]: value }); setNotice(null); }}
            />
          ))}
          <p id="consent-char-count" data-testid="consent-char-count" className="mt-1 text-xs text-app-muted">{text.length.toLocaleString()} / {TEXT_MAX.toLocaleString()}</p>
          {empty && <p className="mt-2 text-sm text-app-muted" data-testid="consent-text-empty">Add the policy text visitors will read before publishing.</p>}
          {tooLong && <p role="alert" data-testid="consent-text-error" className="mt-2 text-sm text-red-600">Policy text must be {TEXT_MAX.toLocaleString()} characters or fewer.</p>}
          {!view.draft && view.published && (
            <div className="mt-3">
              <Button onClick={() => { setEditor(editorTextOf(view.published?.policyText ?? '')); setCategories(ordered(view.published?.categories ?? [])); setNotice(null); }} testId="consent-copy-published">
                Start a draft from the published version
              </Button>
            </div>
          )}

          <fieldset className="mt-5 space-y-3">
            <legend className="text-sm font-medium text-app-text">Categories</legend>
            {CATEGORIES.map((category) => {
              const enabled = categories.includes(category.id);
              return (
                <label key={category.id} className="flex gap-3 rounded-md border border-app-border p-3 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={enabled}
                    onChange={() => {
                      setCategories((current) => ordered(current.includes(category.id) ? current.filter((id) => id !== category.id) : [...current, category.id]));
                      setNotice(null);
                    }}
                    data-testid={`consent-category-${category.id}`}
                  />
                  <span>
                    <span className="font-medium text-app-text">{category.title}</span>
                    <span className="mt-1 block text-app-muted">{category.purpose}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>
          {!categories.includes('essential') && (
            <p className="mt-3 text-sm text-amber-800" data-testid="consent-essential-note">This draft does not include Essential. A published policy without Essential cannot authorize a new website visitor.</p>
          )}
          {categories.length === 0 && <p className="mt-3 text-sm text-app-muted" data-testid="consent-categories-empty">Choose at least one category before publishing.</p>}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button kind="primary" onClick={() => save.mutate()} disabled={!dirty || tooLong || save.isPending || publish.isPending} testId="consent-save">
              {save.isPending ? 'Saving…' : view.draft ? 'Save draft' : 'Create draft'}
            </Button>
            <ErrorLine error={save.error} />
          </div>
        </section>

        <section aria-labelledby="consent-preview-title">
          <h3 id="consent-preview-title" className="text-sm font-semibold uppercase tracking-wide text-app-muted">Visitor preview</h3>
          <p className="mt-2 text-sm text-app-muted">A plain reading of the draft text. This is not the public banner.</p>
          <div data-testid="consent-preview" className="mt-3 min-h-48 whitespace-pre-wrap rounded-md border border-app-border p-4 text-sm text-app-text">
            {empty && <span className="text-app-muted">Policy text will appear here.</span>}
            {!empty && typeof editor === 'string' && editor}
            {!empty && typeof editor !== 'string' && LANGUAGES.map((language) => (
              <div key={language.id} className="mb-3 last:mb-0">
                <p className="text-xs font-medium text-app-muted">{language.label}</p>
                <p lang={language.id}>{editor[language.id]}</p>
              </div>
            ))}
          </div>
          <ul className="mt-3 space-y-1 text-sm text-app-text">
            {CATEGORIES.filter((category) => categories.includes(category.id)).map((category) => <li key={category.id}>{category.title}</li>)}
            {categories.length === 0 && <li className="text-app-muted">No categories selected.</li>}
          </ul>
        </section>
      </div>

      <div className="mt-6 max-w-3xl">
        {publishReason && <p className="text-sm text-app-muted" data-testid="consent-publish-reason">{publishReason}</p>}
        {!confirming && (
          <div className="mt-3">
            <Button kind="primary" onClick={() => { setConfirming(true); publish.reset(); }} disabled={Boolean(publishReason) || publish.isPending} testId="consent-publish">Publish policy</Button>
          </div>
        )}
        {confirming && (
          <div role="dialog" aria-modal="true" aria-labelledby="consent-publish-title" data-testid="consent-publish-dialog" className="mt-3 space-y-3 rounded-md border border-amber-500/40 bg-amber-500/5 p-4">
            <p id="consent-publish-title" className="text-sm font-medium text-app-text">Publish this consent policy?</p>
            <p className="text-sm text-app-text">{name} · {installation.origin}</p>
            <p className="text-sm text-app-text">This will be published as version {version}.</p>
            <ul id="consent-publish-effects" className="list-disc space-y-1 pl-5 text-sm text-app-text">
              <li>This publishes a new immutable policy version.</li>
              <li>{view.published ? `Version ${view.published.version} becomes retired.` : 'There is no published version to retire.'}</li>
              <li>Existing browsers must make their consent choices again.</li>
              <li>Previous grants are not carried forward to the new version.</li>
              <li>Visitor issuance will require a valid receipt for the newly published policy.</li>
              <li>Production visitor issuance is controlled separately by the server-side feature flag. Publishing does not turn it on.</li>
            </ul>
            <ErrorLine error={publish.error} />
            <div className="flex flex-wrap gap-2">
              <Button kind="primary" autoFocus describedBy="consent-publish-effects" onClick={() => publish.mutate()} disabled={publish.isPending} testId="consent-confirm-publish">
                {publish.isPending ? 'Publishing…' : `Publish version ${version}`}
              </Button>
              <Button onClick={() => { if (!publish.isPending) setConfirming(false); }} disabled={publish.isPending} testId="consent-publish-cancel">Cancel</Button>
            </div>
          </div>
        )}
      </div>

      <VersionHistory view={view} selectedId={selectedId} onSelect={setSelectedId} />
    </div>
  );
}
