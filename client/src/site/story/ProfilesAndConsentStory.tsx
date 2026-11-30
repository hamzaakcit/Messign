import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { useCatalog } from '../i18n/LocaleContext';
import { format } from '../i18n/format';
import { Kicker, SiteContainer } from '../ui';

/**
 * Profiles and consent, as one composition with two anchors: #profiles (the profile) and #consent (the consent history).
 *
 * Question it answers: what does a profile hold, and what consent is on record for it?
 * Default: the Profile view. The example customer is generic; nothing here reads or edits customer data.
 *
 * Verified behaviour it illustrates (repository evidence):
 * - One active email address and one active phone number per profile; a replaced value stays as history
 *   (server/src/engage/profiles.ts: identifiers are deactivated, not deleted; the earlier value remains a row).
 * - Consent is recorded per channel and purpose in an append-only ledger with status granted or revoked, a source and
 *   evidence (server/src/migrations/113_engage_profiles.sql: engage.consents; consent_state follows the newest entry).
 * - A grant that did not come through IYS must carry evidence; a withdrawal (revoked) needs none
 *   (migration 113: CHECK (status = 'revoked' OR source = 'iys' OR evidence <> '{}')).
 */

type TabId = 'profile' | 'consent';

const TAB_IDS: readonly TabId[] = ['profile', 'consent'];

/** Illustrative consent entries, newest first. Each is a ledger row, not an edit to an earlier one. */
const LEDGER_IDS = ['revoked', 'granted'] as const;

export function ProfilesAndConsentStory(): JSX.Element {
  const copy = useCatalog().engage.profiles;
  const consent = useCatalog().engage.consent;
  const TABS = TAB_IDS.map((id) => ({ id, label: copy.tabs[id] }));
  const [selected, setSelected] = useState<TabId>('profile');
  const baseId = useId();
  const tabRefs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});

  const select = (id: TabId, moveFocus: boolean): void => {
    setSelected(id);
    if (moveFocus) tabRefs.current[id]?.focus();
  };

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    let next: number | null = null;
    if (event.key === 'ArrowRight') next = (index + 1) % TABS.length;
    if (event.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = TABS.length - 1;
    if (next === null) return;
    event.preventDefault();
    select(TABS[next]!.id, true);
  };

  return (
    <>
      <section id="profiles" aria-labelledby="profiles-heading" className="story-band story-band--paper">
        <SiteContainer className="story-split">
          <div className="story-split__text">
            <Kicker>{copy.kicker}</Kicker>
            <h2 id="profiles-heading" className="story-heading">
              {copy.title}
            </h2>
            <p className="story-copy">{copy.text1}</p>
            <p className="story-copy">{copy.text2}</p>
          </div>

          <div className="story-surface">
            <p className="story-label">{copy.label}</p>
            <div role="tablist" aria-label={copy.tablist} className="story-tabs">
              {TABS.map((tab, index) => {
                const isSelected = tab.id === selected;
                return (
                  <button
                    key={tab.id}
                    ref={(element) => {
                      tabRefs.current[tab.id] = element;
                    }}
                    type="button"
                    role="tab"
                    id={`${baseId}-tab-${tab.id}`}
                    aria-selected={isSelected}
                    aria-controls={`${baseId}-panel-${tab.id}`}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => select(tab.id, false)}
                    onKeyDown={(event) => onTabKey(event, index)}
                    className="story-tab"
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div
              role="tabpanel"
              id={`${baseId}-panel-profile`}
              aria-labelledby={`${baseId}-tab-profile`}
              hidden={selected !== 'profile'}
              tabIndex={0}
              className="story-panel"
            >
              <p className="story-panel__title">{copy.profilePanel.title}</p>
              <p className="story-note">{copy.profilePanel.note}</p>
              <dl className="story-facts">
                <div>
                  <dt>{copy.profilePanel.facts.externalId}</dt>
                  <dd>{copy.profilePanel.facts.externalIdValue}</dd>
                </div>
                <div>
                  <dt>{copy.profilePanel.facts.email}</dt>
                  <dd>{copy.profilePanel.facts.emailValue}</dd>
                </div>
                <div>
                  <dt>{copy.profilePanel.facts.earlier}</dt>
                  <dd>{copy.profilePanel.facts.earlierValue}</dd>
                </div>
                <div>
                  <dt>{copy.profilePanel.facts.consent}</dt>
                  <dd>{copy.profilePanel.facts.consentValue}</dd>
                </div>
              </dl>
            </div>

            <div
              role="tabpanel"
              id={`${baseId}-panel-consent`}
              aria-labelledby={`${baseId}-tab-consent`}
              hidden={selected !== 'consent'}
              tabIndex={0}
              className="story-panel"
            >
              <p className="story-panel__title">{copy.consentPanel.title}</p>
              <ol className="story-ledger">
                {LEDGER_IDS.map((id) => {
                  const entry = copy.consentPanel.ledger[id];
                  return (
                    <li key={id} className="story-ledger__row">
                      <p className="story-ledger__head">
                        <span data-state={id} className="story-chip">
                          {copy.consentPanel.statuses[id]}
                        </span>
                        <span>{format(copy.consentPanel.sourceLabel, { source: entry.source })}</span>
                      </p>
                      <p className="story-note">{entry.note}</p>
                    </li>
                  );
                })}
              </ol>
              <p className="story-note">{copy.consentPanel.current}</p>
            </div>
          </div>
        </SiteContainer>
      </section>

      <section id="consent" aria-labelledby="consent-heading" className="story-band story-band--mist">
        <SiteContainer className="story-consent">
          <div>
            <Kicker>{consent.kicker}</Kicker>
            <h2 id="consent-heading" className="story-heading">
              {consent.title}
            </h2>
          </div>
          <div className="story-consent__body">
            <p className="story-copy">{consent.text1}</p>
            <p className="story-copy">{consent.text2}</p>
            <ul className="story-sources" aria-label={consent.sourcesLabel}>
              {consent.sources.map((source) => (
                <li key={source}>{source}</li>
              ))}
            </ul>
          </div>
        </SiteContainer>
      </section>
    </>
  );
}
