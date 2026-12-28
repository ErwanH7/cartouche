// Pictogrammes des types et des sortes d'attaques, dessinés pour l'appli. Les couleurs viennent des classes t-… (styles.css).
import { t } from "../electron/lib/langue.cjs";

export const TYPES: Record<string, string> = {
  NORMAL: "Normal",
  FIRE: "Feu",
  WATER: "Eau",
  ELECTRIC: "Électrik",
  GRASS: "Plante",
  ICE: "Glace",
  FIGHTING: "Combat",
  POISON: "Poison",
  GROUND: "Sol",
  FLYING: "Vol",
  PSYCHIC: "Psy",
  BUG: "Insecte",
  ROCK: "Roche",
  GHOST: "Spectre",
  DRAGON: "Dragon",
  DARK: "Ténèbres",
  STEEL: "Acier",
  FAIRY: "Fée",
};

export const GENRES: Record<string, string> = { PHYSICAL: "Physique", SPECIAL: "Spéciale", STATUS: "Statut" };

const D: Record<string, string> = {
  NORMAL: "M12 6a6 6 0 1 0 0 12a6 6 0 0 0 0-12zm0 3a3 3 0 1 1 0 6a3 3 0 0 1 0-6z",
  FIRE: "M12.500 4c.6 3.400 4.700 5 4.700 9.600a5.200 5.200 0 0 1-10.400 0c0-2 1-3.400 2.100-4.700.2 1.300.7 2.100 1.600 2.600C10.700 8.800 10.900 6.300 12.500 4z",
  WATER:
    "M12 4c2.800 3.700 5.300 6.400 5.300 9.600a5.300 5.300 0 0 1-10.600 0C6.700 10.400 9.200 7.700 12 4z",
  ELECTRIC: "M13.800 4 6.800 13.200h4.300L9.600 20l7.600-9.700h-4.600z",
  GRASS: "M5.500 18.800C4.300 10.500 9.300 5.200 19 5c.2 9.300-4.600 14-10.800 12.600L14 10.800 7.300 16z",
  ICE: "M11 4h2v4l2.700-1.600 1 1.700L14 9.700l0 .6 3.900-2.200 1 1.700L15 12l3.900 2.200-1 1.700L14 13.700v.6l2.700 1.600-1 1.700L13 16v4h-2v-4l-2.700 1.600-1-1.700 2.700-1.600v-.6l-3.900 2.200-1-1.700L9 12 5.100 9.800l1-1.700L10 10.300v-.6L7.300 8.100l1-1.700L11 8z",
  FIGHTING:
    "M6.500 7h2.400v3h.5V5.800h2.500V10h.5V5.800h2.500V10h.5V7h2.300v7.500a4 4 0 0 1-4 4h-3.200a4 4 0 0 1-4-4z",
  POISON:
    "M9.200 6a4.700 4.700 0 1 0 0 9.400a4.700 4.700 0 0 0 0-9.400zM16.600 5a2.300 2.300 0 1 0 0 4.600a2.300 2.300 0 0 0 0-4.600zM15.800 12.500a3.100 3.100 0 1 0 0 6.200a3.100 3.100 0 0 0 0-6.200z",
  GROUND: "M4.500 17 9.200 8.200h5.600L19.500 17zM9.300 14.800h5.400l-1.500-3.200h-2.400z",
  FLYING:
    "M4 9c5 .3 7.300-3.500 16-3.200-.6 2.600-2.300 4-4.300 4.500l2.200.4c-.9 2-2.500 2.900-4.400 3l1.500.9C12.500 18.300 5 17.500 4 9z",
  PSYCHIC:
    "M3.500 12c4.300-6.700 12.700-6.700 17 0-4.300 6.700-12.700 6.700-17 0zM12 8.600a3.400 3.400 0 1 0 0 6.800a3.400 3.400 0 0 0 0-6.800z",
  BUG: "M8.300 4.500 10.200 7h3.600l1.900-2.500 1.500 1.200-1.800 2.300H8.600L6.800 5.700zM11.300 9v10.300C7.800 18.800 6 16.300 6 13.200c0-1.700.4-3 1.200-4.200zM12.700 9h4.100c.8 1.200 1.200 2.500 1.200 4.200 0 3.100-1.800 5.600-5.300 6.100z",
  ROCK: "M8.300 5.500h6.500L19.500 11l-3 7.500H8L4.500 12.500zM9.500 8l-2 4 3.500-1.500z",
  GHOST:
    "M6 19v-8a6 6 0 0 1 12 0v8l-3-2.200-3 2.200-3-2.200zM9.700 9.500a1.300 1.500 0 1 0 0 3a1.300 1.500 0 0 0 0-3zM14.300 9.500a1.300 1.500 0 1 0 0 3a1.300 1.500 0 0 0 0-3z",
  DRAGON:
    "M12 3.500 14.300 9l5.700-2.500-3 6 2.500 2.500-4.500 1-3 4.500-3-4.500-4.500-1L7 12.500l-3-6L9.700 9z",
  DARK: "M15.500 5a8 8 0 1 0 0 14a9 9 0 0 1 0-14z",
  STEEL: "M8.200 5h7.600l4 7-4 7H8.200l-4-7zM12 8.800a3.200 3.200 0 1 0 0 6.400a3.200 3.200 0 0 0 0-6.400z",
  FAIRY:
    "M12 19.300C5.800 15 4 12.200 4 9.500a4.100 4.100 0 0 1 8-1.300 4.100 4.100 0 0 1 8 1.300c0 2.700-1.800 5.500-8 9.800z",
};

/** Pastille ronde à la couleur du type. */
export const IconeType = ({ n }: { n: string }) => (
  <svg
    viewBox="0 0 24 24"
    role="img"
    aria-label={t(TYPES[n] ?? n)}
    className={"ic-type t-" + n.toLowerCase()}
  >
    <title>{t(TYPES[n] ?? n)}</title>
    <circle cx="12" cy="12" r="12" />
    <path fillRule="evenodd" d={D[n] ?? D.NORMAL} />
  </svg>
);

const G: Record<string, string> = {
  PHYSICAL:
    "M12 2l2 5.500L19 5l-2.500 5L22 12l-5.500 2L19 19l-5-2.500L12 22l-2-5.500L5 19l2.500-5L2 12l5.500-2L5 5l5 2.500z",
  SPECIAL:
    "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zm0 3.200a5.800 5.800 0 1 1 0 11.600a5.800 5.800 0 0 1 0-11.600zM12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z",
  STATUS: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zm0 2.500v13a6.500 6.500 0 0 0 0-13z",
};

export const IconeGenre = ({ n }: { n: string }) => (
  <svg
    viewBox="0 0 24 24"
    role="img"
    aria-label={t(GENRES[n] ?? "")}
    className={"ic-genre g-" + n.toLowerCase()}
  >
    <title>{t(GENRES[n] ?? "")}</title>
    <path fillRule="evenodd" d={G[n]} />
  </svg>
);
