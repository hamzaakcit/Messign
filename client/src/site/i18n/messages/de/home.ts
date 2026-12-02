/** Texte der Startseite. Codebeispiele stehen nicht hier: Sie werden nicht übersetzt (../../../compositions.tsx). Noch ohne Prüfung durch eine Muttersprachlerin bzw. einen Muttersprachler. */
export const home = {
  cinema: {
    play: "Story abspielen",
    title: "Alex’ Geschichte",
    reminder: "Alex, deine Sneaker sind noch im Warenkorb.",
    summary: "Alex lässt ein Paar Sneaker zurück, erhält eine Erinnerung und schließt seine Bestellung ab.",
    skip: "Zu den Kanälen",
    placeOrder: "Jetzt bestellen",
    confirmed: "Bestellung bestätigt",
    thanks: "Danke, Alex.",
    variant: "Saphir / Orange · US 6",
    shoeAlt: "Blauer Sapphire-Runner-Sneaker mit orangefarbenen Schnürsenkeln",
    choose: "Mit welchem Kanal möchten Sie starten?",
    demo: "Beispiel zur Warenkorbrückgewinnung",
    back: "Zurück zu den Kanälen",
    email: "E-Mail",
    popup: "Pop-up",
    push: "Push-Benachrichtigungen",
    voice: "Sprachanruf",
  },
  meta: {
    title: 'Messign: Kundennachrichten, vor dem Versand freigegeben',
    description:
      'Erstellen Sie Journeys für Ihre Kunden, lassen Sie Ihr Team sie freigeben und prüfen Sie jede erfasste Versandentscheidung samt den Gründen für jede Blockierung oder Zurückstellung.',
  },
  hero: {
    kicker: 'Kundeninteraktion',
    title: 'Kundennachrichten, vor dem Versand freigegeben.',
    lede: 'Erstellen Sie Journeys für Ihre Kunden, lassen Sie Ihr Team sie freigeben und prüfen Sie jede erfasste Versandentscheidung samt den Gründen für jede Blockierung oder Zurückstellung.',
    explore: 'Engage entdecken',
    howItWorks: 'So funktioniert es',
  },
  workflow: {
    kicker: 'So arbeitet ein Team',
    title: 'Vom Kundenprofil zur freigegebenen Nachricht.',
    lede: 'Sieben Schritte, in der Reihenfolge, in der das Team sie nutzt. Jeder Schritt öffnet seinen Abschnitt auf der Engage-Seite.',
    steps: {
      profiles: { title: 'Profil', text: 'Ein Datensatz pro Kunde, mit seinem Verlauf.' },
      consent: { title: 'Einwilligung', text: 'Für jeden Kanal und jeden Zweck erfasst.' },
      segments: { title: 'Segment', text: 'Regeln über Attribute und Bestellverlauf.' },
      templates: {
        title: 'Vorlage',
        text: 'Die Variablen werden beim Erstellen der Nachricht gefüllt. Eine Nachricht, die sich nicht füllen lässt, wird blockiert, nicht leer versendet.',
      },
      journeys: { title: 'Journey', text: 'Versionen, Auslöser, Wartezeiten und Verzweigungen.' },
      approval: { title: 'Freigabe', text: 'Vor der Aktivierung einer Journey erforderlich.' },
      'send-decisions': { title: 'Versandentscheidung', text: 'Zugelassen, blockiert oder zurückgestellt. Jede Entscheidung wird erfasst.' },
    },
  },
  principles: {
    kicker: 'Steuerung',
    title: 'Vorbereiten, freigeben, erklären.',
    items: {
      prepare: { title: 'Vorbereiten', text: 'Ein Team stellt den Kontext zu Kunde, Segment, Vorlage und Journey zusammen.' },
      approve: { title: 'Freigeben', text: 'Eine Journey wartet auf die Freigabe durch einen Administrator, bevor sie aktiviert werden kann.' },
      explain: {
        title: 'Erklären',
        text: 'Die Versandentscheidung zeigt, ob eine Marketingnachricht versendet werden darf, und nennt den Grund, wenn sie blockiert oder zurückgestellt wird.',
      },
    },
    sender:
      'Das Unternehmen, das Messign nutzt, ist der Absender. Seine Versandkonten und deren Zugangsdaten gehören diesem Unternehmen. Der Versand für ein Unternehmen ist zunächst ausgeschaltet und kann jederzeit ausgeschaltet werden.',
  },
  developers: {
    kicker: 'Entwickler',
    title: 'Eine API für Profile, Ereignisse und Journeys.',
    text: 'Berechtigte Schlüsselinhaber können Kundenprofile anlegen und aktualisieren, Ereignisse erfassen und Journeys auslösen. Jeder Schlüssel gehört zu einer Organisation; eine Anfrage, die eine andere Organisation nennt, wird abgelehnt.',
    link: 'Übersicht für Entwickler',
  },
  controls: {
    kicker: 'Kontrollen',
    title: 'Kontrollen, die Sie prüfen können.',
    items: [
      { title: 'Trennung der Organisationen', text: 'Jeder API-Schlüssel gehört zu einer Organisation. Die Daten der Organisationen sind konstruktionsbedingt getrennt.' },
      {
        title: 'Versandkontrollen',
        text: 'Einwilligung, Sperrliste, Ruhezeiten, Häufigkeit und Budgetgrenzen werden vor dem Versand einer Marketingnachricht geprüft.',
      },
      { title: 'Rollen', text: 'Administratoren verwalten Versandeinstellungen, Vorlagen und Journeys. Mitglieder können Profile und Ergebnisse einsehen.' },
    ],
    link: 'Mehr zu den Kontrollen',
  },
  start: {
    title: 'Sehen Sie den Ablauf in Engage.',
    text: 'Beginnen Sie mit der Übersicht zu Engage. Wenn Sie integrieren, lesen Sie die Übersicht für Entwickler.',
    explore: 'Engage entdecken',
    developer: 'Übersicht für Entwickler',
    login: 'Anmelden',
  },
  codeStage: {
    tablist: 'Beispiele für Anfragen',
    tabs: {
      http: 'Profil anlegen oder aktualisieren',
      track: 'Ereignisse erfassen',
    },
  },
};
