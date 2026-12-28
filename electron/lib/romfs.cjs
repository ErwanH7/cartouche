// Lit des fichiers dans la ROM du joueur, sans jamais y écrire et sans la charger entière : NCSD, NCCH, RomFS, puis archives GARC.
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
      const u = (i) => n.readUInt32LE(i);
      this.reps = this.lire(this.base + u(0x0c), u(0x10));
      this.fics = this.lire(this.base + u(0x1c), u(0x20));
      this.donnees = this.base + u(0x24);
    } catch (x) {
      this.fermer();
      throw x;
    }
  }
  lire(ou, n) {
    const b = Buffer.allocUnsafe(n);
    let lu = 0;
    while (lu < n) {
      const k = fs.readSync(this.fd, b, lu, n - lu, ou + lu);
      if (!k) throw new Error("ROM trop courte");
      lu += k;
    }
    return b;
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
    let d = 0;
    for (const p of parts) d = chercher(this.reps, 0x18, this.reps.readUInt32LE(d + 8), p, 4);
    const f = chercher(this.fics, 0x20, this.reps.readUInt32LE(d + 12), nom, 4);
    return {
      ou: this.donnees + Number(this.fics.readBigUInt64LE(f + 8)),
      taille: Number(this.fics.readBigUInt64LE(f + 16)),
    };
  }
  /** Table d'une archive GARC : place de chaque fichier. */
  garc(chemin) {
    let g = this.archives.get(chemin);
    if (g) return g;
    const { ou } = this.trouver(chemin);
    const t = this.lire(ou, 0x24);
    if (t.toString("latin1", 0, 4) !== "CRAG") throw new Error("GARC attendu");
    const donnees = ou + t.readUInt32LE(0x10);
    const fato = ou + t.readUInt32LE(4);
    const o = this.lire(fato, 12);
    const n = o.readUInt16LE(8);
    const entrees = this.lire(fato + 12, n * 4);
    const fatb = fato + o.readUInt32LE(4);
    const b = this.lire(fatb, this.lire(fatb + 4, 4).readUInt32LE());
    const fichiers = Array.from({ length: n }, (_, i) => {
      const p = 12 + entrees.readUInt32LE(i * 4);
      const bits = b.readUInt32LE(p);
      const r = [];
      for (let k = 0, q = p + 4; k < 32; k++)
        if ((bits >>> k) & 1) {
          r.push([donnees + b.readUInt32LE(q), b.readUInt32LE(q + 8)]);
          q += 12;
        }
      return r;
    });
    g = {
      n,
      fichier: (i, sous = 0) => {
        const x = fichiers[i]?.[sous];
        if (!x) return null;
        const d = this.lire(x[0], x[1]);
        return d[0] === 0x11 ? lz11(d) : d;
      },
      taille: (i) => fichiers[i]?.[0]?.[1] ?? 0,
    };
    this.archives.set(chemin, g);
    return g;
  }
}

/** Décompression LZ11 de Nintendo. Rend le bloc d'origine si ce n'en est pas un. */
function lz11(s) {
  let taille = s.readUInt32LE(0) >>> 8;
  let i = 4;
  if (!taille) {
    taille = s.readUInt32LE(4);
    i = 8;
  }
  if (taille > 64 << 20 || taille < s.length / 2) return s;
  const r = Buffer.allocUnsafe(taille);
  let o = 0;
  while (o < taille && i < s.length) {
    const f = s[i++];
    for (let k = 7; k >= 0 && o < taille && i < s.length; k--) {
      if (!((f >> k) & 1)) {
        r[o++] = s[i++];
        continue;
      }
      const a = s[i++];
      const h = a >> 4;
      let l;
      let d;
      if (h === 0) {
        const b = s[i++];
        const c = s[i++];
        l = (((a & 15) << 4) | (b >> 4)) + 0x11;
        d = ((b & 15) << 8) | c;
      } else if (h === 1) {
        const b = s[i++];
        const c = s[i++];
        const e = s[i++];
        l = (((a & 15) << 12) | (b << 4) | (c >> 4)) + 0x111;
        d = ((c & 15) << 8) | e;
      } else {
        l = h + 1;
        d = ((a & 15) << 8) | s[i++];
      }
      d++;
      if (d > o) return s;
      for (let j = 0; j < l && o < taille; j++, o++) r[o] = r[o - d];
    }
  }
  return r;
}

module.exports = { Rom, lz11 };
