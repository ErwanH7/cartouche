// Lit des fichiers dans la ROM du joueur, sans jamais y écrire et sans la charger entière : NCSD, NCCH,
// RomFS, puis archives GARC.
const fs = require("fs");
const UNITE = 0x200;

class Rom {
  constructor(chemin) {
    this.chemin = chemin;
    this.fd = fs.openSync(chemin, "r");
    this.dossiers = new Map();
    this.archives = new Map();
    try {
      let ncch = 0;
      if (this.lire(0x100, 4).toString() === "NCSD") ncch = this.lire(0x120, 4).readUInt32LE() * UNITE;
      if (this.lire(ncch + 0x100, 4).toString() !== "NCCH") throw new Error("NCCH absent");
      this.ncch = ncch;
      const romfs = ncch + this.lire(ncch + 0x1b0, 4).readUInt32LE() * UNITE;
      const e = this.lire(romfs, 0x60);
      if (e.toString("latin1", 0, 4) !== "IVFC") throw new Error("RomFS absent");
      const bloc = 2 ** e.readUInt32LE(0x4c);
      this.base = romfs + Math.ceil((0x60 + e.readUInt32LE(8)) / bloc) * bloc;
      const n = this.lire(this.base, 0x28);
      const entier = (i) => n.readUInt32LE(i);
      this.reps = this.lire(this.base + entier(0x0c), entier(0x10));
      this.fics = this.lire(this.base + entier(0x1c), entier(0x20));
      this.donnees = this.base + entier(0x24);
    } catch (x) {
      this.fermer();
      throw x;
    }
  }
  lire(debut, taille) {
    const octets = Buffer.allocUnsafe(taille);
    let recus = 0;
    while (recus < taille) {
      const lus = fs.readSync(this.fd, octets, recus, taille - recus, debut + recus);
      if (!lus) throw new Error("ROM trop courte");
      recus += lus;
    }
    return octets;
  }
  fermer() {
    fs.closeSync(this.fd);
  }
  /** Place d'un fichier du RomFS : { ou, taille }. */
  trouver(chemin) {
    const parts = chemin.split("/");
    const nom = parts.pop();
    const chercher = (table, tete, place, voulu, suivant) => {
      for (let i = place; i !== 0xffffffff; i = table.readUInt32LE(i + suivant)) {
        const l = table.readUInt32LE(i + tete - 4);
        if (table.toString("utf16le", i + tete, i + tete + l) === voulu) return i;
      }
      throw new Error("Absent : " + chemin);
    };
    let repertoire = 0;
    for (const p of parts)
      repertoire = chercher(this.reps, 0x18, this.reps.readUInt32LE(repertoire + 8), p, 4);
    const trouve = chercher(this.fics, 0x20, this.reps.readUInt32LE(repertoire + 12), nom, 4);
    return {
      ou: this.donnees + Number(this.fics.readBigUInt64LE(trouve + 8)),
      taille: Number(this.fics.readBigUInt64LE(trouve + 16)),
    };
  }
  /** Table d'une archive GARC : place de chaque fichier. */
  garc(chemin) {
    let archive = this.archives.get(chemin);
    if (archive) return archive;
    const { ou: debut } = this.trouver(chemin);
    const t = this.lire(debut, 0x24);
    if (t.toString("latin1", 0, 4) !== "CRAG") throw new Error("GARC attendu");
    const donnees = debut + t.readUInt32LE(0x10);
    const fato = debut + t.readUInt32LE(4);
    const entete = this.lire(fato, 12);
    const nombre = entete.readUInt16LE(8);
    const entrees = this.lire(fato + 12, nombre * 4);
    const fatb = fato + entete.readUInt32LE(4);
    const tableFichiers = this.lire(fatb, this.lire(fatb + 4, 4).readUInt32LE());
    const fichiers = Array.from({ length: nombre }, (_, i) => {
      const place = 12 + entrees.readUInt32LE(i * 4);
      const bits = tableFichiers.readUInt32LE(place);
      const morceaux = [];
      for (let k = 0, lu = place + 4; k < 32; k++)
        if ((bits >>> k) & 1) {
          morceaux.push([donnees + tableFichiers.readUInt32LE(lu), tableFichiers.readUInt32LE(lu + 8)]);
          lu += 12;
        }
      return morceaux;
    });
    archive = {
      n: nombre,
      fichier: (i, sous = 0) => {
        const x = fichiers[i]?.[sous];
        if (!x) return null;
        const d = this.lire(x[0], x[1]);
        return d[0] === 0x11 ? lz11(d) : d;
      },
      taille: (i) => fichiers[i]?.[0]?.[1] ?? 0,
    };
    this.archives.set(chemin, archive);
    return archive;
  }
}

/** Décompression LZ11 de Nintendo. Rend le bloc d'origine si ce n'en est pas un. */
function lz11(source) {
  let taille = source.readUInt32LE(0) >>> 8;
  let i = 4;
  if (!taille) {
    taille = source.readUInt32LE(4);
    i = 8;
  }
  if (taille > 64 << 20 || taille < source.length / 2) return source;
  const sortie = Buffer.allocUnsafe(taille);
  let ecrit = 0;
  while (ecrit < taille && i < source.length) {
    const drapeaux = source[i++];
    for (let k = 7; k >= 0 && ecrit < taille && i < source.length; k--) {
      if (!((drapeaux >> k) & 1)) {
        sortie[ecrit++] = source[i++];
        continue;
      }
      const octet = source[i++];
      const haut = octet >> 4;
      let longueur;
      let recul;
      if (haut === 0) {
        const octets = source[i++];
        const c = source[i++];
        longueur = (((octet & 15) << 4) | (octets >> 4)) + 0x11;
        recul = ((octets & 15) << 8) | c;
      } else if (haut === 1) {
        const octets = source[i++];
        const c = source[i++];
        const e = source[i++];
        longueur = (((octet & 15) << 12) | (octets << 4) | (c >> 4)) + 0x111;
        recul = ((c & 15) << 8) | e;
      } else {
        longueur = haut + 1;
        recul = ((octet & 15) << 8) | source[i++];
      }
      recul++;
      if (recul > ecrit) return source;
      for (let j = 0; j < longueur && ecrit < taille; j++, ecrit++) sortie[ecrit] = sortie[ecrit - recul];
    }
  }
  return sortie;
}

module.exports = { Rom, lz11 };
