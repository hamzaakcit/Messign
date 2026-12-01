# Public site glossary

Purpose: the terms the public site uses, the English meaning it must keep, and the words a translation must not merge.
Status: the **Turkish and Arabic** columns are filled for this branch and are **awaiting native-language review**. They are
not approved terms until a named reviewer records approval (see [README §8](./README.md)). The Spanish, French, German and
Brazilian Portuguese columns are empty: an empty cell means no approved equivalent exists, so the term is not published in
that language (architecture rule C). The English column is the source.

## Terminology decisions (Turkish and Arabic)

- **Consent is "izin" (Turkish) and "الموافقة" (Arabic).** Approval of a journey uses "onay" and "الاعتماد", so the two do not share a word.
- **Allowed, blocked, made to wait and hold are four different words.** "Made to wait" (defer) is "beklemeye alındı"; "hold" is "bekletme", used only while sending is switched off. The Arabic pair is "مؤجَّل" and "تعليق".
- **Provider acceptance and delivery report are separate.** "Sent" is recorded only on acceptance; a later report is not implied by the decision.
- **Product and standard names stay as written:** Messign, Engage, IYS, STOP, WhatsApp, CSV, OpenAPI and every code identifier. The word "Segment" stays as written in Turkish.
- **Tenant is "kiracı" (Turkish) and "المستأجر" (Arabic)**, the usual words in each market for a business's own data boundary.

Read the **Do not** column first. Most of the risk is in the verified-behaviour terms: a translation that merges two of them
turns a verified statement into a claim the product does not make.

## Verified-behaviour terms (highest risk)

| English | Meaning on the site | Do not | tr (awaiting review) | ar (awaiting review) | es | fr | de | pt-BR |
|---|---|---|---|---|---|---|---|---|
| Allowed | The send decision allowed the message. The decision carries code `allowed` and an empty reasons list. | Sent, delivered, accepted by the provider | | izin verildi | مسموح | | | |
| Blocked | The send decision refused the message (for example, no marketing consent). The message is not sent. | Failed, undelivered | | engellendi | محظور | | | |
| Made to wait | The send decision deferred the message (for example, quiet hours). The message stays queued with a retry time. | Blocked, cancelled, failed | | beklemeye alındı | مؤجَّل | | | |
| Hold | Sending is switched off. Nothing is dispatched and no decision row is written. | A decision, a block | | bekletme (gönderim kapalı) | تعليق (الإرسال متوقف) | | | |
| Send attempt | The application tries to send after an allowed decision. | A send, a delivery | | gönderim denemesi | محاولة الإرسال | | | |
| Provider acceptance | The provider accepted the request. It is recorded as *sent* only then. | Delivered | | sağlayıcı kabulü | قبول المزوّد | | | |
| Delivery report | A later report from the provider about delivery. It is separate from the decision and from acceptance. | The send itself | | teslim raporu | تقرير التسليم | | | |
| Send decision | The gate's recorded outcome for one marketing message: allowed, blocked or made to wait. | Approval | | gönderim kararı | قرار الإرسال | | | |

## Journeys and approval

| English | Meaning on the site | Do not | tr (awaiting review) | ar (awaiting review) | es | fr | de | pt-BR |
|---|---|---|---|---|---|---|---|---|
| Journey | A sequence of steps for a customer, with versions. | Campaign, flow (unless the term is approved) | | yolculuk | رحلة | | | |
| Journey version | A saved version of a journey. Approval applies to a version. | Journey (the whole) | | yolculuk sürümü | إصدار الرحلة | | | |
| Draft | A version that has not been approved. It runs no steps. | Inactive journey (a draft is never active) | | taslak | مسودة | | | |
| Approval | An administrator's approval of a version. The approver and the time are recorded. | Review, sign-off in the sense of a legal sign-off | | onay | الاعتماد | | | |
| Activation | Making an approved version active. Refused while the version is a draft. | Launch, start (in the sense of sending) | | etkinleştirme | التفعيل | | | |
| Deactivate | Stopping an active journey. | Delete | | devre dışı bırakma | إلغاء التفعيل | | | |
| Trigger | What starts a journey: an event, an API call, a date attribute, or a segment. | Condition | | tetikleyici | المحفّز | | | |
| Wait | A pause in a journey before the next step. | Delay (unless approved) | | bekleme | انتظار | | | |
| Branch | A step that chooses a path by condition. | Split test | | dallanma | تفرّع | | | |
| Holdout | A group kept back from a journey for comparison. | Control group (unless approved) | | tutma grubu | مجموعة الاستبعاد | | | |
| Re-entry | Whether a customer may enter a journey again. Off by default. | Repeat sends | | yeniden giriş | إعادة الدخول | | | |
| Segment | A rule over attributes, order history and consent. | Audience list, mailing list | | segment | الشريحة | | | |

## Customers, consent and messages

| English | Meaning on the site | Do not | tr (awaiting review) | ar (awaiting review) | es | fr | de | pt-BR |
|---|---|---|---|---|---|---|---|---|
| Profile | One record per customer, with one active email and one active phone. | Account (a customer's login) | | profil | ملف العميل | | | |
| Consent | A customer's permission for a channel and purpose. Recorded as granted or revoked, with history. | Opt-in alone | | izin | الموافقة | | | |
| Granted | A consent entry that gives permission. | Accepted | | verildi | ممنوحة | | | |
| Revoked | A consent entry that withdraws permission. Needs no evidence. | Deleted | | geri alındı | مُلغاة | | | |
| Evidence | The record that supports a grant: source, text version, time and channel. | Proof of compliance | | kanıt | دليل | | | |
| Suppression | A customer excluded from sends, for example after a bounce or complaint. | Deletion | | bastırma | الاستبعاد | | | |
| Template | A message with variables. | Design (in the sense of a visual builder) | | şablon | قالب | | | |
| Variable | A placeholder filled when the message is created. A variable with no value stops the render. | Field (in a form) | | değişken | متغيّر | | | |
| Unsubscribe link | The one-click link on marketing email. | Opt-out page | | abonelikten çıkma bağlantısı | رابط إلغاء الاشتراك | | | |
| Quiet hours | A time window in which marketing is made to wait. | Do not disturb | | sessiz saatler | ساعات الهدوء | | | |
| Readiness items | Items recorded for a business before live sending. | Certification, compliance | | hazırlık maddeleri | بنود الجاهزية | | | |

## Business, tenant and API

| English | Meaning on the site | Do not | tr (awaiting review) | ar (awaiting review) | es | fr | de | pt-BR |
|---|---|---|---|---|---|---|---|---|
| Sender | The business that uses Messign. It owns its sending accounts and their credentials. | Messign (as the sender) | | gönderici | المُرسِل | | | |
| Sending switch | The business-level switch for sending. It starts off and can be switched off at any time. | Kill switch (in a technical sense) | | gönderim anahtarı | مفتاح الإرسال | | | |
| Tenant | One business's data boundary. Each API key belongs to one tenant. | Account, workspace | | kiracı | المستأجر | | | |
| Workspace | The signed-in product area. | Website, dashboard | | çalışma alanı | مساحة العمل | | | |
| API key | A credential that authorises requests for one tenant. Keys are issued by a platform administrator. | Password, token (unless approved) | | API anahtarı | مفتاح واجهة البرمجة | | | |
| Scope | A permission held by a key, such as `ingest` or `journeys:trigger`. Keep the code name as it is. | Role | | kapsam | النطاق | | | |
| Idempotency key | A key that makes a retry safe. The same request returns the first answer. | Unique ID | | yinelenmeyen istek anahtarı | مفتاح عدم التكرار | | | |
| Administrator | A tenant user who approves journeys and manages sending settings. | Owner | | yönetici | المسؤول | | | |
| Member | A tenant user who can view profiles and results but cannot change sending controls. | User (unless approved) | | üye | العضو | | | |

## Labels and status

| English | Meaning on the site | Do not | tr (awaiting review) | ar (awaiting review) | es | fr | de | pt-BR |
|---|---|---|---|---|---|---|---|---|
| Example data | Labels an illustration. Every example is fictional. | Real data | | örnek veriler | بيانات توضيحية | | | |
| Illustrative | Labels an example that shows how the product works. | Typical, real | | açıklayıcı | توضيحي | | | |
| Preview | An interactive illustration that does not change a live workspace. | Demo of a live feature | | önizleme | معاينة | | | |

## Product names and fixed strings

Keep these exactly, in every language: **Messign**, **Messign Engage**, **Engage**, code names such as `x-api-key`, `client_event_id`, `journeys:trigger`, `no_consent`, `quiet_hours`, `allowed`, and the example
customer `customer-1001`, `reader@example.com`. Standards and provider names (IYS, WhatsApp, Meta) are not translated.
