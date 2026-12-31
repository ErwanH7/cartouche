import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { req } from "./aide";

const { outils, extraire } = req("../electron/lib/outils.cjs");
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "cartouche-outils-"));
const windows = process.env.SystemRoot;

/** Un Windows dont l'outil d'archive échoue toujours, comme celui de Windows 10 devant un .7z. */
beforeAll(() => {
  fs.mkdirSync(path.join(dossier, "System32"));
  process.env.SystemRoot = dossier;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterAll(() => {
  process.env.SystemRoot = windows;
  vi.unstubAllGlobals();
  fs.rmSync(dossier, { recursive: true, force: true });
});

it.skipIf(process.platform === "linux")("Un .7z que Windows n'ouvre pas passe par 7-Zip", async () => {
  const demandes: string[] = [];
  vi.stubGlobal("fetch", async (adresse: string) => {
    demandes.push(adresse);
    throw new Error("hors ligne");
  });
  await expect(extraire(outils.mgba, "archive", dossier)).rejects.toThrow("7-Zip");
  expect(demandes).toEqual([expect.stringMatching(/ip7z\/7zip.*7zr\.exe$/)]);
});

it.skipIf(process.platform === "linux")("Un .zip abîmé n'appelle pas 7-Zip", async () => {
  const appel = vi.fn();
  vi.stubGlobal("fetch", appel);
  await expect(extraire(outils.melonds, "archive", dossier)).rejects.toThrow("extraire melonDS");
  expect(appel).not.toHaveBeenCalled();
});
