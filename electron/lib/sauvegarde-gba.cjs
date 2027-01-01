// Les Pokémon dans la sauvegarde d'un hack d'Émeraude que PKHeX ne sait pas lire : les secteurs sont ceux
// d'Émeraude, mais les Pokémon, les objets et les attaques ont d'autres numéros. Relevé sur
// Inclement Emerald 1.13. Mêmes fonctions que sauvegarde-hack.cjs.
const { NATURES } = require("./objets.cjs");
const { ORDRES, niveauDe } = require("./sauvegarde-hack.cjs");

const TAILLE = 0x20000;
/** mGBA range l'horloge de la cartouche à la suite. */
const HORLOGE = 16;
const bonneTaille = ({ length }) => length === TAILLE || length === TAILLE + HORLOGE;
const SECTEUR = 0x1000;
const DONNEES = 0xf80;
const PIED = { numero: 0xff4, somme: 0xff6, magie: 0xff8, compteur: 0xffc };
const MAGIE = 0x08012025;
/** Le jeu sauvegarde une fois dans les 14 premiers secteurs, une fois dans les 14 suivants. */
const COPIES = [0, 14];
/** Ce que chaque secteur contient vraiment : le joueur, la partie en quatre morceaux, le PC en neuf. */
const REMPLIS = [0xf2c, ...Array(3).fill(DONNEES), 0x98c, ...Array(8).fill(DONNEES), 0x7d0];
const PARTIE = 1;
const PC = 5;

const EQUIPE = { nombre: 0x234, debut: 0x238 };
const BOITES = 14;
const PLACES = 30;
const POKEMON = 80;
const POKEMON_EQUIPE = 100;
const PV = 0x56;
const LETTRE = 0x55;
const SANS_LETTRE = 0xff;
const NOM_DE_BOITE = 9;
const NOMS = 4 + BOITES * PLACES * POKEMON;
const FONDS = NOMS + BOITES * NOM_DE_BOITE;

/* ---- Un Pokémon : quatre morceaux mélangés selon son pid, chiffrés avec son numéro de dresseur ---- */

const DEBUT = 0x20;
const MORCEAU = 12;
const SOMME = 0x1c;

function chiffrer(octets) {
  const cle = (octets.readUInt32LE(0) ^ octets.readUInt32LE(4)) >>> 0;
  for (let i = DEBUT; i < POKEMON; i += 4) octets.writeUInt32LE((octets.readUInt32LE(i) ^ cle) >>> 0, i);
}

function sommeDe(clair) {
  let total = 0;
  for (let i = DEBUT; i < POKEMON; i += 2) total = (total + clair.readUInt16LE(i)) & 0xffff;
  return total;
}

const ordreDe = (octets) => ORDRES[octets.readUInt32LE(0) % 24];

/** Les octets en clair, ou null si la place est vide ou abîmée. */
function ouvrir(brut) {
  const octets = Buffer.from(brut.subarray(0, POKEMON));
  chiffrer(octets);
  const clair = Buffer.from(octets);
  ordreDe(octets).forEach((ou, i) =>
    octets.copy(clair, DEBUT + i * MORCEAU, DEBUT + ou * MORCEAU, DEBUT + (ou + 1) * MORCEAU),
  );
  return sommeDe(clair) === clair.readUInt16LE(SOMME) && clair.readUInt16LE(DEBUT) ? clair : null;
}

function fermer(clair) {
  const octets = Buffer.from(clair);
  octets.writeUInt16LE(sommeDe(clair), SOMME);
  ordreDe(clair).forEach((ou, i) =>
    clair.copy(octets, DEBUT + ou * MORCEAU, DEBUT + i * MORCEAU, DEBUT + (i + 1) * MORCEAU),
  );
  chiffrer(octets);
  return octets;
}

/** Une place libre n'a que des zéros. Une place abîmée n'est pas libre : on n'écrit pas dessus. */
const estLibre = (brut) => brut.subarray(0, POKEMON).every((x) => !x);

/* ---- La sauvegarde ---- */

function somme(octets) {
  let total = 0;
  for (let i = 0; i < octets.length; i += 4) total = (total + octets.readUInt32LE(i)) >>> 0;
  return ((total >>> 16) + total) & 0xffff;
}

/** L'adresse de chaque morceau, ou null si cette copie n'est pas complète. Le jeu les fait tourner. */
function morceauxDe(octets, premier) {
  const ou = [];
  for (let secteur = premier; secteur < premier + 14; secteur++) {
    const debut = secteur * SECTEUR;
    const numero = octets.readUInt16LE(debut + PIED.numero);
    if (octets.readUInt32LE(debut + PIED.magie) !== MAGIE || numero >= 14) return null;
    if (somme(octets.subarray(debut, debut + REMPLIS[numero])) !== octets.readUInt16LE(debut + PIED.somme))
      return null;
    ou[numero] = debut;
  }
  return Object.keys(ou).length === 14 ? ou : null;
}

/** Les morceaux de la dernière sauvegarde, celle que le jeu chargera, ou null. */
function derniere(octets) {
  if (!bonneTaille(octets)) return null;
  const [une, autre] = COPIES.map((premier) => morceauxDe(octets, premier));
  if (!une || !autre) return une ?? autre;
  const [a, b] = [une, autre].map((ou) => octets.readUInt32LE(ou[0] + PIED.compteur));
  // Après le plus grand nombre, le compteur repart de zéro.
  if ((a === 0xffffffff && !b) || (b === 0xffffffff && !a)) return a ? autre : une;
  return a < b ? autre : une;
}

/** Le PC tient sur neuf secteurs, et un Pokémon peut être à cheval sur deux. */
const lirePc = (octets, ou) =>
  Buffer.concat(ou.slice(PC).map((debut, i) => octets.subarray(debut, debut + REMPLIS[PC + i])));

function resommer(octets, debut, numero) {
  octets.writeUInt16LE(somme(octets.subarray(debut, debut + REMPLIS[numero])), debut + PIED.somme);
}

function ecrirePc(octets, ou, pc) {
  ou.slice(PC).forEach((debut, i) => {
    pc.copy(octets, debut, i * DONNEES, i * DONNEES + REMPLIS[PC + i]);
    resommer(octets, debut, PC + i);
  });
}

const placeDans = (boite, place) => 4 + (boite * PLACES + place) * POKEMON;
const placeEquipe = (ou, i) => ou[PARTIE] + EQUIPE.debut + i * POKEMON_EQUIPE;
const nombreEquipe = (octets, ou) => Math.min(6, octets[ou[PARTIE] + EQUIPE.nombre]);

const FIN = 0xff;
/** Les lettres du jeu, de 0x00 à 0x29 puis de 0xa1 à 0xee. */
const LETTRES = [
  [0x00, " ÀÁÂÇÈÉÊËÌ ÎÏÒÓÔŒÙÚÛÑßàá çèéêëì îïòóôœùúûñ"],
  [0xa1, "0123456789!?.-・…“”‘’♂♀ , /ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"],
  [0xf0, ":ÄÖÜäöü"],
];

function texte(octets, debut, longueur) {
  let lu = "";
  for (let i = debut; i < debut + longueur && octets[i] !== FIN; i++) {
    const [premier, suite] = LETTRES.findLast(([rang]) => rang <= octets[i]);
    lu += suite[octets[i] - premier] ?? "?";
  }
  return lu.trim();
}

/** Les Pokémon en clair, ou l'état « vide » (jamais sauvegardé) ou « illisible ». */
function lire(octets) {
  const ou = derniere(octets);
  if (!ou) {
    const neuve = bonneTaille(octets) && octets.subarray(0, 28 * SECTEUR).every((x) => x === 0xff);
    return { etat: neuve ? "vide" : "illisible", dresseur: "", equipe: [], boites: [] };
  }
  const pc = lirePc(octets, ou);
  return {
    etat: "lue",
    dresseur: texte(octets, ou[0], 8),
    equipe: Array.from({ length: nombreEquipe(octets, ou) }, (_, i) =>
      ouvrir(octets.subarray(placeEquipe(ou, i), placeEquipe(ou, i) + POKEMON)),
    ).filter(Boolean),
    boites: Array.from({ length: BOITES }, (_boite, n) => ({
      nom: texte(pc, NOMS + n * NOM_DE_BOITE, NOM_DE_BOITE),
      fond: pc[FONDS + n],
      places: Array.from({ length: PLACES }, (_place, i) => ouvrir(pc.subarray(placeDans(n, i)))),
    })),
  };
}

/* ---- Ce que la page montre ---- */

/** Comme l'outil de la banque (banque/Modeles.cs). « fiche » : les données de la run. */
function decrire(clair, { nom: origine, fiche, zones, langue }) {
  const l = langue === "en" ? 1 : 0;
  const u16 = (i) => clair.readUInt16LE(i);
  const [croissance, attaques, effort, divers] = [0, 1, 2, 3].map((i) => DEBUT + i * MORCEAU);
  const [espece, forme = 0] = String(fiche.internes[u16(croissance)] ?? "")
    .split("-")
    .map(Number);
  const donnees = fiche.especes[`${espece}-${forme}`] ?? fiche.especes[espece];
  if (!donnees) return null;
  const pid = clair.readUInt32LE(0);
  const genes = clair.readUInt32LE(divers + 4);
  const oeuf = !!((genes >>> 30) & 1);
  const talent = donnees.k?.[(clair[divers + 8] >> 5) & 3] || donnees.k?.[0] || 0;
  const rencontre = u16(divers + 2);
  const nature = (rencontre >> 10) & 31;
  const objet = u16(croissance + 2);
  const experience = clair.readUInt32LE(croissance + 4);
  const deLEspece = (fiche.especes[espece] ?? donnees).n;
  // Le jeu ne dit pas s'il a un surnom : c'en est un quand ce n'est pas le nom de son espèce.
  const surnom = texte(clair, 8, 10);
  const memeNom = deLEspece.some((n) => n.toLowerCase() === surnom.toLowerCase());
  return {
    octets: clair.toString("base64"),
    generation: 3,
    espece,
    forme,
    nom: deLEspece[l],
    surnom: memeNom || oeuf ? null : surnom,
    niveau: niveauDe(donnees.c ?? 0, experience),
    experience,
    sexe: donnees.g === 255 ? null : (pid & 0xff) < donnees.g || donnees.g === 254 ? "♀" : "♂",
    eclat: u16(0) ^ u16(2) ^ u16(4) ^ u16(6),
    oeuf,
    types: donnees.t,
    numeroTalent: talent,
    // Null : « talent » est déjà le bon.
    secondTalent: null,
    talent: fiche.talents[talent]?.[l] ?? "",
    numeroNature: nature,
    nature: NATURES[nature]?.[l] ?? "",
    objet: objet ? (fiche.objets[objet] ?? "") : null,
    ball: fiche.objets[u16(croissance + 10) & 31] ?? "",
    attaques: [0, 1, 2, 3]
      .map((i) => ({
        id: u16(attaques + 2 * i),
        pp: clair[attaques + 8 + i],
        plus: (clair[croissance + 8] >> (2 * i)) & 3,
      }))
      .filter(({ id }) => fiche.attaques[id])
      .map(({ id, pp, plus }) => {
        const attaque = fiche.attaques[id];
        const ppMax = attaque[6] + Math.floor((attaque[6] * plus) / 5);
        return { id, nom: attaque[l], type: attaque[2], pp, ppMax, plus };
      }),
    base: donnees.s,
    // Le jeu range la vitesse avant les deux spéciales.
    individuelles: [0, 5, 10, 20, 25, 15].map((d) => (genes >>> d) & 31),
    effort: [0, 1, 2, 4, 5, 3].map((i) => clair[effort + i]),
    numero: pid,
    dresseur: texte(clair, 0x14, 7),
    numeroDresseur: u16(4),
    origine,
    lieu: Object.values(zones ?? {}).find((zone) => zone[2] === clair[divers + 1])?.[l] ?? "",
    niveauRencontre: rencontre & 0x7f,
    date: null,
  };
}

/* ---- Poser des Pokémon ---- */

function premiereLibre(pc) {
  for (let boite = 0; boite < BOITES; boite++)
    for (let place = 0; place < PLACES; place++)
      if (estLibre(pc.subarray(placeDans(boite, place)))) return { boite, place };
  return null;
}

/**
 * Pose chaque Pokémon à la première place libre et rend une nouvelle sauvegarde, avec le même bilan que
 * l'outil de la banque. « octets » : null si rien n'est posé ou si la sauvegarde n'est pas sûre.
 */
function poser(source, _cle, voyageurs) {
  const ou = derniere(source);
  if (!ou) return { octets: null, poses: [] };
  const pc = lirePc(source, ou);
  const poses = voyageurs.map(({ id, octets: range, experience }) => {
    const clair = Buffer.from(range, "base64");
    if (clair.length !== POKEMON || sommeDe(clair) !== clair.readUInt16LE(SOMME))
      return { id, refus: "illisible" };
    const libre = premiereLibre(pc);
    if (!libre) return { id, refus: "plein" };
    if (experience !== null && experience !== undefined) clair.writeUInt32LE(experience, DEBUT + 4);
    fermer(clair).copy(pc, placeDans(libre.boite, libre.place));
    return { id, refus: null, ...libre };
  });
  if (!poses.some((pose) => !pose.refus)) return { octets: null, poses };
  const octets = Buffer.from(source);
  ecrirePc(octets, ou, pc);
  return { octets, poses };
}

/** Relit une sauvegarde écrite : seules les places annoncées ont changé. */
function estIntacte(avant, apres, poses) {
  const ou = derniere(avant);
  const relue = derniere(apres);
  if (!ou || !relue || ou.join() !== relue.join()) return false;
  const pc = lirePc(apres, ou);
  for (const { refus, boite, place } of poses) {
    if (refus) continue;
    const ici = placeDans(boite, place);
    if (!ouvrir(pc.subarray(ici, ici + POKEMON))) return false;
    pc.fill(0, ici, ici + POKEMON);
  }
  const remise = Buffer.from(apres);
  ecrirePc(remise, ou, pc);
  return remise.equals(avant);
}

/* ---- Enlever des Pokémon ---- */

const estLa = (octets, ici, voulu) =>
  ouvrir(octets.subarray(ici, ici + POKEMON))?.toString("base64") === voulu;

function retirerDeLaBoite(pc, { boite, place, octets: voulu }) {
  const existe = boite >= 0 && boite < BOITES && place >= 0 && place < PLACES;
  const ici = placeDans(boite, place);
  if (!existe || !estLa(pc, ici, voulu)) return "change";
  pc.fill(0, ici, ici + POKEMON);
  return null;
}

function peutSeBattre(octets, ici) {
  const clair = ouvrir(octets.subarray(ici, ici + POKEMON));
  const oeuf = clair && (clair.readUInt32LE(DEBUT + 3 * MORCEAU + 4) >>> 30) & 1;
  return !!clair && !oeuf && octets.readUInt16LE(ici + PV) > 0;
}

/** Ceux qui le suivent avancent d'une place. */
function retirerDeLEquipe(octets, ou, { place, octets: voulu }) {
  const nombre = nombreEquipe(octets, ou);
  if (!(place >= 0 && place < nombre) || !estLa(octets, placeEquipe(ou, place), voulu)) return "change";
  // Sa lettre est rangée ailleurs dans la partie : elle ne le suivrait pas.
  if (octets[placeEquipe(ou, place) + LETTRE] !== SANS_LETTRE) return "lettre";
  // Comme au PC du jeu : il faut garder un Pokémon capable de se battre.
  const autres = Array.from({ length: nombre }, (_, i) => i).filter((i) => i !== place);
  if (!autres.some((i) => peutSeBattre(octets, placeEquipe(ou, i)))) return "dernier";
  octets.copyWithin(placeEquipe(ou, place), placeEquipe(ou, place + 1), placeEquipe(ou, nombre));
  octets.fill(0, placeEquipe(ou, nombre - 1), placeEquipe(ou, nombre));
  octets[ou[PARTIE] + EQUIPE.nombre] = nombre - 1;
  resommer(octets, ou[PARTIE], PARTIE);
  return null;
}

/**
 * Enlève ces Pokémon et rend une nouvelle sauvegarde, avec le même bilan que l'outil de la banque.
 * « boite » null : l'équipe. « octets » : null si rien n'est enlevé ou si la sauvegarde n'est pas sûre.
 */
function retirer(source, partants) {
  const ou = derniere(source);
  if (!ou) return { octets: null, poses: [] };
  const octets = Buffer.from(source);
  const pc = lirePc(source, ou);
  // De la fin vers le début : retirer un Pokémon de l'équipe avance ceux qui le suivent.
  const poses = [...partants]
    .sort((a, b) => b.place - a.place)
    .map((partant) => {
      const { id, boite, place } = partant;
      const refus = boite === null ? retirerDeLEquipe(octets, ou, partant) : retirerDeLaBoite(pc, partant);
      return { id, refus, boite, place };
    });
  if (!poses.some((pose) => !pose.refus)) return { octets: null, poses };
  ecrirePc(octets, ou, pc);
  return { octets, poses };
}

/** Relit une sauvegarde écrite : il ne manque que ceux qui sont partis, et rien d'autre n'a changé. */
function estBienRetire(avant, apres, poses) {
  const ou = derniere(avant);
  const relue = derniere(apres);
  if (!ou || !relue || ou.join() !== relue.join()) return false;
  const partis = poses.filter(({ refus }) => !refus);
  const attendue = Buffer.from(avant);
  const pc = lirePc(avant, ou);
  for (const { boite, place } of partis)
    if (boite !== null) pc.fill(0, placeDans(boite, place), placeDans(boite, place) + POKEMON);
  const deLEquipe = new Set(partis.filter(({ boite }) => boite === null).map(({ place }) => place));
  const nombre = nombreEquipe(avant, ou);
  const restants = Array.from({ length: nombre }, (_, i) => i).filter((i) => !deLEquipe.has(i));
  if (deLEquipe.size) {
    attendue.fill(0, placeEquipe(ou, 0), placeEquipe(ou, nombre));
    restants.forEach((i, rang) =>
      avant.copy(attendue, placeEquipe(ou, rang), placeEquipe(ou, i), placeEquipe(ou, i + 1)),
    );
    attendue[ou[PARTIE] + EQUIPE.nombre] = restants.length;
    resommer(attendue, ou[PARTIE], PARTIE);
  }
  ecrirePc(attendue, ou, pc);
  return attendue.equals(apres);
}

module.exports = { ouvrir, fermer, lire, decrire, poser, estIntacte, retirer, estBienRetire };
