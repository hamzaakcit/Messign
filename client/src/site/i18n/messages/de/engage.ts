/**
 * Texte der Engage-Seite und ihrer interaktiven Geschichten. Jeder Block trägt den Namen des Abschnitts, dem er dient.
 * Der Wortlaut des geprüften Verhaltens bleibt erhalten: eine Zulassung, eine Blockierung, eine Zurückstellung, eine Zurückhaltung,
 * eine Annahme durch den Anbieter und ein späterer Zustellbericht sind getrennte Tatsachen, und keine Übersetzung darf sie zusammenführen.
 * Noch ohne Prüfung durch eine Muttersprachlerin bzw. einen Muttersprachler.
 */
export const engage = {
  meta: {
    title: 'Messign Engage: Profile, Einwilligung, Journeys und Freigabe',
    description:
      'Kundenprofile, Einwilligungsverlauf, Segmente, Vorlagen, Journeys, Freigabe und die Versandentscheidung, die Nachrichten vor dem Versand prüft.',
  },
  hero: {
    kicker: 'Messign Engage',
    title: 'Vom Kontext zu einem kontrollierten Versand.',
    lede: 'Teams arbeiten mit dem Kundenkontext und der Einwilligung. Journeys brauchen die Freigabe eines Administrators, bevor sie aktiviert werden können. Eine Marketingnachricht wird beim Versand geprüft, und eine blockierte oder zurückgestellte Entscheidung erfasst ihren Grund.',
    developer: 'Übersicht für Entwickler',
    howItWorks: 'So arbeitet ein Team',
  },
  heroStage: {
    label: 'Illustrative Vorschau · Beispieldaten',
    profile: {
      title: 'Kundenprofil',
      value: 'Beispielkunde',
      externalId: 'Externe ID',
      externalIdValue: 'customer-1001',
      consentLabel: 'Marketing-Einwilligung, E-Mail:',
      consentValue: 'Nicht erfasst',
    },
    journey: {
      title: 'Journey: Folgenachricht',
      approved: 'Freigegeben',
      approvedBy: 'durch einen Administrator',
      active: 'Aktiv',
      messageStep: 'Nachrichtenschritt: E-Mail, in der Warteschlange',
    },
    decision: {
      title: 'Versandentscheidung, beim Versand',
      blocked: 'Blockiert',
      reason: 'Vor dem Versand dieser Nachricht ist eine Marketing-Einwilligung erforderlich.',
    },
    caption:
      'Die Reihenfolge lautet: Freigabe, dann Aktivierung, dann die Versandentscheidung beim Versand. Die drei Karten beschreiben denselben Beispielkunden.',
  },
  profiles: {
    kicker: 'Was ein Team organisiert',
    title: 'Ein Profil pro Kunde, mit erhaltenem Verlauf.',
    text1:
      'Jeder Kunde hat ein Profil. Ein Profil behält eine aktive E-Mail-Adresse und eine aktive Telefonnummer. Wenn sich eine Adresse oder Nummer ändert, bleibt der frühere Wert im Verlauf erhalten, damit der Kunde weiterhin zugeordnet werden kann.',
    text2: 'Profile werden per CSV-Import oder über die API angelegt.',
    label: 'Illustrative Vorschau · Beispieldaten',
    tablist: 'Kundenkontext',
    tabs: {
      profile: 'Profil',
      consent: 'Einwilligungsverlauf',
    },
    profilePanel: {
      title: 'Beispielkunde',
      note: 'Ein generisches Beispiel, kein echter Kunde.',
      facts: {
        externalId: 'Externe ID',
        externalIdValue: 'customer-1001',
        email: 'E-Mail (eine aktive Adresse)',
        emailValue: 'reader@example.com',
        earlier: 'Frühere Adressen',
        earlierValue: 'Eine, als Verlauf erhalten',
        consent: 'Marketing-Einwilligung, E-Mail',
        consentValue: 'Widerrufen, laut dem neuesten Einwilligungseintrag',
      },
    },
    consentPanel: {
      title: 'Einwilligungsverlauf, E-Mail, Marketing',
      sourceLabel: 'Quelle: {source}',
      statuses: {
        granted: 'Erteilt',
        revoked: 'Widerrufen',
      },
      ledger: {
        revoked: {
          source: 'Abmeldelink',
          note: 'Wird als neuer Eintrag erfasst. Für einen Widerruf ist kein Nachweis nötig.',
        },
        granted: {
          source: 'Webformular',
          note: 'Eine Erteilung über ein Webformular erfasst ihren Nachweis: die Version der Richtlinie, den Zeitpunkt und die IP-Adresse oder den Kanal.',
        },
      },
      current: 'Der aktuelle Stand ist der neueste Eintrag. Frühere Einträge werden nicht bearbeitet oder entfernt.',
    },
  },
  consent: {
    kicker: 'Einwilligung und Kundenverlauf',
    title: 'Die Einwilligung wird als Verlauf erfasst, nicht überschrieben.',
    text1:
      'Die Einwilligung wird für jeden Kanal und jeden Zweck erfasst, mit ihrer Quelle, ihrem Zeitpunkt und ihrem Nachweis. Eine Einwilligung, die nicht über IYS erfolgt ist, braucht einen Nachweis. Ein Widerruf wird ebenfalls erfasst und braucht keinen Nachweis.',
    text2: 'Jede Änderung bleibt im Verlauf des Kunden erhalten, damit ein Team sehen kann, wann und wie eine Einwilligung erteilt oder widerrufen wurde.',
    sourcesLabel: 'Einwilligungsquellen, die das Produkt erfasst',
    sources: ['IYS', 'Webformular', 'Import', 'API', 'Abmeldelink', 'STOP-Schlüsselwort'],
  },
  segments: {
    kicker: 'Segmente',
    title: 'Ein Segment bestimmt, wen eine Journey erreicht.',
    text1:
      'Ein Segment ist eine Regel über Kundenattribute, Bestellverlauf, Einwilligung und Kontaktdaten. Ein Team kann vor der Veröffentlichung einer Segmentversion sehen, wie viele Kunden zutreffen.',
    text2: 'Ein geplanter Segmentlauf fügt jeden zutreffenden Kunden pro Lauf einmal einer Journey hinzu.',
    exampleLabel: 'Beispielregel · illustrativ',
    rule: 'Kunden mit mindestens einer Bestellung in den letzten 30 Tagen und erteilter E-Mail-Einwilligung.',
    note: 'Die Vorschau zählt die zutreffenden Kunden, bevor eine Version veröffentlicht wird. Ein Kunde, dessen Daten gelöscht wurden, ist nie in einem Segment enthalten.',
  },
  templates: {
    kicker: 'Vorlagen',
    title: 'Eine Vorlage füllt ihre Variablen, oder sie wird nicht versendet.',
    text1:
      'E-Mail-Vorlagen verwenden Variablen. Eine Variable ohne Wert stoppt die Darstellung, sodass keine Nachricht mit einem leeren Feld versendet wird.',
    text2:
      'Eine Marketing-E-Mail muss einen Abmeldelink mit einem Klick enthalten. Ohne ihn lehnt die Versandentscheidung die Nachricht ab.',
    exampleLabel: 'Beispielvorlage · illustrativ',
    note: 'Mit einem Wert für first_name wird der Betreff ausgefüllt. Ohne Wert wird der Standardwert verwendet.',
  },
  journeys: {
    kicker: 'Journey aufbauen',
    title: 'Eine Journey ist eine Folge von Schritten, jeder mit einer Aufgabe.',
    text: 'Eine Journey hat Versionen. Eine Version hat einen Auslöser, ihre Schritte und optional eine Haltegruppe. Wählen Sie einen Schritt, um zu sehen, was er tut.',
    label: 'Illustrative Abfolge · Beispieldaten',
    stepsLabel: 'Schritte der Journey',
    note: 'Ein einzelner illustrierter Weg, in der Reihenfolge zu lesen. Verzweigungen, Wartezeiten auf Ereignisse und Haltegruppen sind in dieser Abfolge nicht dargestellt.',
    steps: {
      trigger: {
        label: 'Auslöser',
        example: 'Beispiel: ein Ereignis „Bestellung aufgegeben“',
        purpose: 'Entscheidet, welche Kunden die Journey starten.',
        behaviour: [
          'Der Auslöser ist ein Ereignis, ein API-Aufruf, ein Datumsattribut oder ein Segment.',
          'Ein Kunde, der bereits in der Journey ist, wird nicht erneut eingeschrieben. Eine erneute Einschreibung ist aus, sofern die Journey sie nicht erlaubt.',
          'Ein Segmentauslöser schreibt jeden zutreffenden Kunden pro geplantem Lauf einmal ein.',
        ],
      },
      wait: {
        label: 'Wartezeit',
        example: 'Beispiel: 60 Minuten warten',
        purpose: 'Hält den Lauf des Kunden vor dem nächsten Schritt an.',
        behaviour: [
          'Eine feste Wartezeit beträgt mindestens eine Minute.',
          'Eine Wartezeit auf ein Ereignis endet, wenn das Ereignis eintrifft oder seine Frist abläuft. Dann läuft die Journey weiter oder endet, je nach Konfiguration.',
        ],
      },
      message: {
        label: 'Nachricht',
        example: 'Beispiel: eine E-Mail aus einer Vorlage',
        purpose: 'Erstellt eine Nachricht für den Kunden aus einer freigegebenen Vorlage.',
        behaviour: [
          'Das Erstellen der Nachricht versendet sie nicht. Die Nachricht wird in die Warteschlange gestellt, und das Versandtor entscheidet beim Versand.',
          'Der Schritt nutzt das einzige aktive Konto des Unternehmens für diesen Kanal. Ohne Konto oder mit mehreren Konten schlägt der Schritt fehl, statt zu raten.',
          'Ein Kunde in der Haltegruppe hat diesen Schritt als zurückgehalten erfasst, und es wird keine Nachricht erstellt.',
        ],
      },
      exit: {
        label: 'Ausgang',
        example: 'Beispiel: der Lauf endet',
        purpose: 'Beendet den Lauf des Kunden in dieser Journey.',
        behaviour: ['Der Lauf des Kunden endet hier. Ein späterer Auslöser kann die Journey nur neu starten, wenn die erneute Einschreibung erlaubt ist.'],
      },
    },
  },
  approval: {
    kicker: 'Freigabe vor der Aktivierung',
    title: 'Nichts läuft, bis ein Administrator es freigegeben und aktiviert hat.',
    text: 'Eine Journey-Version muss freigegeben werden, bevor sie aktiviert werden kann. Die Freigabe und die Aktivierung werden mit Person und Zeitpunkt erfasst. Eine aktive Journey kann jederzeit deaktiviert werden.',
    timelineLabel: 'Vom Entwurf bis zur Versandentscheidung',
    moments: {
      draft: { title: 'Entwurfsversion', text: 'Ein Team erstellt die Version. Ein Entwurf führt keine Schritte aus.' },
      approval: { title: 'Freigabe', text: 'Ein Administrator gibt die Version frei. Person und Zeitpunkt werden erfasst.' },
      activation: { title: 'Aktivierung', text: 'Die Version wird aktiv. Die Aktivierung wird abgelehnt, solange die Version noch ein Entwurf ist.' },
      dispatch: { title: 'Versand der Nachricht', text: 'Eine Nachricht in der Warteschlange erreicht das Versandtor, bevor etwas versendet wird.', note: 'Das Erstellen einer Nachricht versendet sie nicht.' },
      decision: { title: 'Versandentscheidung', text: 'Das Tor erfasst das Ergebnis für diese Nachricht.', outcome: ': {decision}' },
    },
    note: 'Für diese Journey-Version läuft vor der Aktivierung nichts, daher haben ihre Nachrichtenschritte noch keine Entscheidungen. Andere Journeys und Nachrichten haben eigene Entscheidungen.',
  },
  decisions: {
    kicker: 'Versandentscheidung',
    title: 'Eine Marketingnachricht wird nur versendet, wenn eine Versandentscheidung es zulässt.',
    text: 'Wählen Sie ein Ergebnis, um zu sehen, was das Tor für eine Beispielnachricht erfasst.',
    label: 'Illustrative Vorschau · Beispieldaten',
    groupLabel: 'Zu prüfendes Ergebnis',
    codeLabel: 'Code: {code}',
    reasonsHeading: 'Erfasste Gründe',
    noReasons: 'Es sind keine Gründe aufgeführt. Die Entscheidung trägt den Code allowed und eine leere Liste von Gründen.',
    messageLabel: 'Nachricht:',
    inspectHeading: 'Was das Team danach prüfen kann',
    consentInForce: 'Zum Zeitpunkt der Entscheidung gültige Einwilligung: {consent}',
    checksHeading: 'Was die Versandentscheidung prüft',
    checks: [
      'Vor dem Versand einer Nachricht prüft die Versandentscheidung Unterdrückungen und die Budgetgrenze.',
      'Vor dem Versand einer Marketingnachricht prüft sie außerdem die Einwilligung des Kunden, die Ruhezeiten und die Häufigkeitsgrenze.',
      'Für den echten Versand prüft sie zusätzlich die Bereitschaftspunkte.',
      'Eine Nachricht, die eine Prüfung nicht besteht, wird blockiert. Ruhezeiten und das WhatsApp-Limit von 24 Stunden je Empfänger können sie stattdessen zurückstellen.',
      'Der Verlauf des Kunden erfasst jede Entscheidung mit den Gründen für jede Blockierung oder Zurückstellung. Ein Unternehmen kann seinen Versand jederzeit ausschalten.',
    ],
    hold: 'Solange der Versand ausgeschaltet ist, wird nichts versendet und keine Entscheidungszeile geschrieben. Das ist eine Zurückhaltung, keine Entscheidung.',
    outcomes: {
      blocked: {
        button: 'Blockiert: keine Marketing-Einwilligung',
        decision: 'Blockiert',
        code: 'no_consent',
        reasons: ['Einwilligung: Für diesen Kunden und Kanal ist keine Marketing-Einwilligung erfasst.'],
        messageStatus: 'Blockiert. Die Nachricht wird nicht versendet.',
        consent: 'Keine erfasst',
        trail: [
          'Entscheidung: deny, Code no_consent, mit aufgeführtem Grund',
          'Nachrichtenereignis: blockiert, mit demselben Code',
          'Nachrichtenschritt: Die Nachricht wurde als eingereiht erstellt, bevor die Prüfung lief',
        ],
      },
      defer: {
        button: 'Zurückgestellt: Ruhezeiten',
        decision: 'Zurückgestellt',
        code: 'quiet_hours',
        reasons: ['Ruhezeiten: Die Ruhezeiten des Unternehmens laufen, in seiner Zeitzone.'],
        retry: 'Neuversuch um: das Ende der Ruhezeiten, mit der Entscheidung erfasst.',
        messageStatus: 'Weiterhin in der Warteschlange. Sie wird zum Neuversuchszeitpunkt erneut geprüft.',
        consent: 'Erteilt (Beispieleintrag)',
        trail: [
          'Entscheidung: defer, Code quiet_hours, mit dem erfassten Neuversuchszeitpunkt',
          'Nachricht: weiterhin in der Warteschlange. Für eine Zurückstellung wird kein Nachrichtenereignis geschrieben',
          'Nachrichtenschritt: Die Nachricht wurde als eingereiht erstellt',
        ],
      },
      allow: {
        button: 'Zugelassen: alle Prüfungen bestanden',
        decision: 'Zugelassen',
        code: 'allowed',
        messageStatus: 'Zum Versand zugelassen. Der Versand wird anschließend versucht, und sein Ergebnis wird getrennt erfasst.',
        note: 'Eine zugelassene Entscheidung belegt nicht, dass der Anbieter die Nachricht angenommen hat oder dass sie zugestellt wurde.',
        consent: 'Erteilt (Beispieleintrag)',
        trail: [
          'Entscheidung: allow, Code allowed, mit einer leeren Liste von Gründen',
          'Versuch: wird nur als gesendet erfasst, wenn der Anbieter annimmt. Andernfalls werden ein Neuversuch oder ein Fehler erfasst',
          'Zustellbericht: ein separater Bericht des Anbieters, falls er später eintrifft',
        ],
      },
    },
  },
  email: {
    kicker: 'E-Mail',
    title: 'Die E-Mail wird über das eigene Konto des Unternehmens versendet, mit Abmeldung per Klick.',
    flowLabel: 'Wie eine Marketing-E-Mail durch Engage läuft',
    steps: {
      account: { title: 'Konto', text: 'Das Unternehmen verbindet sein E-Mail-Konto. Die E-Mail wird über dieses Konto versendet.' },
      template: { title: 'Vorlage', text: 'Eine Marketing-E-Mail enthält einen Abmeldelink mit einem Klick.' },
      decision: {
        title: 'Versandentscheidung',
        text: 'Eine Marketing-E-Mail ohne diesen Link wird abgelehnt. Der echte Versand prüft außerdem die für das Unternehmen erfassten Bereitschaftspunkte.',
      },
      feedback: {
        title: 'Rückmeldungen',
        text: 'Berichte über Rückläufer und Beschwerden kommen über einen signierten Webhook. Eine Adresse wird unterdrückt, wenn ein Bericht dies besagt.',
      },
    },
    note: 'Der echte Versand braucht für das Unternehmen erfasste Bereitschaftspunkte. Diese Seite behauptet nicht, dass der echte Versand verfügbar ist.',
  },
  closing: {
    kicker: 'Weiter',
    title: 'Lesen Sie die Übersicht für Entwickler oder melden Sie sich bei Ihrem Arbeitsbereich an.',
    navLabel: 'Nächste Schritte',
    developer: 'Übersicht für Entwickler',
    login: 'Bei Ihrem Arbeitsbereich anmelden',
    howItWorks: 'So arbeitet ein Team',
  },
};
