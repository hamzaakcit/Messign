/** En-tête commun du site public : lien d’évitement, en-tête, menu mobile, pied de page et menus utilisés par les deux. En attente de relecture par un locuteur natif. */
export const chrome = {
  skipToContent: 'Aller au contenu',
  brand: 'Messign',
  homeLabel: 'Accueil de Messign',
  primaryNav: 'Principale',
  login: 'Connexion',
  workspace: 'Espace de travail',
  exploreEngage: 'Découvrir Engage',
  openMenu: 'Ouvrir le menu',
  closeMenu: 'Fermer le menu',
  mobileDialog: 'Menu',
  footerTagline: 'Messign. Le client est l’expéditeur.',
  menus: {
    products: {
      label: 'Produits',
      links: {
        engage: { label: 'Engage', detail: 'Profils clients, consentements, segments, modèles et parcours dans un seul espace de travail.' },
        email: { label: 'E-mail', detail: 'Modèles et campagnes d’e-mail, avec désinscription en un clic sur les e-mails marketing.' },
        journeys: { label: 'Parcours', detail: 'Versions, déclencheurs et étapes, avec une approbation avant qu’un parcours puisse s’exécuter.' },
        profiles: { label: 'Profils clients', detail: 'Un profil par client, avec son consentement et son historique.' },
      },
    },
    developers: {
      label: 'Développeurs',
      links: {
        api: { label: 'Présentation de l’API', detail: 'Profils, événements et déclencheurs de parcours, pour les titulaires de clés autorisés.' },
        integrations: { label: 'Intégrations', detail: 'E-mail, modèles WhatsApp et import CSV.' },
      },
    },
    company: {
      label: 'Entreprise',
      links: {
        about: { label: 'À propos', detail: 'Ce que Messign développe, et qui envoie les messages.' },
        login: { label: 'Connexion', detail: 'Connectez-vous à votre espace de travail Messign.' },
      },
    },
  },
};
