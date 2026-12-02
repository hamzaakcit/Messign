/** Pages de solutions, une par identifiant. Les routes et les liens associés se trouvent dans ../../content.ts ; seuls les mots sont ici. En attente de relecture par un locuteur natif. */
export const solutions = {
  kicker: 'Solutions',
  pages: {
    engagement: {
      title: 'Engagement client pour les équipes qui approuvent leurs propres messages',
      description:
        'Profils, consentement, segments, modèles et parcours, avec une approbation avant l’exécution d’un parcours et des décisions d’envoi sur les messages marketing.',
      lede: 'Engage réunit dans un seul espace de travail les profils clients, le consentement et les parcours. Les parcours attendent une approbation, et un message marketing n’est envoyé qu’après qu’une décision d’envoi l’a autorisé.',
      sections: [
        {
          heading: 'À qui cela s’adresse',
          body: 'À une entreprise qui conserve ses propres clients, sa propre identité d’expéditeur et ses propres registres de consentement. Messign fournit le logiciel. L’entreprise est l’expéditeur.',
        },
        {
          heading: 'Ce que fait une équipe',
          body: 'Charger ou ajouter des profils clients, enregistrer des consentements, créer un segment, rédiger un modèle et construire un parcours. Un administrateur approuve le parcours avant qu’il puisse être activé.',
        },
        {
          heading: 'Ce que l’équipe contrôle',
          body: 'L’approbation avant l’activation, les décisions d’envoi sur les messages marketing, la désinscription en un clic sur les e-mails marketing, et un interrupteur d’envoi qui est désactivé par défaut pour l’entreprise.',
        },
      ],
      related: {
        engage: { label: 'Engage', detail: 'Le parcours complet, du profil client au message approuvé.' },
        developers: { label: 'Développeurs', detail: 'L’API pour les profils, les événements et les déclencheurs de parcours.' },
      },
    },
    automation: {
      title: 'Des parcours qui attendent leur approbation avant de s’exécuter',
      description:
        'Versions de parcours, déclencheurs, attentes et embranchements, avec une étape d’approbation avant l’activation et une commande de désactivation.',
      lede: 'Un parcours a des versions. Une version non approuvée ne peut pas être activée, et un parcours actif peut être désactivé à tout moment.',
      sections: [
        {
          heading: 'Déclencheurs et étapes',
          body: 'Un parcours peut démarrer sur un événement, un appel d’API, un attribut de date ou un segment. Les étapes peuvent attendre, se ramifier, envoyer un message et se terminer. Un groupe témoin peut être conservé pour comparer les résultats.',
        },
        {
          heading: 'Projets de texte',
          body: 'Un administrateur peut demander un projet pour une étape de message. Le projet est contrôlé et attend une approbation. Il n’envoie rien.',
        },
      ],
      related: {
        journeys: { label: 'Parcours', detail: 'Versions, déclencheurs et étapes.' },
        approval: { label: 'Approbation avant l’activation', detail: 'Comment une version de parcours est approuvée.' },
      },
    },
    enterprise: {
      title: 'Des contrôles que vous pouvez vérifier, assumés par l’entreprise qui envoie',
      description:
        'Séparation des organisations, décisions d’envoi sur les messages marketing, un interrupteur d’envoi désactivé par défaut, et limites de rôles pour les administrateurs et les membres.',
      lede: 'Cette page décrit des contrôles techniques. Les obligations légales liées à l’envoi restent à la charge de l’entreprise qui envoie les messages.',
      sections: [
        {
          heading: 'Séparation entre les organisations',
          body: 'Chaque clé d’API appartient à une seule organisation, et une requête qui nomme une autre organisation est rejetée. Les données des organisations sont séparées par conception.',
        },
        {
          heading: 'Contrôles d’envoi',
          body: 'Le consentement, les suppressions, les heures de silence, la fréquence et les plafonds budgétaires sont vérifiés avant l’envoi d’un message marketing. Pour l’envoi réel, les éléments de préparation doivent aussi être enregistrés. L’envoi d’une organisation démarre désactivé et peut être désactivé à tout moment.',
        },
        {
          heading: 'Qui peut modifier quoi',
          body: 'Les administrateurs gèrent les paramètres d’envoi, les modèles et les parcours. Les membres peuvent consulter les profils et les résultats, mais ne peuvent pas modifier les contrôles d’envoi.',
        },
      ],
      related: {
        decisions: { label: 'Engage', detail: 'La décision d’envoi, étape par étape.' },
        developers: { label: 'Développeurs', detail: 'L’API, et la manière dont les clés sont émises.' },
      },
    },
    wholesale: {
      title: 'L’infrastructure de messagerie fait l’objet d’accords de partenariat',
      description: 'Partenariats d’infrastructure de messagerie. Cette page ne publie ni couverture, ni tarifs, ni chiffres de livraison.',
      lede: 'L’infrastructure de messagerie est proposée au moyen d’accords de partenariat écrits. Ce site ne publie ni couverture, ni opérateurs, ni tarifs, ni chiffres de livraison.',
      sections: [
        {
          heading: 'Comment elle est proposée',
          body: 'Chaque accord est conclu par écrit avec la partie qui l’achète. Ce n’est pas un achat en libre-service.',
        },
        {
          heading: 'Ce que ce site ne publie pas',
          body: 'La couverture, les opérateurs, les tarifs, les chiffres de livraison et une interface publique de demande. Ces éléments dépendent de l’accord.',
        },
        {
          heading: 'Son lien avec Engage',
          body: 'Engage est un logiciel qu’une entreprise utilise pour ses propres clients. Les partenariats d’infrastructure relèvent d’un sujet commercial distinct.',
        },
      ],
      related: {
        engage: { label: 'Engage', detail: 'L’espace de travail d’engagement client.' },
      },
    },
  },
};
