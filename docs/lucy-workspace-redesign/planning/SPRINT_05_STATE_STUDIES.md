# Sprint 05 representative state studies

**Date:** 2026-12-20
**Status:** Labeled prototypes. Synthetic content. Not working product screens.
**Evidence:** [../evidence/sprint-05/](../evidence/sprint-05/)

Each specimen is marked as a prototype. Proposed and later destinations are tagged. They are not presented as live product links. Customers, Journeys, and Campaigns are tagged Current and remain reachable without a Lucy conversation.

## Lucy Home

Evidence: `home-en-1440.png`, `home-tr-1440.png`, `home-en-390.png`, `home-tr-390.png`, `home-en-320.png`, `home-en-1280.png`, `home-en-390-menu.png`.

- Understands immediately: start or resume, unfinished work, one review item, one setup gap.
- Primary action: Start a task.
- Persists: unfinished drafts, in the proposed model. Persistence is not live today.
- Editable: the resumed draft, after opening it.
- Awaiting review: Weekend campaign draft.
- Unavailable: Library, Social, Insights, and Brand Hub are tagged Later.
- Return: Home remains the resume point.

## Composer with business context

Evidence: `composer-en-1440.png`, `composer-tr-390.png`.

- Understands immediately: brand, audience, channel, and that this role can draft and cannot send.
- Primary action: Create draft.
- Persists: the draft, after creation. Not demonstrated as live.
- Editable: the prompt and the later draft.
- Awaiting review: none yet.
- Blocked: Send, with the permission reason.
- Return: back to Lucy Home or the task.

## Conversation beside an email artifact

Evidence: `email-en-1440.png`, `email-en-768.png`, `email-tr-390.png`.

- Understands immediately: the draft subject, audience, channel, and saved version.
- Primary action: Edit draft.
- Persists: saved draft, version 2, in the specimen.
- Editable: the artifact.
- Awaiting review: not yet submitted.
- Unavailable: send is not offered on this state.
- Return: Back to Lucy. At 768px the conversation stacks above the artifact.

## Direct Engagement record

Evidence: `customers-en-1440.png`, `customers-tr-1440.png`, `customers-en-390.png`.

- Understands immediately: customer list, consent, and last activity.
- Primary action: open a customer row. The specimen shows the list, not a live customer panel.
- Persists: the customer record.
- Editable: only with the matching permission. The specimen does not show an edit form.
- Awaiting review: none on this list.
- Unavailable: no Lucy conversation is required.
- Return: Customers stays the direct path. Journeys and Campaigns remain tagged Current.

## Waiting for review

Evidence: `review-en-1440.png`, `review-tr-390.png`.

- Understands immediately: the item is ready for review, and opening it does not send it.
- Primary action: Approve, for a user who may approve. Approval is not send.
- Persists: the reviewed version.
- Editable: decline returns it for change. A material change would require a new review.
- Awaiting review: this item.
- Blocked: Send remains disabled.
- Return: Return to unfinished task.

## Action blocked by permission

Evidence: `blocked-en-1440.png`, `blocked-tr-1440.png`.

- Understands immediately: send is blocked because this role can draft and cannot execute.
- Primary action: Request review.
- Persists: the draft.
- Editable: the draft, if the role may edit.
- Awaiting review: after the request.
- Blocked: Send, with the reason visible.
- Return: Return to unfinished task.

## Model A stress test

- Customers, Journeys, and Campaigns appear under Engagement and are tagged Current.
- An unfinished Lucy task returns from Home.
- Proposed destinations are tagged Proposed. Later destinations are tagged Later.
- On mobile, those destinations are behind Menu. The open-menu specimen shows them with readiness tags.
- Image editing, video editing, inbox, live SMS, pop-ups, and parallel tasks are not designed as working editors here. They remain future capabilities.

## What was not visually verified

Keyboard traversal, screen-reader output, 200% zoom, and reduced-motion rendering were not separately captured. No participant saw these specimens.
