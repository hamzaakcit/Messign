/** Gemeinsamer Kopfbereich der öffentlichen Website: Sprunglink, Kopfzeile, mobiles Menü, Fußzeile und die Menüs, die beide nutzen. Noch ohne Prüfung durch eine Muttersprachlerin bzw. einen Muttersprachler. */
export const chrome = {
  skipToContent: 'Zum Inhalt springen',
  brand: 'Messign',
  homeLabel: 'Messign Startseite',
  primaryNav: 'Hauptnavigation',
  login: 'Anmelden',
  workspace: 'Arbeitsbereich',
  exploreEngage: 'Engage entdecken',
  openMenu: 'Menü öffnen',
  closeMenu: 'Menü schließen',
  mobileDialog: 'Menü',
  footerTagline: 'Messign. Der Kunde ist der Absender.',
  menus: {
    products: {
      label: 'Produkte',
      links: {
        engage: { label: 'Engage', detail: 'Kundenprofile, Einwilligungen, Segmente, Vorlagen und Journeys in einem Arbeitsbereich.' },
        email: { label: 'E-Mail', detail: 'E-Mail-Vorlagen und Kampagnen, mit Abmeldung per Klick in Marketing-E-Mails.' },
        journeys: { label: 'Journeys', detail: 'Versionen, Auslöser und Schritte, mit Freigabe, bevor eine Journey laufen kann.' },
        profiles: { label: 'Kundenprofile', detail: 'Ein Profil pro Kunde, mit seiner Einwilligung und seinem Verlauf.' },
      },
    },
    developers: {
      label: 'Entwickler',
      links: {
        api: { label: 'API-Übersicht', detail: 'Profile, Ereignisse und Journey-Auslöser für berechtigte Schlüsselinhaber.' },
        integrations: { label: 'Integrationen', detail: 'E-Mail, WhatsApp-Vorlagen und CSV-Import.' },
      },
    },
    company: {
      label: 'Unternehmen',
      links: {
        about: { label: 'Über uns', detail: 'Was Messign entwickelt und wer die Nachrichten versendet.' },
        login: { label: 'Anmelden', detail: 'Melden Sie sich bei Ihrem Messign-Arbeitsbereich an.' },
      },
    },
  },
};
