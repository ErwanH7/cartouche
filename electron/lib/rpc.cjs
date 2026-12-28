// Client de l'interface de pilotage d'Azahar (UDP local, port 45987).
// Protocole : src/core/rpc/packet.h et dist/scripting/AzaharRPC.py, version 2127.1.1.
const dgram = require("dgram");
const crypto = require("crypto");
const PORT = 45987;
const VERSION = 2;
const TETE = 16;
const MORCEAU = 32 * 1024;

const T = {
  ReadMemory: 1,
  WriteMemory: 2,
  ProcessList: 3,
  SetGetProcess: 4,
  TakeScreenshot: 5,
  ReadScreenshot: 6,
  GetPerfStats: 7,
  SaveState: 9,
  LoadState: 10,
};

function demander(type, a, b, { delai = 1000, essais = 1, suite = Buffer.alloc(0) } = {}) {
  return new Promise((ok, non) => {
    const s = dgram.createSocket("udp4");
    const id = crypto.randomBytes(4).readUInt32LE();
    const p = Buffer.concat([Buffer.alloc(TETE + 8), suite]);
    [VERSION, id, type, 8 + suite.length, a, b].forEach((v, i) => p.writeUInt32LE(v, i * 4));
    let reste = essais;
    let minuterie;
    const fin = (f, v) => {
      clearTimeout(minuterie);
      s.close();
      f(v);
    };
    const envoyer = () => {
      if (reste-- <= 0) return fin(non, new Error("Azahar ne répond pas"));
      s.send(p, PORT, "127.0.0.1");
      minuterie = setTimeout(envoyer, delai);
    };
    s.on("error", (e) => fin(non, e));
    s.on("message", (m) => {
      if (
        m.length < TETE ||
        m.readUInt32LE(4) !== id ||
        m.readUInt32LE(8) !== type ||
        m.readUInt32LE(12) !== m.length - TETE
      )
        return;
      fin(ok, m.subarray(TETE));
    });
    envoyer();
  });
}

/** Mesures, ou null si l'émulation ne tourne pas encore. */
async function mesures() {
  try {
    const d = await demander(T.GetPerfStats, 0, 0, { delai: 700 });
    return d.length >= 0x54
      ? { fpsSysteme: d.readDoubleLE(0), fpsJeu: d.readDoubleLE(8), vitesse: d.readDoubleLE(64) }
      : null;
  } catch {
    return null;
  }
}

// Pas de renvoi pour ces demandes : un doublon referait l'action.
const accepte = (d) => d.length >= 4 && d.readUInt32LE(0) === 1;
const sauverEtat = async (n) => accepte(await demander(T.SaveState, n, 0, { delai: 20000 }));
const chargerEtat = async (n) => accepte(await demander(T.LoadState, n, 0, { delai: 20000 }));

/** Image PNG de l'écran du jeu. */
async function capture(echelle = 0) {
  const d = await demander(T.TakeScreenshot, echelle, 0, { delai: 15000 });
  if (d.length < 16 || d.readUInt32LE(0) !== 0) throw new Error("Capture refusée");
  const taille = d.readUInt32LE(12);
  const blocs = [];
  for (let lu = 0; lu < taille;) {
    const b = await demander(T.ReadScreenshot, lu, Math.min(MORCEAU, taille - lu), { essais: 4 });
    if (!b.length) throw new Error("Capture incomplète");
    blocs.push(b);
    lu += b.length;
  }
  return Buffer.concat(blocs);
}

/** Programme à lire : il faut le désigner une fois par lancement. */
async function choisirProcessus(titre) {
  const d = await demander(T.ProcessList, 0, 64, { essais: 3 });
  const n = d.readUInt32LE(0);
  const voulu = BigInt("0x" + titre);
  for (let i = 0; i < n; i++)
    if (d.readBigUInt64LE(4 + i * 20 + 4) === voulu) {
      await demander(T.SetGetProcess, 1, d.readUInt32LE(4 + i * 20), { essais: 3 });
      return true;
    }
  return false;
}

/** Lit la mémoire du jeu. Une lecture se répète sans risque, d'où les nouveaux essais. */
async function lireMemoire(adresse, taille) {
  const blocs = [];
  for (let lu = 0; lu < taille;) {
    const b = await demander(T.ReadMemory, adresse + lu, Math.min(MORCEAU, taille - lu), {
      delai: 400,
      essais: 3,
    });
    if (!b.length) throw new Error("Mémoire illisible");
    blocs.push(b);
    lu += b.length;
  }
  return Buffer.concat(blocs);
}

const ecrireMemoire = (adresse, donnees) =>
  demander(T.WriteMemory, adresse, donnees.length, { suite: donnees });

module.exports = { choisirProcessus, lireMemoire, ecrireMemoire, mesures, sauverEtat, chargerEtat, capture };
