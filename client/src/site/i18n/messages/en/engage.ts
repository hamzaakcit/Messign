/**
 * Engage page copy and its interactive stories. Each block is named for the section it serves.
 * Verified-behaviour wording is kept exactly as published: an allow, a block, a deferral, a hold, a provider acceptance and
 * a later delivery report are separate facts, and no translation may merge them.
 */
export const engage = {
  meta: {
    title: 'Messign Engage: profiles, consent, journeys and approval',
    description:
      'Customer profiles, consent history, segments, templates, journeys, approval, and the send decision that checks messages before they are sent.',
  },
  hero: {
    kicker: 'Messign Engage',
    title: 'From context to a controlled send.',
    lede: 'Teams work with customer context and consent. Journeys need an administrator’s approval before they can activate. A marketing message is checked when it is dispatched, and a blocked or deferred decision records its reason.',
    developer: 'Developer overview',
    howItWorks: 'How a team works',
  },
  heroStage: {
    label: 'Illustrative preview · example data',
    profile: {
      title: 'Customer profile',
      value: 'Example customer',
      externalId: 'External ID',
      externalIdValue: 'customer-1001',
      consentLabel: 'Marketing consent, email:',
      consentValue: 'Not recorded',
    },
    journey: {
      title: 'Journey: Follow-up message',
      approved: 'Approved',
      approvedBy: 'by an administrator',
      active: 'Active',
      messageStep: 'Message step: email, queued',
    },
    decision: {
      title: 'Send decision, at dispatch',
      blocked: 'Blocked',
      reason: 'Marketing consent is required before this message can be sent.',
    },
    caption:
      'The order is approval, then activation, then the send decision at dispatch. The three cards describe the same example customer.',
  },
  profiles: {
    kicker: 'What a team organizes',
    title: 'One profile per customer, with its history kept.',
    text1:
      'Each customer has one profile. A profile keeps one active email address and one active phone number. When an address or number changes, the earlier value stays in the history, so the customer can still be matched.',
    text2: 'Profiles are added by CSV import or through the API.',
    label: 'Illustrative preview · example data',
    tablist: 'Customer context',
    tabs: {
      profile: 'Profile',
      consent: 'Consent history',
    },
    profilePanel: {
      title: 'Example customer',
      note: 'A generic example, not a real customer.',
      facts: {
        externalId: 'External ID',
        externalIdValue: 'customer-1001',
        email: 'Email (one active address)',
        emailValue: 'reader@example.com',
        earlier: 'Earlier addresses',
        earlierValue: 'One, kept as history',
        consent: 'Marketing consent, email',
        consentValue: 'Revoked, from the newest consent entry',
      },
    },
    consentPanel: {
      title: 'Consent history, email, marketing',
      sourceLabel: 'Source: {source}',
      statuses: {
        granted: 'Granted',
        revoked: 'Revoked',
      },
      ledger: {
        revoked: {
          source: 'Unsubscribe link',
          note: 'Recorded as a new entry. No evidence is needed to withdraw consent.',
        },
        granted: {
          source: 'Web form',
          note: 'A grant from a web form records its evidence: the policy version, the time, and the IP address or channel.',
        },
      },
      current: 'The current state is the newest entry. Earlier entries are not edited or removed.',
    },
  },
  consent: {
    kicker: 'Consent and customer history',
    title: 'Consent is recorded as a history, not overwritten.',
    text1:
      'Consent is recorded for each channel and purpose, with its source, its time and its evidence. A grant that did not come through IYS needs evidence. A withdrawal is recorded as well, and needs none.',
    text2: 'Every change stays in the customer’s history, so a team can see when and how consent was given or withdrawn.',
    sourcesLabel: 'Consent sources the product records',
    sources: ['IYS', 'Web form', 'Import', 'API', 'Unsubscribe link', 'STOP keyword'],
  },
  segments: {
    kicker: 'Segments',
    title: 'A segment decides who a journey reaches.',
    text1:
      'A segment is a rule over customer attributes, order history, consent and contact details. A team can preview how many customers match before it publishes a version of the segment.',
    text2: 'A scheduled segment run adds each matching customer to a journey once per run.',
    exampleLabel: 'Example rule · illustrative',
    rule: 'Customers with at least one order in the last 30 days, and email consent granted.',
    note: 'The preview counts the matching customers before a version is published. A customer who has been erased is never in a segment.',
  },
  templates: {
    kicker: 'Templates',
    title: 'A template fills in its variables, or it does not send.',
    text1:
      'Email templates use variables. A variable with no value stops the render, so no message goes out with a blank field.',
    text2:
      'Marketing email must include a one-click unsubscribe link. Without it, the send decision refuses the message.',
    exampleLabel: 'Example template · illustrative',
    note: 'With a value for first_name, the subject fills in. Without one, the default is used.',
  },
  journeys: {
    kicker: 'Build the journey',
    title: 'A journey is a sequence of steps, each with one job.',
    text: 'A journey has versions. A version has a trigger, its steps, and an optional holdout group. Select a step to see what it does.',
    label: 'Illustrative sequence · example data',
    stepsLabel: 'Journey steps',
    note: 'One illustrated path, read in order. Branches, waits for events and holdout groups are not shown in this sequence.',
    steps: {
      trigger: {
        label: 'Trigger',
        example: 'Example: an order-placed event',
        purpose: 'Decides which customers start the journey.',
        behaviour: [
          'The trigger is an event, an API call, a date attribute, or a segment.',
          'A customer who is already in the journey is not enrolled again. Re-entry is off unless the journey allows it.',
          'A segment trigger enrolls each matching customer once per scheduled run.',
        ],
      },
      wait: {
        label: 'Wait',
        example: 'Example: wait 60 minutes',
        purpose: 'Pauses the customer’s run before the next step.',
        behaviour: [
          'A fixed wait is at least one minute.',
          'A wait for an event ends when the event arrives, or when its timeout passes. Then the journey continues or exits, as configured.',
        ],
      },
      message: {
        label: 'Message',
        example: 'Example: an email from a template',
        purpose: 'Creates a message for the customer, from an approved template.',
        behaviour: [
          'Creating the message does not send it. The message is queued, and the send gate decides at dispatch.',
          'The step uses the business’s one active account for that channel. With none, or with more than one, the step fails instead of guessing.',
          'A customer in the holdout group has this step recorded as held out, and no message is created.',
        ],
      },
      exit: {
        label: 'Exit',
        example: 'Example: the run ends',
        purpose: 'Ends the customer’s run in this journey.',
        behaviour: ['The customer’s run ends here. A later trigger can start the journey again only if re-entry is allowed.'],
      },
    },
  },
  approval: {
    kicker: 'Approval before activation',
    title: 'Nothing runs until an administrator has approved and activated it.',
    text: 'A journey version must be approved before it can be activated. The approval and the activation are recorded with who did them and when. An active journey can be deactivated at any time.',
    timelineLabel: 'From draft to send decision',
    moments: {
      draft: { title: 'Draft version', text: 'A team builds the version. A draft runs no steps.' },
      approval: { title: 'Approval', text: 'An administrator approves the version. The approver and the time are recorded.' },
      activation: { title: 'Activation', text: 'The version becomes active. Activation is refused while the version is still a draft.' },
      dispatch: { title: 'Message dispatch', text: 'A queued message reaches the send gate before any send.', note: 'Creating a message does not send it.' },
      decision: { title: 'Send decision', text: 'The gate records the outcome for this message.', outcome: ': {decision}' },
    },
    note: 'For this journey version, nothing runs before activation, so its message steps have no decisions yet. Other journeys and messages have their own decisions.',
  },
  decisions: {
    kicker: 'Send decision',
    title: 'A marketing message is sent only after a send decision allows it.',
    text: 'Choose an outcome to see what the gate records for one example message.',
    label: 'Illustrative preview · example data',
    groupLabel: 'Outcome to inspect',
    codeLabel: 'Code: {code}',
    reasonsHeading: 'Reasons recorded',
    noReasons: 'No reasons are listed. The decision carries the code allowed and an empty reasons list.',
    messageLabel: 'Message:',
    inspectHeading: 'What the team can inspect afterwards',
    consentInForce: 'Consent in force at the decision: {consent}',
    checksHeading: 'What the send decision checks',
    checks: [
      'Before a message is sent, the send decision checks suppression and the budget cap.',
      'Before a marketing message is sent, it also checks the customer’s consent, quiet hours and the frequency cap.',
      'For live sending, it also checks the readiness items.',
      'A message that fails a check is blocked. Quiet hours and the WhatsApp 24-hour recipient limit can make it wait instead.',
      'The customer’s trail records each decision, with reasons for any block or wait. A business can switch its sending off at any time.',
    ],
    hold: 'While sending is switched off, nothing is dispatched and no decision row is written. That is a hold, not a decision.',
    outcomes: {
      blocked: {
        button: 'Blocked: no marketing consent',
        decision: 'Blocked',
        code: 'no_consent',
        reasons: ['Consent: no marketing consent is recorded for this customer and channel.'],
        messageStatus: 'Blocked. The message is not sent.',
        consent: 'None recorded',
        trail: [
          'Decision: deny, code no_consent, with its reason listed',
          'Message event: blocked, with the same code',
          'Message step: the message was created as queued before the check ran',
        ],
      },
      defer: {
        button: 'Made to wait: quiet hours',
        decision: 'Made to wait',
        code: 'quiet_hours',
        reasons: ['Quiet hours: the business’s quiet hours are running, in its time zone.'],
        retry: 'Retry time: the end of quiet hours, recorded with the decision.',
        messageStatus: 'Still queued. It is checked again at the retry time.',
        consent: 'Granted (example entry)',
        trail: [
          'Decision: defer, code quiet_hours, with the retry time recorded',
          'Message: still queued. No message event is written for a wait',
          'Message step: the message was created as queued',
        ],
      },
      allow: {
        button: 'Allowed: every check passes',
        decision: 'Allowed',
        code: 'allowed',
        messageStatus: 'Allowed to send. The send is attempted next, and its outcome is recorded separately.',
        note: 'An allowed decision is not proof that the provider accepted the message, or that it was delivered.',
        consent: 'Granted (example entry)',
        trail: [
          'Decision: allow, code allowed, with an empty reasons list',
          'Send attempt: recorded as sent only if the provider accepts. Otherwise a retry or a failure is recorded',
          'Delivery report: a separate provider report, if one arrives later',
        ],
      },
    },
  },
  email: {
    kicker: 'Email',
    title: 'Email goes out from the business’s own account, with a one-click unsubscribe.',
    flowLabel: 'How a marketing email moves through Engage',
    steps: {
      account: { title: 'Account', text: 'The business connects its email account. Email is sent from that account.' },
      template: { title: 'Template', text: 'A marketing email carries a one-click unsubscribe link.' },
      decision: {
        title: 'Send decision',
        text: 'A marketing email without the link is refused. Live sending also checks the readiness items recorded for the business.',
      },
      feedback: {
        title: 'Feedback',
        text: 'Bounce and complaint reports arrive on a signed webhook. An address is suppressed when a report says so.',
      },
    },
    note: 'Live sending needs readiness items recorded for the business. This page does not claim that live sending is available.',
  },
  closing: {
    kicker: 'Next',
    title: 'Read the developer overview, or log in to your workspace.',
    navLabel: 'Next steps',
    developer: 'Developer overview',
    login: 'Log in to your workspace',
    howItWorks: 'How a team works',
  },
};
