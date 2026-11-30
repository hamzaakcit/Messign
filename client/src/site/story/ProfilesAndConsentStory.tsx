import { useId, useRef, useState, type KeyboardEvent } from 'react';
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

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'profile', label: 'Profile' },
  { id: 'consent', label: 'Consent history' },
];

/** Illustrative consent entries, newest first. Each is a ledger row, not an edit to an earlier one. */
const CONSENT_LEDGER: Array<{ status: 'Granted' | 'Revoked'; source: string; note: string }> = [
  {
    status: 'Revoked',
    source: 'Unsubscribe link',
    note: 'Recorded as a new entry. No evidence is needed to withdraw consent.',
  },
  {
    status: 'Granted',
    source: 'Web form',
    note: 'A grant from a web form records its evidence: the policy version, the time, and the IP address or channel.',
  },
];

export function ProfilesAndConsentStory(): JSX.Element {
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
            <Kicker>What a team organizes</Kicker>
            <h2 id="profiles-heading" className="story-heading">
              One profile per customer, with its history kept.
            </h2>
            <p className="story-copy">
              Each customer has one profile. A profile keeps one active email address and one active phone number. When an
              address or number changes, the earlier value stays in the history, so the customer can still be matched.
            </p>
            <p className="story-copy">Profiles are added by CSV import or through the API.</p>
          </div>

          <div className="story-surface">
            <p className="story-label">Illustrative preview · example data</p>
            <div role="tablist" aria-label="Customer context" className="story-tabs">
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
              <p className="story-panel__title">Example customer</p>
              <p className="story-note">A generic example, not a real customer.</p>
              <dl className="story-facts">
                <div>
                  <dt>External ID</dt>
                  <dd>customer-1001</dd>
                </div>
                <div>
                  <dt>Email (one active address)</dt>
                  <dd>reader@example.com</dd>
                </div>
                <div>
                  <dt>Earlier addresses</dt>
                  <dd>One, kept as history</dd>
                </div>
                <div>
                  <dt>Marketing consent, email</dt>
                  <dd>Revoked, from the newest consent entry</dd>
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
              <p className="story-panel__title">Consent history, email, marketing</p>
              <ol className="story-ledger">
                {CONSENT_LEDGER.map((entry) => (
                  <li key={`${entry.status}-${entry.source}`} className="story-ledger__row">
                    <p className="story-ledger__head">
                      <span data-state={entry.status === 'Granted' ? 'granted' : 'revoked'} className="story-chip">
                        {entry.status}
                      </span>
                      <span>Source: {entry.source}</span>
                    </p>
                    <p className="story-note">{entry.note}</p>
                  </li>
                ))}
              </ol>
              <p className="story-note">The current state is the newest entry. Earlier entries are not edited or removed.</p>
            </div>
          </div>
        </SiteContainer>
      </section>

      <section id="consent" aria-labelledby="consent-heading" className="story-band story-band--mist">
        <SiteContainer className="story-consent">
          <div>
            <Kicker>Consent and customer history</Kicker>
            <h2 id="consent-heading" className="story-heading">
              Consent is recorded as a history, not overwritten.
            </h2>
          </div>
          <div className="story-consent__body">
            <p className="story-copy">
              Consent is recorded for each channel and purpose, with its source, its time and its evidence. A grant that did not
              come through IYS needs evidence. A withdrawal is recorded as well, and needs none.
            </p>
            <p className="story-copy">
              Every change stays in the customer’s history, so a team can see when and how consent was given or withdrawn.
            </p>
            <ul className="story-sources" aria-label="Consent sources the product records">
              <li>IYS</li>
              <li>Web form</li>
              <li>Import</li>
              <li>API</li>
              <li>Unsubscribe link</li>
              <li>STOP keyword</li>
            </ul>
          </div>
        </SiteContainer>
      </section>
    </>
  );
}
