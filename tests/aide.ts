import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { afterAll } from "vitest";

// Chaque fichier de tests a son propre dossier de données : les modules le lisent dès leur chargement.
export const base = fs.mkdtempSync(path.join(os.tmpdir(), "cartouche-"));
process.env.CARTOUCHE_DATA_DIR = base;
afterAll(() => fs.rmSync(base, { recursive: true, force: true }));

export const req = createRequire(import.meta.url);

/** Fausse ROM : seulement des en-têtes, aucun contenu de jeu. */
export function fausse(
  nom: string,
  { titre = 0x00040000001b5000n, dechiffree = true, tronquee = false } = {},
) {
  const b = Buffer.alloc(0x4000 + 0x2000);
  b.write("NCSD", 0x100);
  b.writeUInt32LE(0x20, 0x120);
  b.write("NCCH", 0x4100);
  b.writeUInt32LE(tronquee ? 0x9999 : 0x10, 0x4104);
  b.writeBigUInt64LE(titre, 0x4118);
  b[0x418f] = dechiffree ? 4 : 0;
  const f = path.join(base, nom);
  fs.writeFileSync(f, b);
  return f;
}
