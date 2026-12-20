# Channel execution matrix

**Sprint:** 00C
**Status:** Stage-by-stage assessment. One existing stage does not make a channel fully operational.

Legend: yes, partial, no, unverified.

## Matrix

| Stage | Email | SMS | WhatsApp | Push | Pop-ups | Instagram | Facebook |
|---|---|---|---|---|---|---|---|
| Content generation | yes, Email Studio and Lucy messages | partial, Lucy message draft only | partial, Lucy message draft only | no Lucy draft | no | yes, platform Studio | no |
| Content editing | yes, Email Studio; Unlayer platform only | no dedicated editor | no dedicated editor | no | no tenant editor | partial, content panel | no |
| Draft persistence | yes, email projects; Lucy messages no | no | no | partial, campaign row is not a Lucy draft | partial, legacy popup row | yes, content row | no |
| Preview | yes, Email Studio canvas | no | no | no | no | partial, content preview | no |
| Approval | partial, copy drafts and templates; campaign start is admin | no | partial, template approval | no separate draft approval | no | partial, content approve exists; direct publish does not require it | no |
| Scheduling | partial, journeys; platform calendar for content | no | partial, journeys | no | no | partial, platform calendar | no |
| Publishing or sending | partial, engage campaign through gate; live SES unverified | no live adapter | unverified live send | unverified; ignores SEND_MODE | no tenant publish | unverified; live mode and manager role | no |
| Delivery tracking | partial, message events and fixture trail | no live delivery | unverified | partial, push send rows | no | unverified | no |
| Performance analytics | partial, journey results | no | partial, same message analytics | partial, website analytics empty in fixture | no | partial, legacy social analytics unverified | no |
| Error recovery | partial, gate decisions and job status | no | unverified | unverified | no | unverified | no |

## Channel notes

**Email.** The strongest channel. Engage send is gated. Legacy marketing `POST /api/marketing/emails/:id/send` marks sent, ignores `SEND_MODE`, and no provider call was identified. Tenant tokens cannot reach that path. Do not treat legacy send as the tenant email product.

**SMS.** Readiness and mock gate exist. No live SMS adapter is registered. Not operational.

**WhatsApp.** Adapter and templates exist. Live template send and webhook were not exercised.

**Push.** Website push exists and checks consent. It does not check `SEND_MODE`. Owner decision required before Lucy exposure.

**Pop-ups.** Legacy marketing API only. No tenant engage popup product.

**Instagram.** Platform create and publish exist. Direct publish does not consistently require approved status. Calendar publish does. Not invoked in the audit.

**Facebook.** No Pages adapter and no product surface. Graph is used as transport for Instagram and WhatsApp only.

## Conclusion

No channel is fully operational across every stage. Email is the closest. SMS, pop-ups, and Facebook are not tenant products today.
