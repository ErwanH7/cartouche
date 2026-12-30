import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { describe, expect, it } from "vitest";
import { base, req } from "./aide";

const { dezipper } = req("../electron/lib/linux/archives.cjs");

/** Un zip fabriqué ici : un fichier serré ou non par nom. */
function zip(fichiers: Record<string, string>) {
  const corps: Buffer[] = [];
  const liste: Buffer[] = [];
  let place = 0;
  Object.entries(fichiers).forEach(([nom, texte], i) => {
    const contenu = i % 2 ? zlib.deflateRawSync(texte) : Buffer.from(texte);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(Buffer.byteLength(nom), 26);
    const entree = Buffer.alloc(46);
    entree.writeUInt32LE(0x02014b50, 0);
    entree.writeUInt16LE(i % 2 ? 8 : 0, 10);
    entree.writeUInt32LE(contenu.length, 20);
    entree.writeUInt16LE(Buffer.byteLength(nom), 28);
    entree.writeUInt32LE(place, 42);
    corps.push(local, Buffer.from(nom), contenu);
    liste.push(entree, Buffer.from(nom));
    place += 30 + Buffer.byteLength(nom) + contenu.length;
  });
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(Object.keys(fichiers).length, 10);
  fin.writeUInt32LE(place, 16);
  return Buffer.concat([...corps, ...liste, fin]);
}

describe("Linux : les archives", () => {
  const archive = path.join(base, "essai.zip");
  it("ouvre un zip, avec ses dossiers et ses accents", async () => {
    fs.writeFileSync(
      archive,
      zip({ "seul.txt": "un", "sous/dossier/é.txt": "deux".repeat(99), "vide/": "" }),
    );
    const sortie = path.join(base, "sortie");
    await dezipper(archive, sortie);
    expect(fs.readFileSync(path.join(sortie, "seul.txt"), "utf8")).toBe("un");
    expect(fs.readFileSync(path.join(sortie, "sous/dossier/é.txt"), "utf8")).toBe("deux".repeat(99));
    expect(fs.statSync(path.join(sortie, "vide")).isDirectory()).toBe(true);
  });
  it("n'écrit jamais hors du dossier", async () => {
    fs.writeFileSync(archive, zip({ "../dehors.txt": "x" }));
    await expect(dezipper(archive, path.join(base, "sortie"))).rejects.toThrow(/refusé/);
    expect(fs.existsSync(path.join(base, "dehors.txt"))).toBe(false);
  });
});

it.runIf(process.platform === "linux")("Linux : lit la mémoire d'un programme lancé ici", async () => {
  const processus = req("../electron/lib/processus.cjs");
  const code = `const b = Buffer.alloc(8 << 20); b.write("TEMOIN-CARTOUCHE", 4096);
    console.log("pret"); setInterval(() => b[0], 1000);`;
  const enfant = spawn(process.execPath, ["-e", code]);
  try {
    await new Promise((ok) => enfant.stdout.once("data", ok));
    const ouvert = processus.ouvrir(enfant.pid);
    const trouve = [...processus.zones(ouvert, 8 << 20)].some(({ base: debut, taille }) =>
      processus.lire(ouvert, debut, Math.min(taille, 64 << 20))?.includes("TEMOIN-CARTOUCHE"),
    );
    expect(trouve).toBe(true);
    expect(processus.lire(ouvert, 0, 16)).toBe(null);
    processus.fermer(ouvert);
  } finally {
    enfant.kill();
  }
});

describe.runIf(process.platform === "linux")("touches envoyées à l'émulateur", () => {
  const fenetre = req("../electron/lib/linux/premier-plan.cjs");

  it("remplace F13 à F24, absentes de Linux, par Maj + Ctrl + F1 à F12", () => {
    const [touche, qt] = fenetre.reservee(13);
    expect(touche).toEqual({ signe: 0xffbe, etat: 5 });
    expect(qt).toBe(0x01000030 + 0x06000000);
    expect(fenetre.reservee(24)[0].signe).toBe(0xffc9);
  });

  it("donne à chaque touche de la DS un signe différent", () => {
    const { DS, completer } = req("../electron/lib/touches.cjs");
    const { clavier } = completer();
    const signes = DS.map((x: { clavier: string }) => fenetre.versWindows(clavier[x.clavier]).signe);
    expect(new Set(signes).size).toBe(DS.length);
    expect(signes.every((s: number) => (s >= 0x20 && s < 0x7f) || s >= 0xff00)).toBe(true);
  });
});
