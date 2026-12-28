// Ce que plusieurs fichiers de l'appli lisent et changent. Rempli au démarrage par main.cjs.
module.exports = {
  /** La fenêtre de Cartouche. */
  fen: null,
  /** L'opération longue en cours : { texte, part }, ou null. */
  tache: null,
  /** Vrai pendant qu'une run se ferme pour laisser la place à la suivante. */
  enchaine: false,
  /** Une manette est-elle branchée ? C'est la page qui le dit. */
  manette: false,
  /** La carte graphique à utiliser, une fois détectée. */
  carte: null,
  /** Les mises à jour de Cartouche. */
  maj: null,
};
