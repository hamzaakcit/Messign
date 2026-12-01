/** Commandes et avis de langue. Affichés seulement lorsqu’une deuxième langue est publiée (voir ../../LanguageSelector.tsx). En attente de relecture par un locuteur natif. */
export const localeUi = {
  selector: {
    label: 'Langue',
  },
  notice: {
    question: 'Lire cette page en {language} ?',
    switch: 'Passer en {language}',
    keep: 'Rester en {language}',
    dismiss: 'Fermer',
  },
  unavailable: {
    meta: {
      title: 'Page non disponible dans cette langue : Messign',
    },
    title: 'Cette page n’est pas disponible dans cette langue.',
    lede: 'La version anglaise de cette page est disponible.',
    english: 'Lire cette page en anglais',
  },
};
