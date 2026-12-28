// Mises à jour, comme dans Cap. Deux sources, la plus récente gagne :
//  - ce PC : cartouche/release/version.json, écrit par « npm run release » ;
//  - GitHub : la dernière version publiée. La demande ne contient aucune donnée.
// L'installateur fait le remplacement une fois l'appli fermée, puis la relance. Les parties ne bougent pas.
const { spawn } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const chemins = require("./chemins.cjs");
const { Souci } = require("./util.cjs");
const { langue } = require("./langue.cjs");
const DEPOT = "Ismalav/cartouche";
const DOSSIER = process.env.CARTOUCHE_MAJ_DIR || path.join(os.homedir(), "cartouche", "release");
const TRAVAIL = path.join(chemins.base, "maj");
const API = process.env.CARTOUCHE_MAJ_API || `https://api.github.com/repos/${DEPOT}/releases/latest`;

function plusRecent(a, b) {
  const n = (v) =>
    String(v)
      .replace(/^v/, "")
      .split(".")
      .map((x) => parseInt(x, 10) || 0);
  const x = n(a);
  const y = n(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

/** Les notes publiées ont une partie par langue. Les anciennes, sans titre, restent entières. */
function notesPour(texte, l) {
  const parties = String(texte ?? "").split(/^## (English|Français)\s*$/m);
  const i = parties.indexOf(l === "en" ? "English" : "Français");
  return (i < 0 ? parties[0] : parties[i + 1]).replace(/^- /gm, "").trim();
}

function creer({ version, installee, quitter, change }) {
  let etat = { version: null, notes: "", phase: "repos", part: 0, vuLe: 0 };
  let source = null;
  const poser = (o) => {
    etat = { ...etat, ...o };
    change();
  };
  const surCePc = () => {
    try {
      const v = JSON.parse(fs.readFileSync(path.join(DOSSIER, "version.json"), "utf8"));
      const f = path.join(DOSSIER, `Installer-Cartouche-${v.version}.exe`);
      return fs.existsSync(f) ? { version: v.version, notes: v.notes, fichier: f } : null;
    } catch {
      return null;
    }
  };
  const surGithub = async () => {
    try {
      const r = await fetch(API, {
        headers: { "User-Agent": "Cartouche", Accept: "application/vnd.github+json" },
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) return null;
      const j = await r.json();
      const a = (j.assets ?? []).find((x) => /^Installer-Cartouche-.*\.exe$/i.test(x.name));
      return a
        ? {
            version: String(j.tag_name).replace(/^v/, ""),
            notes: String(j.body ?? "").slice(0, 2000),
            enLigne: a,
          }
        : null;
    } catch {
      return null;
    }
  };
  async function verifier() {
    if (etat.phase !== "repos") return;
    const l = [surCePc(), await surGithub()].filter((s) => s && plusRecent(s.version, version));
    source = l.length === 2 && plusRecent(l[1].version, l[0].version) ? l[1] : (l[0] ?? null);
    poser({ version: source?.version ?? null, notes: source?.notes ?? "", vuLe: Date.now() });
  }
  async function telecharger(a) {
    const f = path.join(TRAVAIL, "installateur.exe");
    let r;
    try {
      r = await fetch(a.browser_download_url, { headers: { "User-Agent": "Cartouche" } });
    } catch {}
    if (!r?.ok || !r.body)
      throw new Souci("Le téléchargement n'a pas démarré. Vérifie ta connexion, puis réessaie.");
    const h = crypto.createHash("sha256");
    const fd = fs.openSync(f, "w");
    let recu = 0;
    let vu = 0;
    try {
      for await (const c of r.body) {
        fs.writeSync(fd, c);
        h.update(c);
        recu += c.length;
        if (recu / a.size - vu > 0.02) poser({ part: (vu = recu / a.size) });
      }
    } catch {
      throw new Souci("Le téléchargement s'est interrompu. Réessaie.");
    } finally {
      fs.closeSync(fd);
    }
    if (!a.digest || a.digest !== "sha256:" + h.digest("hex"))
      throw new Souci("Le fichier téléchargé est abîmé. Réessaie.");
    return f;
  }
  async function installer() {
    if (etat.phase !== "repos") return;
    if (!installee) throw new Souci("Seule l'application installée peut se mettre à jour.");
    if (!source) throw new Souci("Aucune nouvelle version.");
    try {
      poser({ phase: "telechargement", part: 0 });
      nettoyer();
      fs.mkdirSync(TRAVAIL, { recursive: true });
      const f = source.fichier ?? (await telecharger(source.enLigne));
      poser({ phase: "installation", part: 1 });
      const p = spawn(
        f,
        [
          "/maj",
          `/pid=${process.pid}`,
          ...(process.env.CARTOUCHE_MAJ_CIBLE ? [`/dossier=${process.env.CARTOUCHE_MAJ_CIBLE}`] : []),
        ],
        { detached: true, stdio: "ignore", cwd: os.tmpdir() },
      );
      await new Promise((ok, non) => {
        p.once("spawn", ok);
        p.once("error", () =>
          non(new Souci("L'installation n'a pas pu démarrer. Ton antivirus l'a peut-être bloquée.")),
        );
      });
      p.unref();
      quitter();
    } catch (e) {
      poser({ phase: "repos" });
      throw e;
    }
  }
  return { verifier, installer, etat: () => ({ ...etat, notes: notesPour(etat.notes, langue()) }) };
}

const nettoyer = () => {
  try {
    fs.rmSync(TRAVAIL, { recursive: true, force: true });
  } catch {}
};

module.exports = { creer, notesPour, nettoyer, plusRecent, DEPOT };
