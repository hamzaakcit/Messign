# Quality engineering strategy

**Sprint:** 00E
**Status:** Future testing requirements. No new tests were run in 00E.

## Test types

Future work must cover unit, integration, end-to-end, tenant isolation, authorization, approval, persistence, parallel workspace, editor state isolation, recovery, responsive, accessibility, localization, performance, visual regression, provider verification, and external execution safety.

## Mocks and providers

Local mocks can prove application behavior. They do not prove SES, WhatsApp, Instagram, Fal, Web Push, or other live providers. Live provider verification is E4 and requires explicit authorization and appropriate test accounts.

## Safe external tests

Paid generation, publishing, and sending require explicit authorization, a non-production or approved test account, `SEND_MODE` appropriate to the test, and no customer audience. Default remains no send, no publish, and no paid generation.

## Release testing

A release layer cannot pass on screenshots alone. Foundation requires isolation, permission refusal, approval refusal, and recovery tests. Channel release requires the channel stage contract and provider evidence or an explicit unverified block.
