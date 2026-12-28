// Ce que plusieurs fichiers de l'appli lisent et changent. Rempli au démarrage par main.cjs.
module.exports = {
  /** La fenêtre de Cartouche. */
  fen: null,
  /** L'opération longue en cours : { texte, part }, ou null. */
  tache: null,
  /** Vrai pendant qu'une run se ferme pour laisser la place à la suivante. */
  enchaine: false,
  /** Une manette a-t-elle servi depuis qu'elle est branchée ? C'est la page qui le dit. */
  manette: false,
  /** Vrai pendant que le joueur écrit dans la fiche : le jeu ne reprend pas le clavier. */
  saisie: false,
  /** La carte graphique à utiliser, une fois détectée. */
  carte: null,
  /** Les mises à jour de Cartouche. */
  maj: null,
};
