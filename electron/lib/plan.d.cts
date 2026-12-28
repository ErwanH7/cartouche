type Zone = { x: number; y: number; l: number; h: number };
export function plan(l: number, h: number, disposition: string, fiche: boolean): { jeu: Zone; fiche: Zone | null; trou?: boolean };
