// Lecture seule des en-têtes d'une ROM 3DS ou DS. La ROM n'est jamais ouverte en écriture.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const familles = require("./familles.cjs");
const { Souci } = require("./util.cjs");
const { t } = require("./langue.cjs");

// « famille » : jeux jumeaux, qui partagent leurs fichiers et leurs options.
const JEUX = {
  "0004000000055D00": { cle: "x", nom: "Pokémon X", famille: "xy" },
  "0004000000055E00": { cle: "y", nom: "Pokémon Y", famille: "xy" },
  "000400000011C400": { cle: "rubis-omega", nom: "Pokémon Rubis Oméga", famille: "oras" },
  "000400000011C500": { cle: "saphir-alpha", nom: "Pokémon Saphir Alpha", famille: "oras" },
  "0004000000164800": { cle: "soleil", nom: "Pokémon Soleil", famille: "sm" },
  "0004000000175E00": { cle: "lune", nom: "Pokémon Lune", famille: "sm" },
  "00040000001B5000": { cle: "ultra-soleil", nom: "Pokémon Ultra-Soleil", famille: "usum" },
  "00040000001B5100": { cle: "ultra-lune", nom: "Pokémon Ultra-Lune", famille: "usum" },
};

/** Jeux DS, par les trois premières lettres de leur code. La quatrième est la langue. */
const JEUX_DS = {
  ADA: { cle: "diamant", nom: "Pokémon Diamant", famille: "dp" },
  APA: { cle: "perle", nom: "Pokémon Perle", famille: "dp" },
  CPU: { cle: "platine", nom: "Pokémon Platine", famille: "pt" },
  IPK: { cle: "heartgold", nom: "Pokémon Or HeartGold", famille: "hgss" },
  IPG: { cle: "soulsilver", nom: "Pokémon Argent SoulSilver", famille: "hgss" },
  IRB: { cle: "noir", nom: "Pokémon Noir", famille: "nb" },
  IRA: { cle: "blanc", nom: "Pokémon Blanc", famille: "nb" },
  IRE: { cle: "noir2", nom: "Pokémon Noir 2", famille: "nb2" },
  IRD: { cle: "blanc2", nom: "Pokémon Blanc 2", famille: "nb2" },
};

const TOUS = [...Object.values(JEUX), ...Object.values(JEUX_DS)];
const ordre = (cle) => TOUS.findIndex((j) => j.cle === cle);
const famille = (cle) => TOUS.find((j) => j.cle === cle)?.famille;
const consoleDe = (cle) => familles.consoleDe(famille(cle));
const UNITE = 0x200;

function analyser(fichier) {
  const ext = path.extname(fichier).toLowerCase();
  if (ext === ".cia")
    throw new Souci(
      "Les fichiers .cia ne sont pas pris en charge. Il faut l'image de ta cartouche, en .3ds ou .cci.",
    );
  if (![".3ds", ".cci", ".cxi", ".nds"].includes(ext))
    throw new Souci("Ce fichier n'est pas une ROM 3DS ou DS. Formats acceptés : .3ds, .cci, .cxi ou .nds.");
  // Java reçoit ses arguments dans l'encodage Windows d'Europe de l'Ouest.
  if (/[^\u0000-\u00ff]/.test(fichier))
    throw new Souci(
      "Le chemin de la ROM contient des caractères spéciaux que le randomizer ne sait pas lire. Déplace la ROM dans un dossier au nom simple.",
    );

  let fd;
  try {
    fd = fs.openSync(fichier, "r");
  } catch {
    throw new Souci(
      "Impossible d'ouvrir la ROM. Vérifie qu'elle existe et qu'aucun autre programme ne la bloque.",
    );
  }
  try {
    const st = fs.fstatSync(fd);
    const taille = st.size;
    const lireA = (pos, n) => {
      const b = Buffer.alloc(n);
      fs.readSync(fd, b, 0, n, pos);
      return b;
    };
    const tete = lireA(0, 0x200);
    if (ext === ".nds") return deDs(fichier, tete, st);
    let debut = 0;
    if (tete.toString("latin1", 0x100, 0x104) === "NCSD") {
      debut = tete.readUInt32LE(0x120) * UNITE;
    } else if (tete.toString("latin1", 0x100, 0x104) !== "NCCH") {
      throw new Souci("Ce fichier n'a pas la structure d'un jeu 3DS. L'extraction a peut-être échoué.");
    }
    const ncch = lireA(debut, 0x200);
    if (ncch.toString("latin1", 0x100, 0x104) !== "NCCH")
      throw new Souci("La ROM est abîmée : le programme du jeu est introuvable. Refais l'extraction.");
    const fin = debut + ncch.readUInt32LE(0x104) * UNITE;
    if (fin > taille)
      throw new Souci(
        "La ROM est incomplète : il manque la fin du fichier. Refais l'extraction ou la copie.",
      );
    const titre = ncch.readBigUInt64LE(0x118).toString(16).toUpperCase().padStart(16, "0");
    const jeu = JEUX[titre];
    if (!jeu)
      throw Object.assign(
        new Souci(
          "Ce jeu n'est pas pris en charge. Cartouche accepte les huit jeux Pokémon de la 3DS : X, Y, Rubis Oméga, Saphir Alpha, Soleil, Lune, Ultra-Soleil et Ultra-Lune.",
        ),
        { autreJeu: true },
      );
    if (!(ncch[0x18f] & 0x04))
      throw new Souci(
        "La ROM est chiffrée : ni l'émulateur ni le randomizer ne peuvent la lire. Refais l'extraction de ta cartouche avec GodMode9 en choisissant la version déchiffrée (« decrypted »).",
      );
    return {
      ...jeu,
      titre,
      chemin: fichier,
      taille,
      modifie: Math.trunc(st.mtimeMs),
      produit: ncch.toString("latin1", 0x150, 0x160).replace(/\0+$/, ""),
      empreinte: crypto.createHash("sha256").update(tete).update(ncch).digest("hex"),
    };
  } finally {
    fs.closeSync(fd);
  }
}

function deDs(fichier, tete, st) {
  if (
    tete.toString("latin1", 0, 12).replace(/[\0-\x1f]/g, "").length < 4 ||
    tete.readUInt32LE(0x84) !== 0x4000
  )
    throw new Souci("Ce fichier n'a pas la structure d'un jeu DS. L'extraction a peut-être échoué.");
  const code = tete.toString("latin1", 0x0c, 0x10);
  const jeu = JEUX_DS[code.slice(0, 3)];
  if (!jeu)
    throw Object.assign(
      new Souci(
        "Ce jeu DS n'est pas pris en charge. Cartouche accepte Diamant, Perle, Platine, HeartGold, SoulSilver, Noir, Blanc, Noir 2 et Blanc 2.",
      ),
      { autreJeu: true },
    );
  if (tete.readUInt32LE(0x80) > st.size)
    throw new Souci("La ROM est incomplète : il manque la fin du fichier. Refais l'extraction ou la copie.");
  return {
    ...jeu,
    titre: code,
    chemin: fichier,
    taille: st.size,
    modifie: Math.trunc(st.mtimeMs),
    produit: `NTR-${code}`,
    empreinte: crypto.createHash("sha256").update(tete).digest("hex"),
  };
}

/** La ROM enregistrée est-elle toujours là, et est-ce toujours la même ? */
function controler(jeu) {
  if (!fs.existsSync(jeu.chemin))
    throw new Souci(
      t`La ROM de ${t(jeu.nom)} est introuvable. Elle a été déplacée ou renommée : ajoute-la de nouveau.`,
    );
  const r = analyser(jeu.chemin);
  if (r.empreinte !== jeu.empreinte || r.taille !== jeu.taille)
    throw new Souci(
      t`La ROM de ${t(jeu.nom)} a changé depuis son ajout. Remets la ROM d'origine pour continuer tes runs.`,
    );
}

module.exports = { analyser, controler, famille, consoleDe, ordre, JEUX, JEUX_DS };
