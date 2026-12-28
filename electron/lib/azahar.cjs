// Pilote d'Azahar, l'émulateur 3DS : par son interface de pilotage (rpc.cjs) et par des touches absentes des claviers.
const fs = require("fs");
const path = require("path");
const chemins = require("./chemins.cjs");
const { outils } = require("./outils.cjs");
const rpc = require("./rpc.cjs");
const runs = require("./runs.cjs");
const qt = require("./qtconfig.cjs");
const fenetre = require("./premier-plan.cjs");
const consoles = require("./console.cjs");
const memoire = require("./memoire.cjs");
const objets = require("./objets.cjs");
const badges = require("./badges.cjs");
const { attendre } = require("./util.cjs");
const modele = () => path.join(chemins.commun, "qt-config.ini");
const confRun = (id) => path.join(runs.dossierUser(id), "config", "qt-config.ini");
const touche = (moi, vk, fois) => fenetre.touche(moi.proc.pid, vk, fois);

/** Attend que le fichier d'état soit entièrement écrit : taille stable. */
async function attendreFichier(f) {
  let taille = -1;
  for (let i = 0; i < 100; i++) {
    await attendre(200);
    try {
      const st = fs.statSync(f);
      if (st.size > 256 && st.size === taille) return true;
      taille = st.size;
    } catch {}
  }
  return false;
}

module.exports = {
  nom: "Azahar",
  exe: "azahar.exe",
  dossier: () => outils.azahar.dossier(),
  lien: "user",
  attendreFichier,
  preparer(run, rom, { son = true, volume = "moyen", ...choix }) {
    const cible = runs.dossierUser(run.id);
    // Les shaders compilés ne dépendent pas de la run : les partager évite des saccades à chaque nouvelle run.
    const shaders = path.join(cible, "shaders");
    const communs = path.join(chemins.commun, "shaders");
    fs.mkdirSync(communs, { recursive: true });
    if (!fs.existsSync(shaders)) fs.symlinkSync(communs, shaders, "junction");
    consoles.reglerLangue(cible, choix.langue);
    qt.preparer(confRun(run.id), modele(), { son, volume, ...choix });
    // Avant la 1.7.0, une option ajoutait ici un code de Super Bonbons.
    fs.rmSync(path.join(cible, "cheats", `${run.titre}.txt`), { force: true });
    return { volumeNul: !son };
  },
  rom: (run, origine) => origine,
  args: (rom, hote) => [...(process.env.CARTOUCHE_FENETRE && !hote ? [] : ["-f"]), rom],
  demarrer() {},
  fenetres: async (moi) => {
    const h = fenetre.principale(moi.proc.pid);
    return h && [h];
  },
  /** null si l'émulation ne tourne pas encore. */
  async mesures() {
    const m = await rpc.mesures();
    return m && { marche: m.fpsSysteme > 0 };
  },
  pause: (moi) => touche(moi, fenetre.F4),
  capture: (moi, grand) => rpc.capture(grand ? 0 : 1),
  sauver: async (moi, n, f) => (await rpc.sauverEtat(n)) && (await attendreFichier(f)),
  charger: (moi, n) => rpc.chargerEtat(n),
  /** Lancé muet, Azahar est à volume zéro : il faut alors remonter le volume. */
  son(moi, actif) {
    if (actif && moi.volumeNul) {
      touche(moi, fenetre.F18, qt.VOLUMES[moi.volume][1]);
      moi.volumeNul = false;
      return;
    }
    touche(moi, fenetre.F17);
    if (actif && moi.volumeEnAttente) {
      moi.volumeEnAttente = false;
      touche(moi, fenetre.F24, 40);
      touche(moi, fenetre.F18, qt.VOLUMES[moi.volume][1]);
    }
  },
  /** Azahar ne sait que monter ou baisser d'un cran : on redescend à zéro, puis on remonte au volume voulu. */
  volume(moi) {
    if (moi.volumeNul) return; // il sera réglé quand le son reviendra
    if (moi.muet) {
      moi.volumeEnAttente = true;
      return;
    }
    touche(moi, fenetre.F24, 40);
    touche(moi, fenetre.F18, qt.VOLUMES[moi.volume][1]);
  },
  /** x1 = vitesse normale, x2 = Turbo (200 %), x3 = Turbo relevé de 20 crans de 5 %. */
  vitesse(moi, avant, v) {
    if (avant === 3) touche(moi, fenetre.F22, 20);
    touche(moi, v === 1 ? fenetre.F20 : fenetre.F19);
    if (v === 3) touche(moi, fenetre.F21, 20);
  },
  disposition: (moi) => touche(moi, fenetre.F23),
  inverser: (moi) => touche(moi, fenetre.F7),
  boutons() {},
  fermer: (moi) => fenetre.fermer(moi.proc.pid),
  fini(run) {
    try {
      fs.copyFileSync(confRun(run.id), modele());
    } catch {}
  },
  /** De quoi lire l'équipe, le combat et le sac, ou null si le jeu n'est pas encore là. */
  async memoire(moi, famille) {
    if (!(await rpc.choisirProcessus(moi.run.titre))) return null;
    let enCours = null;
    return {
      equipe: () => memoire.equipe(famille),
      combat: async (equipe) => (enCours = await memoire.combat(famille, equipe)),
      lieu: () => memoire.lieu(famille),
      sauvage: () => !!enCours?.sauvage,
      sac: () => objets.sac(famille),
      badges: () => badges.lire3ds(famille),
    };
  },
};
