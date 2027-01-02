// Téléchargement des outils depuis leurs dépôts officiels, versions et empreintes figées.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");
const chemins = require("./chemins.cjs");
const { Souci, deplacer, insister, nettoyer } = require("./util.cjs");
const { t } = require("./langue.cjs");
const { LINUX } = require("./plateforme.cjs");

const outils = {
  azahar: {
    nom: "Azahar",
    version: "2127.1.1",
    licence: "GPL-3.0",
    depot: "https://github.com/azahar-emu/azahar",
    pour: ["3ds"],
    url: "https://github.com/azahar-emu/azahar/releases/download/2127.1.1/azahar-windows-msvc-2127.1.1.zip",
    sha256: "8112649fa70d582d3df3659991b369b50278c37782cd2881d52cc462fbad22d1",
    racine: "azahar-windows-msvc-2127.1.1",
    temoin: "azahar.exe",
    linux: {
      url: "https://github.com/azahar-emu/azahar/releases/download/2127.1.1/azahar.AppImage",
      sha256: "0338235f2391744ec4ce11b624e5d4b1ff59b344175f91d5e7d7c2c65fd59641",
      racine: "squashfs-root",
      temoin: "usr/bin/azahar",
    },
  },
  melonds: {
    nom: "melonDS",
    version: "1.1",
    licence: "GPL-3.0",
    depot: "https://github.com/melonDS-emu/melonDS",
    pour: ["ds"],
    url: "https://github.com/melonDS-emu/melonDS/releases/download/1.1/melonDS-1.1-windows-x86_64.zip",
    sha256: "9f3f8a244103be20b5b657af5b0ed1b2a66bb20a7181476a6d294c9a53d4f8c8",
    racine: "",
    temoin: "melonDS.exe",
    linux: {
      url: "https://github.com/melonDS-emu/melonDS/releases/download/1.1/melonDS-1.1-appimage-x86_64.zip",
      sha256: "bf377420a2e95f2cd2cdda17d5372b51c2534f858b038db9ec6d129554875124",
      racine: "squashfs-root",
      temoin: "usr/bin/melonDS",
    },
  },
  /** Facultatif : téléchargé seulement si le joueur choisit l'affichage large. */
  fulldex: {
    nom: "FullDex",
    version: "1.9.3",
    licence: "GPL-3.0",
    depot: "https://github.com/mamesj/fulldex",
    pour: ["fulldex"],
    url: "https://github.com/mamesj/fulldex/releases/download/v1.9.3/pokemon-ds-wide-pc-windows-x86_64.zip",
    sha256: "099089214184429922b6e87af98133c3f2885b5374f5aed7851830efd5c5bf06",
    racine: "pokemon-ds-wide",
    temoin: "Pokemon Fulldex.exe",
  },
  mgba: {
    nom: "mGBA",
    version: "0.11.0",
    licence: "MPL-2.0",
    depot: "https://github.com/mgba-emu/mgba",
    pour: ["gba", "gbc", "gb"],
    url: "https://github.com/mgba-emu/mgba/releases/download/0.11.0/mGBA-0.11.0-win64.7z",
    sha256: "a8843824ae7bb27ad91f34319e4b7eda1968d3ced6b5ab00d744c20644db033a",
    racine: "mGBA-0.11.0-win64",
    temoin: "mGBA.exe",
    effets: "shaders",
    linux: {
      url: "https://github.com/mgba-emu/mgba/releases/download/0.11.0/mGBA-0.11.0-appimage-x64.appimage",
      sha256: "add8e82fadc264245ac2d20c957f4cc779cf60e0603df1bfe2edb051f85b430a",
      racine: "squashfs-root",
      temoin: "usr/bin/mgba-qt",
      effets: "share/mgba/shaders",
    },
  },
  fvx: {
    nom: "UPR FVX",
    version: "1.6.3",
    licence: "GPL-3.0",
    depot: "https://github.com/upr-fvx/universal-pokemon-randomizer-fvx",
    url: "https://github.com/upr-fvx/universal-pokemon-randomizer-fvx/releases/download/vFVX1.6.3/UPR_FVX-v1_6_3-Windows.zip",
    sha256: "43bf2badbaa06b35bdab10ef438a1b2db4a78dd66d2683ec3c60e1f18edc60e9",
    racine: "",
    temoin: "UPR-FVX.jar",
    linux: {
      url: "https://github.com/upr-fvx/universal-pokemon-randomizer-fvx/releases/download/vFVX1.6.3/UPR_FVX-v1_6_3-Linux_x86.zip",
      sha256: "2a84f84d68be25dab1584000ab68587c435b330ab2225ea18ffe330e4909587e",
      // Son zip ne garde pas le droit de les lancer.
      programmes: ["java/bin/java", "java/lib/jspawnhelper"],
    },
  },
};

// Sous Linux, chaque outil prend son propre fichier. Les versions restent les mêmes.
for (const outil of Object.values(outils)) if (LINUX) Object.assign(outil, outil.linux);

/** mGBA n'existe qu'en .7z, que l'outil de Windows 10 ne sait pas ouvrir. */
const SEPT_ZIP = {
  nom: "7-Zip",
  url: "https://github.com/ip7z/7zip/releases/download/26.07/7zr.exe",
  sha256: "62eaefc9b69b9e9946438f552ba465521988c10611ed5e703e6bbb15747f2beb",
};
const PLACE_VOULUE = 500 * 1024 * 1024;

for (const [id, outil] of Object.entries(outils)) {
  outil.dossier = () => path.join(chemins.outils, `${id}-${outil.version}`);
  outil.pret = () => fs.existsSync(path.join(outil.dossier(), outil.temoin));
}

async function telecharger(outil, zip, avance) {
  let rep;
  try {
    rep = await fetch(outil.url);
  } catch {
    throw new Souci(t`Impossible de télécharger ${outil.nom}. Vérifie ta connexion Internet, puis réessaie.`);
  }
  if (!rep.ok)
    throw new Souci(
      t`GitHub a refusé le téléchargement de ${outil.nom} (code ${rep.status}). Réessaie dans quelques minutes.`,
    );
  const total = Number(rep.headers.get("content-length")) || 0;
  const empreinte = crypto.createHash("sha256");
  const descripteur = fs.openSync(zip, "w");
  let recu = 0;
  try {
    for await (const bloc of rep.body) {
      fs.writeSync(descripteur, bloc);
      empreinte.update(bloc);
      recu += bloc.length;
      avance(total ? recu / total : 0);
    }
  } catch {
    throw new Souci(t`Le téléchargement de ${outil.nom} s'est interrompu. Réessaie.`);
  } finally {
    fs.closeSync(descripteur);
  }
  if (empreinte.digest("hex") !== outil.sha256)
    throw new Souci(
      t`Le fichier reçu pour ${outil.nom} n'est pas celui attendu. Il a été supprimé par sécurité.`,
    );
}

const executer = (programme, args) =>
  new Promise((resoudre, non) =>
    execFile(programme, args, { windowsHide: true }, (erreur) => (erreur ? non(erreur) : resoudre())),
  );

const avecWindows = (archive, vers) =>
  executer(path.join(process.env.SystemRoot, "System32", "tar.exe"), ["-xf", archive, "-C", vers]);

async function avecLinux(outil, archive, vers) {
  await require("./linux/archives.cjs").extraire(archive, vers);
  for (const nom of outil.programmes ?? []) fs.chmodSync(path.join(vers, outil.racine, nom), 0o755);
}

async function avecSeptZip(archive, vers) {
  const programme = path.join(chemins.outils, "7zr.exe");
  try {
    await telecharger(SEPT_ZIP, programme, () => {});
    await executer(programme, ["x", archive, `-o${vers}`, "-y"]);
  } finally {
    nettoyer(programme);
  }
}

const manqueDePlace = (dossier) => {
  const disque = fs.statfsSync(dossier);
  return disque.bavail * disque.bsize < PLACE_VOULUE;
};

async function extraire(outil, archive, vers) {
  try {
    if (LINUX) await avecLinux(outil, archive, vers);
    else
      await avecWindows(archive, vers).catch((erreur) => {
        if (!outil.url.endsWith(".7z")) throw erreur;
        return avecSeptZip(archive, vers);
      });
  } catch (erreur) {
    if (erreur instanceof Souci) throw erreur;
    console.error("Extraction :", erreur.message);
    throw new Souci(
      LINUX || manqueDePlace(vers)
        ? t`Impossible d'extraire ${outil.nom}. Vérifie qu'il reste de la place sur le disque.`
        : t`Impossible d'extraire ${outil.nom}. Ton antivirus l'a peut-être bloqué.`,
    );
  }
}

/** Un ancien essai a pu laisser des dossiers que Windows bloque encore : chaque essai a le sien. */
function effacerLesRestes(id) {
  for (const nom of fs.readdirSync(chemins.outils))
    if (nom.startsWith(`${id}.tmp`)) nettoyer(path.join(chemins.outils, nom));
}

/** Un fichier lu par un autre programme ne se déplace pas, mais il se copie. */
function copier(de, vers) {
  try {
    fs.cpSync(de, vers, { recursive: true });
  } catch (erreur) {
    nettoyer(vers);
    throw erreur;
  }
}

async function mettreEnPlace(outil, extrait, patience) {
  const dossier = outil.dossier();
  try {
    await insister(() => fs.rmSync(dossier, { recursive: true, force: true }), patience);
    await deplacer(extrait, dossier, patience).catch(() => copier(extrait, dossier));
  } catch (erreur) {
    console.error("Installation :", erreur.message);
  }
  if (!outil.pret())
    throw new Souci(
      LINUX
        ? t`Impossible d'extraire ${outil.nom}. Vérifie qu'il reste de la place sur le disque.`
        : t`Windows ou ton antivirus bloque l'installation de ${outil.nom}. Redémarre ton PC, puis réessaie.`,
    );
}

/** « console » : 3ds, ds, gba, gbc, gb, ou fulldex pour la DS en large. Un émulateur n'est téléchargé que si un jeu en a besoin. */
const utile = (o, console_) => !o.pour || o.pour.includes(console_);
const emulateurDe = (console_) => Object.keys(outils).find((id) => outils[id].pour?.includes(console_));

async function installer(avance, console_) {
  for (const [id, outil] of Object.entries(outils)) {
    if (!utile(outil, console_) || outil.pret()) continue;
    fs.mkdirSync(chemins.outils, { recursive: true });
    const zip = path.join(chemins.outils, `${id}.zip`);
    const tmp = path.join(chemins.outils, `${id}.tmp-${Date.now()}`);
    try {
      await telecharger(outil, zip, (p) => avance({ texte: t`Téléchargement de ${outil.nom}`, part: p }));
      avance({ texte: t`Installation de ${outil.nom}`, part: null });
      effacerLesRestes(id);
      fs.mkdirSync(tmp);
      await extraire(outil, zip, tmp);
      await mettreEnPlace(outil, path.join(tmp, outil.racine));
    } finally {
      nettoyer(zip);
      nettoyer(tmp);
    }
  }
}

module.exports = {
  ouvrirArchive: LINUX ? require("./linux/archives.cjs").ouvrir : avecWindows,
  outils,
  extraire,
  mettreEnPlace,
  installer,
  emulateurDe,
  prets: (console_) => Object.values(outils).every((o) => !utile(o, console_) || o.pret()),
};
