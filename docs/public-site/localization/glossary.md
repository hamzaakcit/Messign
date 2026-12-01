# Public site glossary

Purpose: the terms the public site uses, the English meaning it must keep, and the words a translation must not merge.
Status: the **Turkish, Arabic, Spanish, French, German and Brazilian Portuguese** columns are filled for this branch and are **awaiting native-language review**. They are
not approved terms until a named reviewer records approval (see [README §8](./README.md)). The German and Brazilian Portuguese columns are filled for this branch and are awaiting native-language review. An empty cell means no equivalent exists, so the term is not published in that language (architecture rule C). The English column is the source.

## Terminology decisions (Turkish, Arabic, Spanish and French)

- **Consent is "izin" (Turkish) and "الموافقة" (Arabic).** Approval of a journey uses "onay" and "الاعتماد", so the two do not share a word.
- **Allowed, blocked, made to wait and hold are four different words.** "Made to wait" (defer) is "beklemeye alındı"; "hold" is "bekletme", used only while sending is switched off. The Arabic pair is "مؤجَّل" and "تعليق".
- **Provider acceptance and delivery report are separate.** "Sent" is recorded only on acceptance; a later report is not implied by the decision.
- **Product and standard names stay as written:** Messign, Engage, IYS, STOP, WhatsApp, CSV, OpenAPI and every code identifier. The word "Segment" stays as written in Turkish.
- **Tenant is "kiracı" (Turkish) and "المستأجر" (Arabic)**, the usual words in each market for a business's own data boundary.
- **Consent is "consentimiento" (Spanish) and "consentement" (French).** Approval is "aprobación" and "approbation", so the two words never swap.
- **Allowed, blocked, made to wait and hold stay four words.** Spanish: "permitido", "bloqueado", "aplazado", "retención (envío desactivado)". French: "autorisé", "bloqué", "différé", "suspension (envoi désactivé)".
- **Provider acceptance and delivery report stay separate.** Spanish: "aceptación por el proveedor" and "informe de entrega". French: "acceptation par le fournisseur" and "rapport de livraison".
- **Tenant is "organización" (Spanish) and "organisation" (French).** It names the business boundary of an API key, in line with the code's `organization_id`. The word "tenant" does not appear on the site.
- **Sender is "remitente" (Spanish) and "expéditeur" (French).** The business is the sender, as in English.
- **Segment is "segmento" (Spanish) and "segment" (French)**, the usual marketing term in each language. **Scope is "ámbito" and "portée"**; scope code names stay as written.
- **Register.** Spanish uses "usted" and French uses "vous", in neutral B2B language without regional slang. French typography (non-breaking spaces before ":" and "?") is a point for the native reviewer; the copy uses ordinary spaces.

Read the **Do not** column first. Most of the risk is in the verified-behaviour terms: a translation that merges two of them
turns a verified statement into a claim the product does not make.

## Verified-behaviour terms (highest risk)

| English | Meaning on the site | Do not | tr (awaiting review) | ar (awaiting review) | es | fr | de | pt-BR |
|---|---|---|---|---|---|---|---|---|
| Allowed | The send decision allowed the message. The decision carries code `allowed` and an empty reasons list. | Sent, delivered, accepted by the provider | izin verildi | مسموح | permitido | autorisé | zugelassen | permitido |
| Blocked | The send decision refused the message (for example, no marketing consent). The message is not sent. | Failed, undelivered | engellendi | محظور | bloqueado | bloqué | blockiert | bloqueado |
| Made to wait | The send decision deferred the message (for example, quiet hours). The message stays queued with a retry time. | Blocked, cancelled, failed | beklemeye alındı | مؤجَّل | aplazado | différé | zurückgestellt | adiado |
| Hold | Sending is switched off. Nothing is dispatched and no decision row is written. | A decision, a block | bekletme (gönderim kapalı) | تعليق (الإرسال متوقف) | retención (envío desactivado) | suspension (envoi désactivé) | Zurückhaltung (Versand deaktiviert) | retenção (envio desativado) |
| Send attempt | The application tries to send after an allowed decision. | A send, a delivery | gönderim denemesi | محاولة الإرسال | intento de envío | tentative d’envoi | Versandversuch | tentativa de envio |
| Provider acceptance | The provider accepted the request. It is recorded as *sent* only then. | Delivered | sağlayıcı kabulü | قبول المزوّد | aceptación por el proveedor | acceptation par le fournisseur | Annahme durch den Anbieter | aceitação pelo provedor |
| Delivery report | A later report from the provider about delivery. It is separate from the decision and from acceptance. | The send itself | teslim raporu | تقرير التسليم | informe de entrega | rapport de livraison | Zustellbericht | relatório de entrega |
| Send decision | The gate's recorded outcome for one marketing message: allowed, blocked or made to wait. | Approval | gönderim kararı | قرار الإرسال | decisión de envío | décision d’envoi | Versandentscheidung | decisão de envio |

## Journeys and approval

| English | Meaning on the site | Do not | tr (awaiting review) | ar (awaiting review) | es | fr | de | pt-BR |
|---|---|---|---|---|---|---|---|---|
| Journey | A sequence of steps for a customer, with versions. | Campaign, flow (unless the term is approved) | yolculuk | رحلة | recorrido | parcours | Journey | jornada |
| Journey version | A saved version of a journey. Approval applies to a version. | Journey (the whole) | yolculuk sürümü | إصدار الرحلة | versión del recorrido | version du parcours | Journey-Version | versão da jornada |
| Draft | A version that has not been approved. It runs no steps. | Inactive journey (a draft is never active) | taslak | مسودة | borrador | brouillon | Entwurf | rascunho |
| Approval | An administrator's approval of a version. The approver and the time are recorded. | Review, sign-off in the sense of a legal sign-off | onay | الاعتماد | aprobación | approbation | Freigabe | aprovação |
| Activation | Making an approved version active. Refused while the version is a draft. | Launch, start (in the sense of sending) | etkinleştirme | التفعيل | activación | activation | Aktivierung | ativação |
| Deactivate | Stopping an active journey. | Delete | devre dışı bırakma | إلغاء التفعيل | desactivar | désactiver | deaktivieren | desativar |
| Trigger | What starts a journey: an event, an API call, a date attribute, or a segment. | Condition | tetikleyici | المحفّز | disparador | déclencheur | Auslöser | gatilho |
| Wait | A pause in a journey before the next step. | Delay (unless approved) | bekleme | انتظار | espera | attente | Wartezeit | espera |
| Branch | A step that chooses a path by condition. | Split test | dallanma | تفرّع | bifurcación | embranchement | Verzweigung | desvio |
| Holdout | A group kept back from a journey for comparison. | Control group (unless approved) | tutma grubu | مجموعة الاستبعاد | grupo de control | groupe témoin | Haltegruppe (zur Prüfung markiert) | grupo de retenção (marcado para revisão) |
| Re-entry | Whether a customer may enter a journey again. Off by default. | Repeat sends | yeniden giriş | إعادة الدخول | reinscripción | réinscription | erneute Einschreibung | reinscrição |
| Segment | A rule over attributes, order history and consent. | Audience list, mailing list | segment | الشريحة | segmento | segment | Segment | segmento |

## Customers, consent and messages

| English | Meaning on the site | Do not | tr (awaiting review) | ar (awaiting review) | es | fr | de | pt-BR |
|---|---|---|---|---|---|---|---|---|
| Profile | One record per customer, with one active email and one active phone. | Account (a customer's login) | profil | ملف العميل | perfil de cliente | profil client | Kundenprofil | perfil do cliente |
| Consent | A customer's permission for a channel and purpose. Recorded as granted or revoked, with history. | Opt-in alone | izin | الموافقة | consentimiento | consentement | Einwilligung | consentimento |
| Granted | A consent entry that gives permission. | Accepted | verildi | ممنوحة | otorgado | accordé | erteilt | concedido |
| Revoked | A consent entry that withdraws permission. Needs no evidence. | Deleted | geri alındı | مُلغاة | revocado | retiré | widerrufen | revogado |
| Evidence | The record that supports a grant: source, text version, time and channel. | Proof of compliance | kanıt | دليل | prueba | preuve | Nachweis | comprovação |
| Suppression | A customer excluded from sends, for example after a bounce or complaint. | Deletion | bastırma | الاستبعاد | supresión | suppression | Unterdrückung | supressão |
| Template | A message with variables. | Design (in the sense of a visual builder) | şablon | قالب | plantilla | modèle | Vorlage | modelo |
| Variable | A placeholder filled when the message is created. A variable with no value stops the render. | Field (in a form) | değişken | متغيّر | variable | variable | Variable | variável |
| Unsubscribe link | The one-click link on marketing email. | Opt-out page | abonelikten çıkma bağlantısı | رابط إلغاء الاشتراك | enlace de baja | lien de désinscription | Abmeldelink | link de cancelamento |
| Quiet hours | A time window in which marketing is made to wait. | Do not disturb | sessiz saatler | ساعات الهدوء | horas de silencio | heures de silence | Ruhezeiten | horários de silêncio |
| Readiness items | Items recorded for a business before live sending. | Certification, compliance | hazırlık maddeleri | بنود الجاهزية | elementos de preparación | éléments de préparation | Bereitschaftspunkte | itens de prontidão |

## Business, tenant and API

| English | Meaning on the site | Do not | tr (awaiting review) | ar (awaiting review) | es | fr | de | pt-BR |
|---|---|---|---|---|---|---|---|---|
| Sender | The business that uses Messign. It owns its sending accounts and their credentials. | Messign (as the sender) | gönderici | المُرسِل | remitente | expéditeur | Absender | remetente |
| Sending switch | The business-level switch for sending. It starts off and can be switched off at any time. | Kill switch (in a technical sense) | gönderim anahtarı | مفتاح الإرسال | interruptor de envío | interrupteur d’envoi | Versandschalter | interruptor de envio |
| Tenant | One business's data boundary. Each API key belongs to one tenant. | Account, workspace | kiracı | المستأجر | organización | organisation | Organisation | organização |
| Workspace | The signed-in product area. | Website, dashboard | çalışma alanı | مساحة العمل | espacio de trabajo | espace de travail | Arbeitsbereich | espaço de trabalho |
| API key | A credential that authorises requests for one tenant. Keys are issued by a platform administrator. | Password, token (unless approved) | API anahtarı | مفتاح واجهة البرمجة | clave de API | clé d’API | API-Schlüssel | chave de API |
| Scope | A permission held by a key, such as `ingest` or `journeys:trigger`. Keep the code name as it is. | Role | kapsam | النطاق | ámbito | portée | Geltungsbereich | escopo |
| Idempotency key | A key that makes a retry safe. The same request returns the first answer. | Unique ID | yinelenmeyen istek anahtarı | مفتاح عدم التكرار | clave de idempotencia | clé d’idempotence | Idempotenzschlüssel | chave de idempotência |
| Administrator | A tenant user who approves journeys and manages sending settings. | Owner | yönetici | المسؤول | administrador | administrateur | Administrator | administrador |
| Member | A tenant user who can view profiles and results but cannot change sending controls. | User (unless approved) | üye | العضو | miembro | membre | Mitglied | membro |

## Labels and status

| English | Meaning on the site | Do not | tr (awaiting review) | ar (awaiting review) | es | fr | de | pt-BR |
|---|---|---|---|---|---|---|---|---|
| Example data | Labels an illustration. Every example is fictional. | Real data | örnek veriler | بيانات توضيحية | datos de ejemplo | données d’exemple | Beispieldaten | dados de exemplo |
| Illustrative | Labels an example that shows how the product works. | Typical, real | açıklayıcı | توضيحي | ilustrativo | illustratif | illustrativ | ilustrativo |
| Preview | An interactive illustration that does not change a live workspace. | Demo of a live feature | önizleme | معاينة | vista previa | aperçu | Vorschau | pré-visualização |

## Flagged for qualified review: Holdout

The **Do not** cell for Holdout rejects "control group" (unless approved). The Spanish cell (`grupo de control`) and the French cell (`groupe témoin`) use words that can mean "control group" in those languages. Neither choice is declared correct here. The German cell uses `Haltegruppe` and the Brazilian Portuguese cell uses `grupo de retenção`, which name the holdout itself: a group kept back from a journey for comparison, which is the verified behaviour.

Until a qualified reviewer decides, the Spanish and French wording stays as it is, and the Holdout row is flagged.

## Product names and fixed strings

Keep these exactly, in every language: **Messign**, **Messign Engage**, **Engage**, code names such as `x-api-key`, `client_event_id`, `journeys:trigger`, `no_consent`, `quiet_hours`, `allowed`, and the example
customer `customer-1001`, `reader@example.com`. Standards and provider names (IYS, WhatsApp, Meta) are not translated.
