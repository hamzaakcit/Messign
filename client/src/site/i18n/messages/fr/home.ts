/** Textes de la page d’accueil. Les exemples de code ne figurent pas ici : ils ne sont pas traduits (../../../compositions.tsx). En attente de relecture par un locuteur natif. */
export const home = {
  cinema: {
    title: "L’histoire d’Alex",
    reminder: "Alex, tes baskets sont toujours dans ton panier.",
    buyNow: "Acheter",
    replay: "Revoir l’histoire",
    shoeReminder: "La Sapphire Runner vous attend toujours.",
    summary: "Alex laisse une paire de baskets, reçoit un rappel et revient pour finaliser sa commande.",
    placeOrder: "Passer la commande",
    confirmed: "Commande confirmée",
    poweredBy: "Propulsé par Messign",
    variant: "Saphir / Orange · US 6",
    choose: "Par quel canal souhaitez-vous commencer ?",
    demo: "Exemple de récupération de panier",
    back: "Retour aux canaux",
    email: "E-mail",
    popup: "Fenêtre contextuelle",
    push: "Notifications push",
    voice: "Appel vocal",
  },
  meta: {
    title: 'Messign : messages clients, approuvés avant leur envoi',
    description:
      'Créez des parcours clients, faites-les approuver par votre équipe et consultez chaque décision d’envoi enregistrée, ainsi que les raisons de tout blocage ou report.',
  },
  hero: {
    kicker: 'Engagement client',
    title: 'Des messages clients, approuvés avant leur envoi.',
    lede: 'Créez des parcours pour vos clients, faites-les approuver par votre équipe et consultez chaque décision d’envoi enregistrée, ainsi que les raisons de tout blocage ou report.',
    explore: 'Découvrir Engage',
    howItWorks: 'Voir comment cela fonctionne',
  },
  workflow: {
    kicker: 'Le fonctionnement d’une équipe',
    title: 'Du profil client à un message approuvé.',
    lede: 'Sept étapes, dans l’ordre où l’équipe les utilise. Chaque étape ouvre sa section de la page Engage.',
    steps: {
      profiles: { title: 'Profil', text: 'Une fiche par client, avec son historique.' },
      consent: { title: 'Consentement', text: 'Enregistré pour chaque canal et chaque finalité.' },
      segments: { title: 'Segment', text: 'Règles fondées sur les attributs et l’historique des commandes.' },
      templates: {
        title: 'Modèle',
        text: 'Les variables sont renseignées à la création du message. Un message qui ne peut pas être complété est bloqué, il n’est pas envoyé vide.',
      },
      journeys: { title: 'Parcours', text: 'Versions, déclencheurs, attentes et embranchements.' },
      approval: { title: 'Approbation', text: 'Requise avant l’activation d’un parcours.' },
      'send-decisions': { title: 'Décision d’envoi', text: 'Autorisé, bloqué ou différé. Chaque décision est enregistrée.' },
    },
  },
  principles: {
    kicker: 'Maîtrise',
    title: 'Préparer, approuver, expliquer.',
    items: {
      prepare: { title: 'Préparer', text: 'Une équipe prépare le contexte du client, le segment, le modèle et le parcours.' },
      approve: { title: 'Approuver', text: 'Un parcours attend la validation d’un administrateur avant de pouvoir être activé.' },
      explain: {
        title: 'Expliquer',
        text: 'La décision d’envoi indique si un message marketing peut être envoyé, et donne la raison lorsqu’il est bloqué ou différé.',
      },
    },
    sender:
      'L’entreprise qui utilise Messign est l’expéditeur. Ses comptes d’envoi et leurs identifiants lui appartiennent. L’envoi pour une entreprise démarre désactivé, et peut être désactivé à tout moment.',
  },
  developers: {
    kicker: 'Développeurs',
    title: 'Une API pour les profils, les événements et les parcours.',
    text: 'Les titulaires de clés autorisés peuvent créer ou mettre à jour des profils clients, enregistrer des événements et déclencher des parcours. Chaque clé appartient à une seule organisation, et toute requête qui en nomme une autre est rejetée.',
    link: 'Présentation pour les développeurs',
  },
  controls: {
    kicker: 'Contrôles',
    title: 'Des contrôles que vous pouvez vérifier.',
    items: [
      { title: 'Séparation des organisations', text: 'Chaque clé d’API appartient à une seule organisation. Les données des organisations sont séparées par conception.' },
      {
        title: 'Contrôles d’envoi',
        text: 'Le consentement, les suppressions, les heures de silence, la fréquence et les plafonds budgétaires sont vérifiés avant l’envoi d’un message marketing.',
      },
      { title: 'Rôles', text: 'Les administrateurs gèrent les paramètres d’envoi, les modèles et les parcours. Les membres peuvent consulter les profils et les résultats.' },
    ],
    link: 'En savoir plus sur les contrôles',
  },
  start: {
    title: 'Voyez le fonctionnement dans Engage.',
    text: 'Commencez par la présentation d’Engage. Si vous intégrez la solution, lisez la présentation pour les développeurs.',
    explore: 'Découvrir Engage',
    developer: 'Présentation pour les développeurs',
    login: 'Connexion',
  },
  codeStage: {
    tablist: 'Exemples de requêtes',
    tabs: {
      http: 'Créer ou mettre à jour un profil',
      track: 'Enregistrer des événements',
    },
  },
};
