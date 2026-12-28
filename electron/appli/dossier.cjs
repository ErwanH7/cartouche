// Recherche des jeux dans un dossier, ajout d'une ROM et lecture de ses images.
const fs = require("fs");
const path = require("path");
const dossiers = require("../lib/dossier.cjs");
const chemins = require("../lib/chemins.cjs");
const visuels = require("../lib/visuels.cjs");
const rom = require("../lib/rom.cjs");
const outils = require("../lib/outils.cjs");
const fvx = require("../lib/fvx.cjs");
const session = require("../lib/session.cjs");
const modeles = require("../lib/modeles.cjs");
const { t } = require("../lib/langue.cjs");
const { ecrire, Souci } = require("../lib/util.cjs");
const { travail } = require("./messages.cjs");
const { leDossier, jeux, fDossier } = require("./jeux.cjs");
const { pousser } = require("./etat.cjs");
const commun = require("./commun.cjs");

/** « seul » : au démarrage, sans rien afficher tant qu'il n'y a pas de nouveau jeu. */
async function lireDossier(chemin, seul = false) {
  const vu = seul
    ? await dossiers.parcourir(chemin)
    : await travail(t("Recherche de tes jeux dans le dossier"), () => dossiers.parcourir(chemin));
  const d = leDossier();
  const retires = seul ? d.retires : [];
  const soucis = [...vu.soucis];
  for (const r of vu.roms) {
    const j = jeux().find((x) => x.cle === r.cle);
    if ((j && fs.existsSync(j.chemin)) || retires.includes(r.cle)) continue;
    // Le même fichier, seulement déplacé : inutile de tout relire.
    if (j?.empreinte === r.empreinte && j.taille === r.taille) {
      ecrire(
        chemins.jeux,
        jeux().map((x) => (x.cle === r.cle ? { ...x, chemin: r.chemin, modifie: r.modifie } : x)),
      );
      pousser();
      continue;
    }
    try {
      await ajouterRom(r.chemin);
    } catch (e) {
      soucis.push({
        fichier: path.relative(chemin, r.chemin),
        texte: e instanceof Souci ? e.message : t("Impossible de lire ce fichier."),
      });
    }
  }
  ecrire(fDossier, { chemin, autres: vu.autres, retires });
  vu.autres.forEach(visuels.faireLogos);
  pousser();
  const la = new Set(jeux().map((j) => j.cle));
  const noms = {};
  for (const r of vu.roms) if (la.has(r.cle)) (noms[rom.consoleDe(r.cle)] ??= []).push(t(r.nom));
  for (const x of vu.autres) (noms[x.console] ??= []).push(t(x.nom));
  return {
    bilan: {
      trouves: dossiers.CONSOLES.filter(([c]) => noms[c]?.length).map(([c]) => ({
        console: c,
        noms: noms[c],
      })),
      soucis,
      doubles: vu.doubles,
      ignores: vu.ignores,
      archives: vu.archives,
    },
  };
}

const avecHeros = (j) => (rom.consoleDe(j.cle) === "ds" ? { ...j, heros: visuels.HEROS[j.cle] } : j);

async function ajouterRom(fichier) {
  if (fs.statSync(fichier, { throwIfNoEntry: false })?.isDirectory()) return lireDossier(fichier);
  const r = rom.analyser(fichier);
  return travail(t`Vérification de ${t(r.nom)}`, async (avance) => {
    await outils.installer(avance, rom.consoleDe(r.cle));
    avance({ texte: t`Lecture complète de ${t(r.nom)}`, part: null });
    const v = await fvx.verifier(r.chemin);
    avance({ texte: t`Lecture des images de ${t(r.nom)}`, part: null });
    await fvx.visuels(avecHeros(r), visuels.dossier);
    visuels.faireLogos({ ...r, console: rom.consoleDe(r.cle) });
    ecrire(chemins.jeux, [...jeux().filter((j) => j.cle !== r.cle), { ...r, ...v, ajoute: Date.now() }]);
    return { nom: t(r.nom), intacte: v.intacte };
  });
}

/** Au démarrage : images des jeux ajoutés par une ancienne version, puis nouveaux jeux du dossier. */
async function rattraperVisuels() {
  if (
    [...jeux().map((j) => ({ ...j, console: rom.consoleDe(j.cle) })), ...leDossier().autres]
      .map(visuels.faireLogos)
      .some(Boolean)
  )
    pousser();
  for (const j of jeux())
    if (!visuels.faits(j.cle) && outils.outils.fvx.pret() && fs.existsSync(j.chemin))
      await travail(t`Lecture des images de ${t(j.nom)}`, () => fvx.visuels(avecHeros(j), visuels.dossier));
  const { chemin } = leDossier();
  if (chemin && fs.existsSync(chemin) && !commun.tache && !session.courante())
    await lireDossier(chemin, true);
}

/** Image d'un Pokémon. Pour un jeu DS, le modèle 3D vient d'un jeu 3DS du joueur, le plus récent d'abord. */
function imageDe(j, nom) {
  if (rom.consoleDe(j.cle) === "3ds") return modeles.image(visuels.dossier, j, rom.famille(j.cle), nom);
  const autres = jeux()
    .filter((x) => rom.consoleDe(x.cle) === "3ds" && fs.existsSync(x.chemin))
    .sort((a, b) => rom.ordre(b.cle) - rom.ordre(a.cle))
    .map((x) => [x, rom.famille(x.cle)]);
  return modeles.imageDs(visuels.dossier, j, nom, autres);
}

module.exports = { lireDossier, ajouterRom, rattraperVisuels, imageDe };
