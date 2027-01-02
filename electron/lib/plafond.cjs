// La limite de niveau appliquée dans le jeu : un Pokémon qui l'atteint ne gagne plus d'expérience.
// Ici, seulement les calculs ; chaque console écrit le résultat à sa façon (« regler » des lecteurs).
const { points, niveauDe } = require("./sauvegarde-hack.cjs");

/** Les statistiques d'un niveau plus bas, d'après celles d'aujourd'hui. Les PV d'abord. Munja garde son PV. */
const reduire = (stats, de, vers) =>
  stats.map((n, i) => {
    if (i) return Math.max(1, Math.round(((n - 5) * vers) / de) + 5);
    return n <= 1 ? n : Math.round(((n - de - 10) * vers) / de) + vers + 10;
  });

/**
 * Ce qu'il faut écrire pour ce Pokémon, ou null. « vus » retient, par Pokémon, celui qu'on a connu sous la
 * limite (true) ou les points qu'avait déjà celui qui la dépassait. « calme » : hors combat, le niveau
 * peut redescendre si un seul gain en a fait passer plusieurs.
 */
function corriger({ pid, oeuf, exp, niveau, pv, stats }, { limite, courbe, vus, calme }) {
  // Points et niveau en désaccord : le jeu est en train d'écrire, ou sa courbe n'est pas celle-ci.
  if (oeuf || limite >= 100 || !Number.isInteger(courbe) || niveauDe(courbe, exp) !== niveau) return null;
  if (niveau <= limite) vus.set(pid, true);
  else if (!vus.has(pid)) vus.set(pid, exp);
  if (niveau < limite) return null;
  const connu = vus.get(pid);
  const permis = connu === true ? points(courbe, limite) : connu;
  if (exp <= permis) {
    if (connu !== true) vus.set(pid, exp);
    return null;
  }
  const vers = niveauDe(courbe, permis);
  if (vers === niveau) return { exp: permis };
  if (!calme) return null;
  const nouvelles = reduire(stats, niveau, vers);
  return { exp: permis, niveau: vers, stats: nouvelles, pv: Math.min(pv, nouvelles[0]) };
}

/** Les octets qui changent, d'un seul tenant : { debut, octets }, ou null si rien ne change. */
function difference(ancien, nouveau) {
  let debut = 0;
  let fin = nouveau.length;
  while (debut < fin && ancien[debut] === nouveau[debut]) debut++;
  while (fin > debut && ancien[fin - 1] === nouveau[fin - 1]) fin--;
  return debut < fin ? { debut, octets: nouveau.subarray(debut, fin) } : null;
}

/** Niveau, puis PV et statistiques, qui se suivent dans le même ordre de la GBA à la 3DS. */
function poserNiveau(octets, place, placePv, { niveau, pv, stats }) {
  if (!niveau) return;
  octets[place] = niveau;
  [pv, stats[0], stats[1], stats[2], stats[5], stats[3], stats[4]].forEach((n, i) =>
    octets.writeUInt16LE(n, placePv + 2 * i),
  );
}

module.exports = { corriger, difference, poserNiveau, reduire };
