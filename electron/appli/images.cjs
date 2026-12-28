// Les images que la page demande par une adresse « etat:// ».
const fs = require("fs");
const { net, protocol } = require("electron");
const { pathToFileURL } = require("url");
const runs = require("../lib/runs.cjs");
const session = require("../lib/session.cjs");
const visuels = require("../lib/visuels.cjs");
const { imageDe } = require("./dossier.cjs");
const { jeux, leDossier } = require("./jeux.cjs");
const { reglages } = require("./reglages.cjs");

/** À appeler avant que l'appli soit prête. */
function declarer() {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: "etat",
      privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
    },
  ]);
}

/**
 * etat://ecran : l'image figée du jeu derrière le menu.
 * etat://image/<run>/<emplacement> : vignette d'une sauvegarde.
 * etat://visuel/<jeu>/<logo|fond> : images du jeu.
 * etat://modele/<jeu>/<nom> : un Pokémon.
 */
function servir() {
  protocol.handle("etat", async (req) => {
    const u = new URL(req.url);
    const [a, b] = u.pathname.slice(1).split("/");
    let f = null;
    try {
      if (u.host === "ecran") {
        const i = session.image();
        return i
          ? new Response(i, { headers: { "content-type": "image/png", "cache-control": "no-store" } })
          : new Response(null, { status: 404 });
      }
      if (u.host === "image") f = runs.imageEtat(a, Number(b));
      else if (u.host === "modele") {
        const j = jeux().find((x) => x.cle === a);
        if (j) f = await imageDe(j, b);
      } else {
        const j = [...jeux(), ...leDossier().autres].find((x) => x.cle === a);
        const x = !j
          ? null
          : b === "logo"
            ? { fichier: visuels.logoDe(a) }
            : visuels.fond(a, reglages().fonds?.[a] ?? "auto");
        f = x?.heros ? await imageDe(j, x.heros) : x?.fichier;
      }
    } catch {}
    if (!f || !fs.existsSync(f)) return new Response(null, { status: 404 });
    // La page dessine ces images dans une texture : sans cet en-tête, le navigateur l'interdit.
    const r = await net.fetch(pathToFileURL(f).href);
    return new Response(r.body, {
      headers: {
        "access-control-allow-origin": "*",
        "content-type": r.headers.get("content-type") ?? "image/png",
      },
    });
  });
}

module.exports = { declarer, servir };
