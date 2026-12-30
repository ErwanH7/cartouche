// Ce que deux Cartouche se disent. Un message inconnu ou mal formé est ignoré.

/** À augmenter quand deux versions ne peuvent plus échanger ensemble. */
export const PROTOCOLE = 1;

/** Le Pokémon tel qu'il voyage. Son contenu est contrôlé par le programme (electron/lib/colis.cjs). */
export type Colis = { octets: string; generation: number };

/** « moi » et « toi » : les numéros des deux offres, vus par celui qui envoie. */
type Accord = { moi: number; toi: number };

export type Message =
  | { genre: "bonjour"; protocole: number; pseudo: string; graine: string }
  | { genre: "inviter" }
  | { genre: "quitter" }
  | { genre: "annuler" }
  | { genre: "poser"; numero: number; colis: Colis | null }
  | ({ genre: "valider" } & Accord)
  | ({ genre: "pret" } & Accord);

const estNumero = (valeur: unknown) => Number.isSafeInteger(valeur) && (valeur as number) >= 0;
const estAccord = ({ moi, toi }: Record<string, unknown>) => estNumero(moi) && estNumero(toi);
const estColis = (valeur: any) =>
  valeur === null || (typeof valeur === "object" && typeof valeur.octets === "string");

const CONTROLES: Record<Message["genre"], (recu: Record<string, unknown>) => boolean> = {
  bonjour: ({ protocole, pseudo, graine }) =>
    estNumero(protocole) && typeof pseudo === "string" && /^[0-9a-f]{64}$/.test(String(graine)),
  inviter: () => true,
  quitter: () => true,
  annuler: () => true,
  poser: ({ numero, colis }) => estNumero(numero) && estColis(colis),
  valider: estAccord,
  pret: estAccord,
};

export function lireMessage(recu: unknown): Message | null {
  if (!recu || typeof recu !== "object") return null;
  const { genre } = recu as { genre?: unknown };
  if (typeof genre !== "string" || !Object.hasOwn(CONTROLES, genre)) return null;
  return CONTROLES[genre as Message["genre"]](recu as Record<string, unknown>) ? (recu as Message) : null;
}
