// Combats qui fixent la limite de niveau d'un Nuzlocke, dans l'ordre de l'histoire.
// Les nombres sont les numéros de dresseur du jeu, repris des étiquettes d'UPR FVX (Gen6Constants, Gen7Constants) ;
// « t » + position désigne un Pokémon dominant. Seul le plus haut niveau est lu, après la randomisation.
const arene = (n, nom, ...qui) => ({ lieu: ["Arène {0}", n], nom, qui }), epreuve = (nom, ...qui) => ({ lieu: ["Épreuve"], nom, qui }), ile = (nom, ...qui) => ({ lieu: ["Grande épreuve"], nom, qui });
const ligue = (nom, ...qui) => ({ lieu: ["Ligue"], nom, qui });
const BOSS = {
  xy: [arene(1, "Violette", 6), arene(2, "Lino", 76), arene(3, "Cornélia", 21), arene(4, "Amaro", 22), arene(5, "Lem", 23), arene(6, "Valériane", 24), arene(7, "Astera", 25), arene(8, "Urup", 26), ligue("Dianthéa", 269, 271, 187, 270, 276)],
  oras: [arene(1, "Roxanne", 561), arene(2, "Bastien", 563), arene(3, "Voltère", 567), arene(4, "Adriane", 569), arene(5, "Norman", 570), arene(6, "Alizée", 571), arene(7, "Lévy et Tatia", 552), arene(8, "Marc", 572), ligue("Pierre Rochard", 553, 554, 555, 556, 557)],
  sm: [epreuve("Althéo", "t1", "t2"), ile("Pectorius", 23), epreuve("Néphie", "t3"), epreuve("Kiawe", "t4"), epreuve("Barbara", "t5"), ile("Alyxia", 90), epreuve("Chrys", "t6"), epreuve("Margie", "t7"), ile("Danh", 154), ile("Paulie", 155), epreuve("Canyon de Poni", "t8"), ligue("Euphorbe", 152, 153, 149, 156, 477, 478, 479)],
  usum: [epreuve("Althéo", "t1", "t2"), ile("Pectorius", 23), epreuve("Néphie", "t9"), epreuve("Kiawe", "t17"), epreuve("Barbara", "t5"), ile("Alyxia", 90), epreuve("Chrys", "t10"), epreuve("Margie", "t7"), ile("Danh", 154), epreuve("Canyon de Poni", "t8"), { lieu: ["Tour"], nom: "Ultra-Necrozma", qui: ["t11", "t12", "t13"] }, epreuve("Oléa", "t14"), ile("Paulie", 497), ligue("Tili", 489, 153, 149, 156, 494, 495, 496)],
};
const demande = (famille) => BOSS[famille].map((b) => b.qui.join("+")).join(";");
/** La limite ne redescend jamais, même si le combat suivant est plus facile. */
function limites(niveaux) { let m = 0; return niveaux.map((n) => (m = Math.min(100, Math.max(m, n)))); }
module.exports = { BOSS, demande, limites };
