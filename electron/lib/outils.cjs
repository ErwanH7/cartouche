// Téléchargement des outils depuis leurs dépôts officiels, versions et empreintes figées.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");
const chemins = require("./chemins.cjs");
const { Souci } = require("./util.cjs");
const { t } = require("./langue.cjs");

const outils = {
  azahar: {
    nom: "Azahar",
    version: "2127.1.1",
    licence: "GPL-3.0",
    depot: "https://github.com/azahar-emu/azahar",
    pour: "3ds",
    url: "https://github.com/azahar-emu/azahar/releases/download/2127.1.1/azahar-windows-msvc-2127.1.1.zip",
    sha256: "8112649fa70d582d3df3659991b369b50278c37782cd2881d52cc462fbad22d1",
    racine: "azahar-windows-msvc-2127.1.1",
    temoin: "azahar.exe",
  },
  melonds: {
    nom: "melonDS",
    version: "1.1",
    licence: "GPL-3.0",
    depot: "https://github.com/melonDS-emu/melonDS",
    pour: "ds",
    url: "https://github.com/melonDS-emu/melonDS/releases/download/1.1/melonDS-1.1-windows-x86_64.zip",
    sha256: "9f3f8a244103be20b5b657af5b0ed1b2a66bb20a7181476a6d294c9a53d4f8c8",
    racine: "",
    temoin: "melonDS.exe",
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
  },
};

for (const [id, o] of Object.entries(outils)) {
  o.dossier = () => path.join(chemins.outils, `${id}-${o.version}`);
  o.pret = () => fs.existsSync(path.join(o.dossier(), o.temoin));
}

async function telecharger(o, zip, avance) {
  let rep;
  try {
    rep = await fetch(o.url);
  } catch {
    throw new Souci(t`Impossible de télécharger ${o.nom}. Vérifie ta connexion Internet, puis réessaie.`);
  }
  if (!rep.ok)
    throw new Souci(
      t`GitHub a refusé le téléchargement de ${o.nom} (code ${rep.status}). Réessaie dans quelques minutes.`,
    );
  const total = Number(rep.headers.get("content-length")) || 0;
  const h = crypto.createHash("sha256");
  const fd = fs.openSync(zip, "w");
  let recu = 0;
  try {
    for await (const bloc of rep.body) {
      fs.writeSync(fd, bloc);
      h.update(bloc);
      recu += bloc.length;
      avance(total ? recu / total : 0);
    }
  } catch {
    throw new Souci(t`Le téléchargement de ${o.nom} s'est interrompu. Réessaie.`);
  } finally {
    fs.closeSync(fd);
  }
  if (h.digest("hex") !== o.sha256)
    throw new Souci(
      t`Le fichier reçu pour ${o.nom} n'est pas celui attendu. Il a été supprimé par sécurité.`,
    );
}

/** « console » : 3ds ou ds. Un émulateur n'est téléchargé que si un jeu en a besoin. */
const utile = (o, console_) => !o.pour || o.pour === console_;

async function installer(avance, console_) {
  for (const [id, o] of Object.entries(outils)) {
    if (!utile(o, console_) || o.pret()) continue;
    fs.mkdirSync(chemins.outils, { recursive: true });
    const zip = path.join(chemins.outils, `${id}.zip`);
    const tmp = path.join(chemins.outils, `${id}.tmp`);
    try {
      await telecharger(o, zip, (p) => avance({ texte: t`Téléchargement de ${o.nom}`, part: p }));
      avance({ texte: t`Installation de ${o.nom}`, part: null });
      fs.rmSync(tmp, { recursive: true, force: true });
      fs.mkdirSync(tmp);
      await new Promise((ok, non) =>
        execFile(
          path.join(process.env.SystemRoot, "System32", "tar.exe"),
          ["-xf", zip, "-C", tmp],
          { windowsHide: true },
          (e) =>
            e
              ? non(
                  new Souci(
                    t`Impossible d'extraire ${o.nom}. Vérifie qu'il reste de la place sur le disque.`,
                  ),
                )
              : ok(),
        ),
      );
      fs.rmSync(o.dossier(), { recursive: true, force: true });
      fs.renameSync(path.join(tmp, o.racine), o.dossier());
    } finally {
      fs.rmSync(zip, { force: true });
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
}

module.exports = {
  outils,
  installer,
  prets: (console_) => Object.values(outils).every((o) => !utile(o, console_) || o.pret()),
};
