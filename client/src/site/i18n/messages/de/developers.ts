import type { RichText } from '../../rich';

/**
 * Texte der Entwicklerseite, des Anfrage-Explorers und des Anfragewegs. Inline-Code steht als RichText-Teile: eine Zeichenkette
 * oder { code } für einen Abschnitt, der als <code> dargestellt wird. Anfragekörper, JSON, Pfade und der Platzhalter-Host
 * stehen nicht hier: Sie sind Code und werden nicht übersetzt (../../../developers/examples.ts). Noch ohne Prüfung durch eine Muttersprachlerin bzw. einen Muttersprachler.
 */
export const developers = {
  meta: {
    title: 'Entwickler bei Messign: API-Übersicht',
    description: 'Berechtigte Schlüsselinhaber können Kundenprofile anlegen und aktualisieren, Ereignisse erfassen und Journeys über die Messign-API auslösen.',
  },
  hero: {
    kicker: 'Entwickler',
    title: 'Senden Sie Profile, Ereignisse und Journey-Auslöser aus Ihrem System.',
    lede: 'Die Messign-Engage-API nimmt Kundenprofile, Einwilligungsnachweise, Ereignisse und Journey-Auslöser entgegen. Jede Anfrage trägt einen API-Schlüssel, und jeder Schlüssel gehört zu einer Organisation.',
    engage: 'Sehen Sie, wie ein Team in Engage arbeitet',
    api: 'Lesen Sie die API-Übersicht',
  },
  api: {
    kicker: 'API-Übersicht',
    title: 'Drei JSON-POST-Operationen, jede mit eigenen Regeln.',
    intro: [
      'Senden Sie den Schlüssel im Header ',
      { code: 'x-api-key' },
      '. Wählen Sie eine Operation, um ihre Anfrage, ihre Antworten und Hinweise zu sehen. Die Beispiele sind Text auf dieser Seite. Die Auswahl eines Beispiels sendet nichts.',
    ] as RichText,
    errorsTitle: 'Fehler, die jede Operation zurückgeben kann',
    errorRegion: 'Fehler {status}',
    errors: [
      'Kein API-Schlüssel, oder ein fehlerhafter Schlüssel',
      'Ein unbekannter oder widerrufener Schlüssel',
      'Dem Schlüssel fehlt der Geltungsbereich, den diese Operation braucht',
      'Ein Feld ist ungültig, oder der Körper enthält ein unbekanntes Feld wie organization_id',
      'Der Schlüssel überschreitet sein Anfragelimit',
    ],
  },
  explorer: {
    label: 'Illustrative Beispiele · hier wird keine API aufgerufen',
    group: 'Operation',
    endpoint: '{method}-Adresse',
    requestTitle: 'Anfrage',
    requestRegion: 'Anfragebeispiel',
    copy: 'Anfrage kopieren',
    responsesTitle: 'Antworten',
    responseRegion: 'Antwort {status}: {label}',
    notesTitle: 'Was Sie wissen sollten',
    scopeNote: [
      'Platzhalter-Host zur Veranschaulichung; der API-Ursprung wird hier nicht veröffentlicht. Erforderlicher Geltungsbereich: ',
      { codeSlot: 'scope' },
      '.',
    ] as RichText,
    copyStatus: {
      copied: 'Das Anfragebeispiel wurde kopiert.',
      failed: 'Kopieren hat in diesem Browser nicht funktioniert. Markieren Sie den Text, um ihn zu kopieren.',
      unavailable: 'Kopieren ist in diesem Browser nicht verfügbar. Markieren Sie den Text, um ihn zu kopieren.',
    },
    operations: {
      profile: {
        button: 'Profil',
        purpose: 'Legt ein Kundenprofil an oder aktualisiert es, identifiziert durch Ihre eigene Kunden-ID.',
        responses: ['Profil, wie es gespeichert wurde', 'Eine Einwilligung ohne Nachweis'],
        notes: [
          'Eine geänderte E-Mail-Adresse oder Telefonnummer behält den früheren Wert als Verlauf.',
          'Eine Einwilligung aus web, api oder import braucht einen Nachweis. Ein Widerruf braucht keinen.',
          'Attribute werden zusammengeführt. Ein null-Wert entfernt dieses Attribut.',
        ],
      },
      event: {
        button: 'Ereignis',
        purpose: 'Erfasst bis zu 500 Kundenereignisse in einer Anfrage. Jedes Ereignis wird je Client-Ereignis-ID einmal gespeichert.',
        responses: ['Angenommen', 'Dieselbe Anfrage erneut'],
        notes: [
          'Eine wiederholte client_event_id wird erkannt und nur einmal gespeichert. Für die Wiederholung wird nichts gespeichert.',
          'Ein Ereignis für ein nicht vorhandenes Profil wird nur für dieses Ereignis abgelehnt. Legen Sie zuerst das Profil an.',
          'Ereignisnamen sind lower_snake_case. Ein Stapel mit mehr als 500 Ereignissen ist ein Fehler 400.',
        ],
      },
      trigger: {
        button: 'Journey-Auslöser',
        purpose: 'Startet eine per API ausgelöste Journey für einen Kunden. Der Idempotenzschlüssel macht einen erneuten Versuch sicher.',
        responses: ['Eingeschrieben', 'Derselbe Schlüssel und dieselbe Anfrage erneut', 'Der Kunde ist bereits in der Journey', 'Derselbe Schlüssel mit einer anderen Anfrage'],
        notes: [
          '{key} ist der Journey-Schlüssel. Er muss eine aktive Journey sein, deren Auslöser die API ist.',
          'Eine wiederholte Anfrage mit demselben Idempotenzschlüssel liefert die erste Antwort, auch wenn sich die Journey inzwischen geändert hat.',
          'Eine unbekannte Journey ist ein 404. Eine Journey, die nicht per API ausgelöst wird, ist ein 409.',
        ],
      },
    },
  },
  tenant: {
    kicker: 'Authentifizierung und Organisationen',
    title: 'Jede Anfrage ist an die Organisation ihres Schlüssels gebunden.',
    flowLabel: 'So wird eine Anfrage geprüft',
    steps: {
      key: {
        label: 'API-Schlüssel',
        text: ['Wird im Header ', { code: 'x-api-key' }, ' gesendet. Ein fehlender, fehlerhafter, unbekannter oder widerrufener Schlüssel wird mit 401 abgelehnt.'] as RichText,
      },
      scope: {
        label: 'Geltungsbereich der Organisation',
        text: 'Die Organisation ergibt sich aus dem Schlüsseldatensatz. Sie kommt nie aus dem Körper oder den Headern. Ein Körper, der eine Organisation nennt, wird mit 400 abgelehnt.',
      },
      permitted: {
        label: 'Zulässige Anfrage',
        text: [
          'Jeder Schlüssel hat Geltungsbereiche. Profile und Ereignisse brauchen ',
          { code: 'ingest' },
          '. Journey-Auslöser brauchen ',
          { code: 'journeys:trigger' },
          '. Ein fehlender Geltungsbereich wird mit 403 abgelehnt.',
        ] as RichText,
      },
    },
    rulesTitle: 'Verhalten, auf das Sie sich verlassen können',
    rules: {
      profiles: {
        label: 'Profile',
        text: 'Eine aktive E-Mail-Adresse und eine aktive Telefonnummer pro Profil. Ein geänderter Wert behält den früheren als Verlauf.',
      },
      events: {
        label: 'Ereignisse',
        text: ['Ein ', { code: 'client_event_id' }, ' wird einmal gespeichert. Eine Wiederholung liefert ', { code: 'duplicate' }, ' und speichert nichts.'] as RichText,
      },
      triggers: {
        label: 'Journey-Auslöser',
        text: 'Eine Einschreibung je Idempotenzschlüssel. Dieselbe Anfrage erneut liefert die erste Antwort. Eine andere Anfrage mit demselben Schlüssel wird mit 409 abgelehnt.',
      },
      tenants: {
        label: 'Organisationen',
        text: 'Ein Schlüssel einer Organisation kann in einer anderen Organisation weder eine Journey auslösen noch ein Ereignis für ein Profil erfassen. Tests decken beide Fälle ab.',
      },
    },
    keyNote: 'Schlüssel werden für eine Organisation von einem Administrator der Plattform ausgestellt. Diese Seite stellt keine Schlüssel aus und zeigt keinen an.',
  },
  integrations: {
    kicker: 'Integrationen',
    title: 'Was die API schreibt, zeigt Engage an.',
    text: 'Profile, Einwilligungen und Ereignisse, die über die API gesendet werden, werden zu den Datensätzen in Engage: das Kundenprofil, der Einwilligungsverlauf und die Journey-Einschreibungen. Ein angenommenes Ereignis veranlasst außerdem die Journey-Engine, es zu bewerten.',
    items: {
      email: {
        title: 'E-Mail',
        text: 'Wird von einem E-Mail-Konto gesendet, das das Unternehmen verbindet. Berichte über Rückläufer und Beschwerden kommen über einen signierten Webhook, und eine Adresse wird unterdrückt, wenn ein Bericht dies besagt. Der echte Versand braucht für das Unternehmen erfasste Bereitschaftspunkte.',
      },
      whatsapp: {
        title: 'WhatsApp',
        text: 'Nachrichten nutzen Vorlagen, die auf dem eigenen WhatsApp-Business-Konto des Unternehmens registriert sind. Die Einrichtung erfolgt je Unternehmen. Die echte Prüfung mit dem Konto eines Unternehmens ist ein Einrichtungsschritt und keine Eigenschaft dieser Seite.',
      },
      csv: {
        title: 'CSV-Import',
        text: 'Ein Administrator der Organisation importiert Profile mit ihren Einwilligungsnachweisen sowie Bestellungen. Der Import braucht eine Administratorsitzung, keinen API-Schlüssel.',
      },
    },
  },
  docs: {
    kicker: 'Dokumentation',
    title: 'Der Vertrag steht Schlüsselinhabern zur Verfügung. Eine öffentliche Dokumentationsseite wird nicht veröffentlicht.',
    text: 'Der API-Vertrag ist ein OpenAPI-Dokument. Berechtigte Schlüsselinhaber können es über den API-Dienst lesen. Es wird keine öffentliche Dokumentationsseite veröffentlicht, daher verlinkt diese Seite keine.',
  },
  closing: {
    kicker: 'Weiter',
    title: 'Sehen Sie den Ablauf, den diese Anfragen speisen, oder melden Sie sich bei Ihrem Arbeitsbereich an.',
    navLabel: 'Nächste Schritte',
    engage: 'So arbeitet ein Team in Engage',
    journeys: 'Journeys und Auslöser',
    about: 'Über Messign',
    login: 'Bei Ihrem Arbeitsbereich anmelden',
  },
  path: {
    label: 'Illustrativer Anfrageweg · Beispieldaten',
    steps: [
      { title: 'Ihre Anwendung', text: 'Sendet eine Anfrage mit einem API-Schlüssel im Header x-api-key.' },
      {
        title: 'Autorisierte Anfrage',
        text: 'Der Schlüssel wird geprüft. Ein fehlender oder widerrufener Schlüssel wird mit 401 abgelehnt. Ein Schlüssel ohne den nötigen Geltungsbereich wird mit 403 abgelehnt.',
      },
      {
        title: 'Operation im Organisationsbereich',
        text: 'Die Operation läuft für die Organisation des Schlüssels. Der Anfragekörper kann keine andere Organisation nennen.',
      },
      {
        title: 'Antwort',
        text: 'Ein JSON-Körper und ein Statuscode: 200 oder 202 bei Erfolg, 400 bei einem ungültigen Feld.',
      },
    ],
    caption: 'Eine Anfrage, von Ihrem System bis zu einem Ergebnis innerhalb einer Organisation. Die Schritte laufen der Reihe nach ab.',
  },
};
