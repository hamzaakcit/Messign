/**
 * Textes de la page Engage et de ses récits interactifs. Chaque bloc porte le nom de la section qu’il sert.
 * Le vocabulaire du comportement vérifié est conservé tel quel : une autorisation, un blocage, un report, une suspension,
 * une acceptation par le fournisseur et un rapport de livraison ultérieur sont des faits distincts, et aucune traduction ne doit les fusionner.
 * En attente de relecture par un locuteur natif.
 */
export const engage = {
  meta: {
    title: 'Messign Engage : profils, consentement, parcours et approbation',
    description:
      'Profils clients, historique de consentement, segments, modèles, parcours, approbation et la décision d’envoi qui contrôle les messages avant leur envoi.',
  },
  hero: {
    kicker: 'Messign Engage',
    title: 'Du contexte à un envoi maîtrisé.',
    lede: 'Les équipes travaillent avec le contexte client et le consentement. Les parcours ont besoin de l’approbation d’un administrateur avant d’être activés. Un message marketing est contrôlé au moment de son envoi, et une décision bloquée ou différée enregistre sa raison.',
    developer: 'Présentation pour les développeurs',
    howItWorks: 'Le fonctionnement d’une équipe',
  },
  heroStage: {
    label: 'Aperçu illustratif · données d’exemple',
    profile: {
      title: 'Profil client',
      value: 'Client d’exemple',
      externalId: 'ID externe',
      externalIdValue: 'customer-1001',
      consentLabel: 'Consentement marketing, e-mail :',
      consentValue: 'Non enregistré',
    },
    journey: {
      title: 'Parcours : message de relance',
      approved: 'Approuvé',
      approvedBy: 'par un administrateur',
      active: 'Actif',
      messageStep: 'Étape de message : e-mail, en file d’attente',
    },
    decision: {
      title: 'Décision d’envoi, au moment de l’envoi',
      blocked: 'Bloqué',
      reason: 'Un consentement marketing est requis avant l’envoi de ce message.',
    },
    caption:
      'L’ordre est l’approbation, puis l’activation, puis la décision d’envoi au moment de l’envoi. Les trois cartes décrivent le même client d’exemple.',
  },
  profiles: {
    kicker: 'Ce qu’une équipe organise',
    title: 'Un profil par client, avec son historique conservé.',
    text1:
      'Chaque client a un profil. Un profil conserve une adresse e-mail active et un numéro de téléphone actif. Lorsqu’une adresse ou un numéro change, l’ancienne valeur reste dans l’historique, afin que le client puisse toujours être retrouvé.',
    text2: 'Les profils sont ajoutés par import CSV ou par l’API.',
    label: 'Aperçu illustratif · données d’exemple',
    tablist: 'Contexte client',
    tabs: {
      profile: 'Profil',
      consent: 'Historique du consentement',
    },
    profilePanel: {
      title: 'Client d’exemple',
      note: 'Un exemple générique, et non un client réel.',
      facts: {
        externalId: 'ID externe',
        externalIdValue: 'customer-1001',
        email: 'E-mail (une adresse active)',
        emailValue: 'reader@example.com',
        earlier: 'Adresses précédentes',
        earlierValue: 'Une, conservée dans l’historique',
        consent: 'Consentement marketing, e-mail',
        consentValue: 'Retiré, d’après l’entrée de consentement la plus récente',
      },
    },
    consentPanel: {
      title: 'Historique du consentement, e-mail, marketing',
      sourceLabel: 'Source : {source}',
      statuses: {
        granted: 'Accordé',
        revoked: 'Retiré',
      },
      ledger: {
        revoked: {
          source: 'Lien de désinscription',
          note: 'Enregistré comme une nouvelle entrée. Retirer un consentement ne nécessite aucune preuve.',
        },
        granted: {
          source: 'Formulaire web',
          note: 'Un consentement accordé par un formulaire web enregistre sa preuve : la version de la politique, l’heure, et l’adresse IP ou le canal.',
        },
      },
      current: 'L’état actuel est la dernière entrée. Les entrées précédentes ne sont ni modifiées ni supprimées.',
    },
  },
  consent: {
    kicker: 'Consentement et historique client',
    title: 'Le consentement est enregistré comme un historique, il n’est pas écrasé.',
    text1:
      'Le consentement est enregistré pour chaque canal et chaque finalité, avec sa source, son heure et sa preuve. Un consentement qui ne provient pas d’IYS exige une preuve. Un retrait est également enregistré, et ne demande aucune preuve.',
    text2: 'Chaque modification reste dans l’historique du client, afin qu’une équipe puisse voir quand et comment le consentement a été donné ou retiré.',
    sourcesLabel: 'Sources de consentement que le produit enregistre',
    sources: ['IYS', 'Formulaire web', 'Import', 'API', 'Lien de désinscription', 'Mot-clé STOP'],
  },
  segments: {
    kicker: 'Segments',
    title: 'Un segment détermine qui un parcours atteint.',
    text1:
      'Un segment est une règle portant sur les attributs du client, l’historique des commandes, le consentement et les coordonnées. Une équipe peut voir combien de clients correspondent avant de publier une version du segment.',
    text2: 'Une exécution programmée du segment inscrit chaque client correspondant à un parcours, une fois par exécution.',
    exampleLabel: 'Exemple de règle · illustratif',
    rule: 'Clients ayant au moins une commande au cours des 30 derniers jours, et ayant accordé leur consentement e-mail.',
    note: 'L’aperçu compte les clients correspondants avant qu’une version soit publiée. Un client dont les données ont été effacées ne figure jamais dans un segment.',
  },
  templates: {
    kicker: 'Modèles',
    title: 'Un modèle renseigne ses variables, sinon il n’est pas envoyé.',
    text1:
      'Les modèles d’e-mail utilisent des variables. Une variable sans valeur interrompt le rendu : aucun message ne part avec un champ vide.',
    text2:
      'Un e-mail marketing doit comporter un lien de désinscription en un clic. Sans lui, la décision d’envoi refuse le message.',
    exampleLabel: 'Exemple de modèle · illustratif',
    note: 'Avec une valeur pour first_name, l’objet se complète. Sans valeur, la valeur par défaut est utilisée.',
  },
  journeys: {
    kicker: 'Construire le parcours',
    title: 'Un parcours est une suite d’étapes, chacune avec une seule fonction.',
    text: 'Un parcours a des versions. Une version comporte un déclencheur, ses étapes et, si besoin, un groupe témoin. Sélectionnez une étape pour voir ce qu’elle fait.',
    label: 'Séquence illustrative · données d’exemple',
    stepsLabel: 'Étapes du parcours',
    note: 'Un seul chemin illustré, à lire dans l’ordre. Les embranchements, les attentes d’événements et les groupes témoins ne sont pas représentés dans cette séquence.',
    steps: {
      trigger: {
        label: 'Déclencheur',
        example: 'Exemple : un événement de commande passée',
        purpose: 'Détermine quels clients entrent dans le parcours.',
        behaviour: [
          'Le déclencheur est un événement, un appel d’API, un attribut de date ou un segment.',
          'Un client déjà présent dans le parcours n’y est pas inscrit à nouveau. La réinscription est désactivée, sauf si le parcours l’autorise.',
          'Un déclencheur par segment inscrit chaque client correspondant une fois par exécution programmée.',
        ],
      },
      wait: {
        label: 'Attente',
        example: 'Exemple : attendre 60 minutes',
        purpose: 'Met en pause l’exécution du client avant l’étape suivante.',
        behaviour: [
          'Une attente fixe dure au moins une minute.',
          'Une attente d’événement prend fin lorsque l’événement arrive, ou lorsque son délai expire. Le parcours continue alors ou se termine, selon la configuration.',
        ],
      },
      message: {
        label: 'Message',
        example: 'Exemple : un e-mail à partir d’un modèle',
        purpose: 'Crée un message pour le client, à partir d’un modèle approuvé.',
        behaviour: [
          'Créer le message ne l’envoie pas. Le message est mis en file d’attente, et la porte d’envoi décide au moment de l’envoi.',
          'L’étape utilise l’unique compte actif de l’entreprise pour ce canal. Sans compte, ou avec plusieurs comptes, l’étape échoue au lieu de deviner.',
          'Un client du groupe témoin voit cette étape enregistrée comme exclue, et aucun message n’est créé.',
        ],
      },
      exit: {
        label: 'Sortie',
        example: 'Exemple : l’exécution se termine',
        purpose: 'Met fin à l’exécution du client dans ce parcours.',
        behaviour: ['L’exécution du client se termine ici. Un déclencheur ultérieur ne peut relancer le parcours que si la réinscription est autorisée.'],
      },
    },
  },
  approval: {
    kicker: 'Approbation avant activation',
    title: 'Rien ne s’exécute tant qu’un administrateur ne l’a pas approuvé et activé.',
    text: 'Une version de parcours doit être approuvée avant de pouvoir être activée. L’approbation et l’activation sont enregistrées avec leur auteur et leur date. Un parcours actif peut être désactivé à tout moment.',
    timelineLabel: 'Du brouillon à la décision d’envoi',
    moments: {
      draft: { title: 'Version en brouillon', text: 'Une équipe construit la version. Un brouillon n’exécute aucune étape.' },
      approval: { title: 'Approbation', text: 'Un administrateur approuve la version. L’auteur et l’heure sont enregistrés.' },
      activation: { title: 'Activation', text: 'La version devient active. L’activation est refusée tant que la version est encore un brouillon.' },
      dispatch: { title: 'Envoi du message', text: 'Un message en file d’attente atteint la porte d’envoi avant tout envoi.', note: 'Créer un message ne l’envoie pas.' },
      decision: { title: 'Décision d’envoi', text: 'La porte enregistre le résultat de ce message.', outcome: ' : {decision}' },
    },
    note: 'Pour cette version du parcours, rien ne s’exécute avant l’activation : ses étapes de message n’ont donc pas encore de décision. Les autres parcours et messages ont leurs propres décisions.',
  },
  decisions: {
    kicker: 'Décision d’envoi',
    title: 'Un message marketing n’est envoyé qu’après qu’une décision d’envoi l’a autorisé.',
    text: 'Choisissez un résultat pour voir ce que la porte enregistre pour un message d’exemple.',
    label: 'Aperçu illustratif · données d’exemple',
    groupLabel: 'Résultat à examiner',
    codeLabel: 'Code : {code}',
    reasonsHeading: 'Raisons enregistrées',
    noReasons: 'Aucune raison n’est listée. La décision porte le code allowed et une liste de raisons vide.',
    messageLabel: 'Message :',
    inspectHeading: 'Ce que l’équipe peut consulter ensuite',
    consentInForce: 'Consentement en vigueur au moment de la décision : {consent}',
    checksHeading: 'Ce que vérifie la décision d’envoi',
    checks: [
      'Avant l’envoi d’un message, la décision d’envoi vérifie les suppressions et le plafond budgétaire.',
      'Avant l’envoi d’un message marketing, elle vérifie aussi le consentement du client, les heures de silence et le plafond de fréquence.',
      'Pour un envoi réel, elle vérifie aussi les éléments de préparation.',
      'Un message qui échoue à une vérification est bloqué. Les heures de silence et la limite WhatsApp de 24 heures par destinataire peuvent le mettre en attente à la place.',
      'Le journal du client enregistre chaque décision, avec les raisons de tout blocage ou report. Une entreprise peut désactiver son envoi à tout moment.',
    ],
    hold: 'Tant que l’envoi est désactivé, rien n’est transmis et aucune ligne de décision n’est écrite. Il s’agit d’une suspension, non d’une décision.',
    outcomes: {
      blocked: {
        button: 'Bloqué : aucun consentement marketing',
        decision: 'Bloqué',
        code: 'no_consent',
        reasons: ['Consentement : aucun consentement marketing n’est enregistré pour ce client et ce canal.'],
        messageStatus: 'Bloqué. Le message n’est pas envoyé.',
        consent: 'Aucun enregistré',
        trail: [
          'Décision : deny, code no_consent, avec sa raison listée',
          'Événement du message : bloqué, avec le même code',
          'Étape de message : le message a été créé en file d’attente avant l’exécution de la vérification',
        ],
      },
      defer: {
        button: 'Différé : heures de silence',
        decision: 'Différé',
        code: 'quiet_hours',
        reasons: ['Heures de silence : les heures de silence de l’entreprise sont en cours, dans son fuseau horaire.'],
        retry: 'Heure de nouvelle tentative : la fin des heures de silence, enregistrée avec la décision.',
        messageStatus: 'Toujours en file d’attente. Il est vérifié à nouveau à l’heure de nouvelle tentative.',
        consent: 'Accordé (entrée d’exemple)',
        trail: [
          'Décision : defer, code quiet_hours, avec l’heure de nouvelle tentative enregistrée',
          'Message : toujours en file d’attente. Aucun événement de message n’est écrit pour un report',
          'Étape de message : le message a été créé en file d’attente',
        ],
      },
      allow: {
        button: 'Autorisé : toutes les vérifications sont satisfaites',
        decision: 'Autorisé',
        code: 'allowed',
        messageStatus: 'Autorisé à l’envoi. L’envoi est tenté ensuite, et son résultat est enregistré séparément.',
        note: 'Une décision autorisée ne prouve pas que le fournisseur a accepté le message, ni qu’il a été livré.',
        consent: 'Accordé (entrée d’exemple)',
        trail: [
          'Décision : allow, code allowed, avec une liste de raisons vide',
          'Tentative d’envoi : enregistrée comme envoyée seulement si le fournisseur accepte. Sinon, une nouvelle tentative ou un échec est enregistré',
          'Rapport de livraison : un rapport distinct du fournisseur, s’il arrive plus tard',
        ],
      },
    },
  },
  email: {
    kicker: 'E-mail',
    title: 'L’e-mail part du propre compte de l’entreprise, avec une désinscription en un clic.',
    flowLabel: 'Le parcours d’un e-mail marketing dans Engage',
    steps: {
      account: { title: 'Compte', text: 'L’entreprise connecte son compte e-mail. L’e-mail est envoyé depuis ce compte.' },
      template: { title: 'Modèle', text: 'Un e-mail marketing comporte un lien de désinscription en un clic.' },
      decision: {
        title: 'Décision d’envoi',
        text: 'Un e-mail marketing sans ce lien est refusé. L’envoi réel vérifie aussi les éléments de préparation enregistrés pour l’entreprise.',
      },
      feedback: {
        title: 'Retours',
        text: 'Les rapports de rebond et de plainte arrivent par un webhook signé. Une adresse est supprimée lorsqu’un rapport l’indique.',
      },
    },
    note: 'L’envoi réel nécessite des éléments de préparation enregistrés pour l’entreprise. Cette page n’affirme pas que l’envoi réel est disponible.',
  },
  closing: {
    kicker: 'Suite',
    title: 'Lisez la présentation pour les développeurs, ou connectez-vous à votre espace de travail.',
    navLabel: 'Étapes suivantes',
    developer: 'Présentation pour les développeurs',
    login: 'Connectez-vous à votre espace de travail',
    howItWorks: 'Le fonctionnement d’une équipe',
  },
};
