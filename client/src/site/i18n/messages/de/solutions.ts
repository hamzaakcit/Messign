/** Lösungsseiten, je eine pro Kennung. Routen und verwandte Links stehen in ../../content.ts; hier stehen nur die Wörter. Noch ohne Prüfung durch eine Muttersprachlerin bzw. einen Muttersprachler. */
export const solutions = {
  kicker: 'Lösungen',
  pages: {
    engagement: {
      title: 'Kundeninteraktion für Teams, die ihre Nachrichten selbst freigeben',
      description:
        'Profile, Einwilligungen, Segmente, Vorlagen und Journeys, mit Freigabe vor dem Lauf einer Journey und Versandentscheidungen bei Marketingnachrichten.',
      lede: 'Engage führt Kundenprofile, Einwilligungen und Journeys in einem Arbeitsbereich zusammen. Journeys warten auf Freigabe, und eine Marketingnachricht wird erst versendet, wenn eine Versandentscheidung sie zulässt.',
      sections: [
        {
          heading: 'Für wen das gedacht ist',
          body: 'Für ein Unternehmen, das seine eigenen Kunden, seine eigene Absenderidentität und seine eigenen Einwilligungsnachweise führt. Messign stellt die Software bereit. Das Unternehmen ist der Absender.',
        },
        {
          heading: 'Was ein Team tut',
          body: 'Kundenprofile laden oder ergänzen, Einwilligungen erfassen, ein Segment bilden, eine Vorlage schreiben und eine Journey aufbauen. Ein Administrator gibt die Journey frei, bevor sie aktiviert werden kann.',
        },
        {
          heading: 'Was das Team steuert',
          body: 'Freigabe vor der Aktivierung, Versandentscheidungen bei Marketingnachrichten, Abmeldung per Klick in Marketing-E-Mails und ein Versandschalter, der für das Unternehmen zunächst ausgeschaltet ist.',
        },
      ],
      related: {
        engage: { label: 'Engage', detail: 'Der vollständige Ablauf vom Kundenprofil bis zur freigegebenen Nachricht.' },
        developers: { label: 'Entwickler', detail: 'Die API für Profile, Ereignisse und Journey-Auslöser.' },
      },
    },
    automation: {
      title: 'Journeys, die vor dem Lauf auf Freigabe warten',
      description:
        'Journey-Versionen, Auslöser, Wartezeiten und Verzweigungen, mit einem Freigabeschritt vor der Aktivierung und einer Steuerung zum Deaktivieren.',
      lede: 'Eine Journey hat Versionen. Eine nicht freigegebene Version kann nicht aktiviert werden, und eine aktive Journey kann jederzeit deaktiviert werden.',
      sections: [
        {
          heading: 'Auslöser und Schritte',
          body: 'Eine Journey kann durch ein Ereignis, einen API-Aufruf, ein Datumsattribut oder ein Segment starten. Schritte können warten, sich verzweigen, eine Nachricht senden und enden. Eine Haltegruppe kann zum Vergleich zurückgehalten werden.',
        },
        {
          heading: 'Textentwürfe',
          body: 'Ein Administrator kann einen Entwurf für einen Nachrichtenschritt anfordern. Der Entwurf wird geprüft und wartet auf Freigabe. Er versendet nichts.',
        },
      ],
      related: {
        journeys: { label: 'Journeys', detail: 'Versionen, Auslöser und Schritte.' },
        approval: { label: 'Freigabe vor der Aktivierung', detail: 'Wie eine Journey-Version freigegeben wird.' },
      },
    },
    enterprise: {
      title: 'Kontrollen, die Sie prüfen können, verantwortet vom versendenden Unternehmen',
      description:
        'Trennung der Organisationen, Versandentscheidungen bei Marketingnachrichten, ein Versandschalter, der zunächst ausgeschaltet ist, und Rollenbegrenzungen für Administratoren und Mitglieder.',
      lede: 'Diese Seite beschreibt technische Kontrollen. Die rechtlichen Pflichten, die mit dem Versand verbunden sind, bleiben beim Unternehmen, das die Nachrichten versendet.',
      sections: [
        {
          heading: 'Trennung zwischen Organisationen',
          body: 'Jeder API-Schlüssel gehört zu einer Organisation, und eine Anfrage, die eine andere Organisation nennt, wird abgelehnt. Die Daten der Organisationen sind konstruktionsbedingt getrennt.',
        },
        {
          heading: 'Versandkontrollen',
          body: 'Einwilligung, Sperrliste, Ruhezeiten, Häufigkeit und Budgetgrenzen werden vor dem Versand einer Marketingnachricht geprüft. Für den echten Versand müssen außerdem die Bereitschaftspunkte erfasst sein. Der Versand für eine Organisation ist zunächst ausgeschaltet und kann jederzeit ausgeschaltet werden.',
        },
        {
          heading: 'Wer was ändern kann',
          body: 'Administratoren verwalten Versandeinstellungen, Vorlagen und Journeys. Mitglieder können Profile und Ergebnisse einsehen, aber keine Versandkontrollen ändern.',
        },
      ],
      related: {
        decisions: { label: 'Engage', detail: 'Die Versandentscheidung, Schritt für Schritt.' },
        developers: { label: 'Entwickler', detail: 'Die API und die Ausgabe der Schlüssel.' },
      },
    },
    wholesale: {
      title: 'Messaging-Infrastruktur wird über Partnerschaftsvereinbarungen besprochen',
      description: 'Partnerschaften für Messaging-Infrastruktur. Diese Seite veröffentlicht keine Abdeckung, Preise oder Zustellungszahlen.',
      lede: 'Messaging-Infrastruktur wird über schriftliche Partnerschaftsvereinbarungen angeboten. Diese Website veröffentlicht keine Abdeckung, Betreiber, Preise oder Zustellungszahlen.',
      sections: [
        {
          heading: 'So wird sie angeboten',
          body: 'Jede Vereinbarung wird schriftlich mit der kaufenden Partei getroffen. Es ist kein Self-Service-Checkout.',
        },
        {
          heading: 'Was diese Website nicht veröffentlicht',
          body: 'Abdeckung, Betreiber, Preise, Zustellungszahlen und eine öffentliche Anfrageoberfläche. Diese hängen von der Vereinbarung ab.',
        },
        {
          heading: 'Wie das mit Engage zusammenhängt',
          body: 'Engage ist Software, die ein Unternehmen für die eigenen Kunden nutzt. Infrastrukturpartnerschaften sind ein eigenes kommerzielles Thema.',
        },
      ],
      related: {
        engage: { label: 'Engage', detail: 'Der Arbeitsbereich für Kundeninteraktion.' },
      },
    },
  },
};
