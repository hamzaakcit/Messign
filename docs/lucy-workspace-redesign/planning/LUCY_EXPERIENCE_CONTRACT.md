# Lucy experience contract

**Sprint:** 00D
**Status:** Target behavior. Not a screen design. Unavailable or unverified functionality must not be presented as operational.

## Required behaviors

Lucy supports conversation-first interaction, direct access to visual tools, context-aware workspace transitions, natural-language editing, professional manual editing, inline interactive components, fullscreen editors, split-view editors where width allows, contextual suggestions, minimal clarification, parallel tasks, and durable recovery.

## When Lucy should act

| Situation | Lucy behavior |
|---|---|
| The answer is a read of permitted data | Answer directly and name the source limits |
| A required fact is missing and cannot be inferred safely | Ask one clarification question |
| Several valid creative directions exist | Present selectable options |
| The user asks to create or change work | Generate or modify a durable draft |
| The draft needs professional editing | Open the matching editor, fullscreen when the editor needs width |
| The user asks how something performed | Open the analytics workspace or answer from stored metrics |
| The next step has an external effect | Request approval |
| The user asks for a future action | Schedule only after approval rules are met |
| The user has permission, approval, and execution controls | Execute the authorized action and show the result |
| The capability is missing, blocked, or unverified | Say it is unavailable and offer the nearest safe draft or operational interface |

## Editing

Natural-language edit and manual edit produce the same kind of artifact version. Fullscreen is the default for Unlayer and timeline editing. Split view is allowed only when the editor remains usable.

## Execution

Generating a draft is not approval, schedule, publish, or send. Lucy must not present a blocked channel as ready.

## Identity

One Lucy. Platform Studio, tenant message composer, and Dora remain implementation history until consolidated. They are not separate product identities.
