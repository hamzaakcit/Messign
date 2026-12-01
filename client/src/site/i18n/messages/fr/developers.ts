import type { RichText } from '../../rich';

/**
 * Textes de la page développeurs, de l’explorateur de requêtes et du parcours d’une requête. Le code en ligne est écrit sous
 * forme de parties RichText : une chaîne, ou { code } pour un segment rendu en <code>. Les corps de requête, le JSON, les
 * chemins et l’hôte de remplacement ne figurent pas ici : ce sont du code, et ils ne sont pas traduits (../../../developers/examples.ts).
 * En attente de relecture par un locuteur natif.
 */
export const developers = {
  meta: {
    title: 'Développeurs Messign : présentation de l’API',
    description: 'Les titulaires de clés autorisés peuvent créer ou mettre à jour des profils clients, enregistrer des événements et déclencher des parcours via l’API Messign.',
  },
  hero: {
    kicker: 'Développeurs',
    title: 'Envoyez des profils, des événements et des déclencheurs de parcours depuis votre système.',
    lede: 'L’API Messign Engage accepte des profils clients, des enregistrements de consentement, des événements et des déclencheurs de parcours. Chaque requête porte une clé d’API, et chaque clé appartient à une seule organisation.',
    engage: 'Découvrir comment une équipe travaille dans Engage',
    api: 'Lire la présentation de l’API',
  },
  api: {
    kicker: 'Présentation de l’API',
    title: 'Trois opérations POST en JSON, chacune avec ses propres règles.',
    intro: [
      'Envoyez la clé dans l’en-tête ',
      { code: 'x-api-key' },
      '. Choisissez une opération pour voir sa requête, ses réponses et ce qu’il faut savoir. Les exemples sont du texte sur cette page. Sélectionner un exemple n’envoie rien.',
    ] as RichText,
    errorsTitle: 'Erreurs que peut renvoyer toute opération',
    errorRegion: 'Erreur {status}',
    errors: [
      'Clé d’API absente, ou clé mal formée',
      'Une clé inconnue ou révoquée',
      'La clé n’a pas la portée nécessaire à cette opération',
      'Un champ est invalide, ou le corps contient un champ inconnu comme organization_id',
      'La clé dépasse sa limite de requêtes',
    ],
  },
  explorer: {
    label: 'Exemples illustratifs · rien ici n’appelle l’API',
    group: 'Opération',
    endpoint: 'Adresse {method}',
    requestTitle: 'Requête',
    requestRegion: 'Exemple de requête',
    copy: 'Copier la requête',
    responsesTitle: 'Réponses',
    responseRegion: 'Réponse {status} : {label}',
    notesTitle: 'Ce qu’il faut savoir',
    scopeNote: [
      'Hôte de remplacement à titre illustratif ; l’origine de l’API n’est pas publiée ici. Portée requise : ',
      { codeSlot: 'scope' },
      '.',
    ] as RichText,
    copyStatus: {
      copied: 'L’exemple de requête a été copié.',
      failed: 'La copie n’a pas fonctionné dans ce navigateur. Sélectionnez le texte pour le copier.',
      unavailable: 'La copie n’est pas disponible dans ce navigateur. Sélectionnez le texte pour le copier.',
    },
    operations: {
      profile: {
        button: 'Profil',
        purpose: 'Crée ou met à jour un profil client, identifié par votre propre identifiant client.',
        responses: ['Profil tel qu’il est enregistré', 'Un consentement accordé sans preuve'],
        notes: [
          'Une adresse e-mail ou un téléphone modifié conserve l’ancienne valeur dans l’historique.',
          'Un consentement accordé depuis web, api ou import exige une preuve. Un retrait n’en exige aucune.',
          'Les attributs sont fusionnés. Une valeur null supprime cet attribut.',
        ],
      },
      event: {
        button: 'Événement',
        purpose: 'Enregistre jusqu’à 500 événements clients en une seule requête. Chaque événement est enregistré une fois par identifiant d’événement client.',
        responses: ['Accepté', 'La même requête une nouvelle fois'],
        notes: [
          'Un client_event_id répété est reconnu et n’est enregistré qu’une fois. Rien n’est enregistré pour la répétition.',
          'Un événement pour un profil inexistant est rejeté pour cet événement seul. Créez d’abord le profil.',
          'Les noms d’événements sont en lower_snake_case. Un lot de plus de 500 événements renvoie une erreur 400.',
        ],
      },
      trigger: {
        button: 'Déclencheur de parcours',
        purpose: 'Démarre un parcours déclenché par l’API pour un client. La clé d’idempotence rend une nouvelle tentative sans risque.',
        responses: ['Inscrit', 'La même clé et la même requête une nouvelle fois', 'Le client est déjà dans le parcours', 'La même clé avec une requête différente'],
        notes: [
          '{key} est la clé du parcours. Il doit s’agir d’un parcours actif dont le déclencheur est l’API.',
          'Une requête répétée avec la même clé d’idempotence renvoie la première réponse, même si le parcours a changé depuis.',
          'Un parcours inconnu renvoie une erreur 404. Un parcours qui n’est pas déclenché par l’API renvoie une erreur 409.',
        ],
      },
    },
  },
  tenant: {
    kicker: 'Authentification et organisations',
    title: 'Chaque requête est liée à l’organisation de sa clé.',
    flowLabel: 'Comment une requête est vérifiée',
    steps: {
      key: {
        label: 'Clé d’API',
        text: ['Envoyée dans l’en-tête ', { code: 'x-api-key' }, '. Une clé absente, mal formée, inconnue ou révoquée est refusée avec 401.'] as RichText,
      },
      scope: {
        label: 'Portée de l’organisation',
        text: 'L’organisation provient de l’enregistrement de la clé. Elle ne provient jamais du corps ni des en-têtes. Un corps qui nomme une organisation est refusé avec 400.',
      },
      permitted: {
        label: 'Requête autorisée',
        text: [
          'Chaque clé porte des portées. Les profils et les événements nécessitent ',
          { code: 'ingest' },
          '. Les déclencheurs de parcours nécessitent ',
          { code: 'journeys:trigger' },
          '. Une portée manquante est refusée avec 403.',
        ] as RichText,
      },
    },
    rulesTitle: 'Un comportement sur lequel vous pouvez compter',
    rules: {
      profiles: {
        label: 'Profils',
        text: 'Une adresse e-mail et un téléphone actifs par profil. Une valeur modifiée conserve l’ancienne dans l’historique.',
      },
      events: {
        label: 'Événements',
        text: ['Un ', { code: 'client_event_id' }, ' est enregistré une seule fois. Une répétition renvoie ', { code: 'duplicate' }, ' et n’enregistre rien.'] as RichText,
      },
      triggers: {
        label: 'Déclencheurs de parcours',
        text: 'Une inscription par clé d’idempotence. La même requête une nouvelle fois renvoie la première réponse. Une requête différente avec la même clé est refusée avec 409.',
      },
      tenants: {
        label: 'Organisations',
        text: 'Une clé d’une organisation ne peut pas déclencher un parcours, ni enregistrer un événement pour un profil, dans une autre organisation. Les tests couvrent ces deux cas.',
      },
    },
    keyNote: 'Les clés sont émises pour une organisation par un administrateur de la plateforme. Cette page n’émet aucune clé et n’en affiche aucune.',
  },
  integrations: {
    kicker: 'Intégrations',
    title: 'Ce que l’API écrit est ce qu’Engage affiche.',
    text: 'Les profils, le consentement et les événements envoyés par l’API deviennent les enregistrements d’Engage : le profil du client, l’historique du consentement et les inscriptions aux parcours. Un événement accepté incite aussi le moteur de parcours à l’évaluer.',
    items: {
      email: {
        title: 'E-mail',
        text: 'Envoyé depuis un compte e-mail que l’entreprise connecte. Les rapports de rebond et de plainte arrivent par un webhook signé, et une adresse est supprimée lorsqu’un rapport l’indique. L’envoi réel nécessite des éléments de préparation enregistrés pour l’entreprise.',
      },
      whatsapp: {
        title: 'WhatsApp',
        text: 'Les messages utilisent des modèles enregistrés sur le compte WhatsApp Business de l’entreprise. La configuration se fait par entreprise. La vérification réelle avec le compte d’une entreprise est une étape de configuration, et non une propriété de cette page.',
      },
      csv: {
        title: 'Import CSV',
        text: 'Un administrateur de l’organisation importe des profils avec leurs preuves de consentement, ainsi que des commandes. L’import nécessite une session d’administrateur, et non une clé d’API.',
      },
    },
  },
  docs: {
    kicker: 'Documentation',
    title: 'Le contrat est accessible aux titulaires de clés. Aucun site de documentation public n’est publié.',
    text: 'Le contrat de l’API est un document OpenAPI. Les titulaires de clés autorisés peuvent le lire depuis le service de l’API. Aucun site de documentation public n’est publié, cette page n’en renvoie donc aucun.',
  },
  closing: {
    kicker: 'Suite',
    title: 'Découvrez le flux de travail alimenté par ces requêtes, ou connectez-vous à votre espace de travail.',
    navLabel: 'Étapes suivantes',
    engage: 'Le fonctionnement d’une équipe dans Engage',
    journeys: 'Parcours et déclencheurs',
    about: 'À propos de Messign',
    login: 'Connectez-vous à votre espace de travail',
  },
  path: {
    label: 'Parcours illustratif d’une requête · données d’exemple',
    steps: [
      { title: 'Votre application', text: 'Envoie une requête avec une clé d’API dans l’en-tête x-api-key.' },
      {
        title: 'Requête autorisée',
        text: 'La clé est vérifiée. Une clé absente ou révoquée est refusée avec 401. Une clé sans la portée nécessaire est refusée avec 403.',
      },
      {
        title: 'Opération limitée à l’organisation',
        text: 'L’opération s’exécute pour l’organisation de la clé. Le corps de la requête ne peut pas en nommer une autre.',
      },
      {
        title: 'Réponse',
        text: 'Un corps JSON et un code d’état : 200 ou 202 en cas de succès, 400 pour un champ invalide.',
      },
    ],
    caption: 'Une requête, de votre système jusqu’à un résultat limité à une organisation. Les étapes s’enchaînent dans l’ordre.',
  },
};
