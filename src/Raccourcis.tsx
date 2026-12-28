// Les raccourcis en jeu, dans Options et dans le menu de la partie. Un clic sur une touche la change.
import { useState } from "react";
import {
  ACTIONS,
  completer,
  DEPART,
  enJeu,
  lireAppui,
  morceaux,
  SELECT,
} from "../electron/lib/combinaisons.cjs";
import { t } from "../electron/lib/langue.cjs";
import { nomBouton } from "./navigation";
import { agir, type Etat } from "./pont";
import { Attente } from "./Touches";

type Mode = "clavier" | "manette";

/** Donne « v » à une action. Si une autre s'en servait, elles échangent. */
function echanger<T>(carte: Record<string, T>, id: string, v: T) {
  const autre = Object.keys(carte).find((k) => k !== id && carte[k] === v);
  return { ...carte, [id]: v, ...(autre ? { [autre]: carte[id] } : {}) };
}

export function Raccourcis({ etat }: { etat: Etat }) {
  const { raccourcis: r, touches } = etat.reglages;
  const [attente, setAttente] = useState<{ id: string; nom: string; mode: Mode } | null>(null);
  const change = JSON.stringify(r) !== JSON.stringify(completer(DEPART, touches.clavier));
  const lire = (e: KeyboardEvent) => {
    if (["Shift", "Control", "Alt", "Meta", "AltGraph"].includes(e.key)) return null;
    const k = lireAppui(e);
    if (!k) return { souci: t("Cette touche ne peut pas servir de raccourci.") };
    return enJeu(k, touches.clavier) ? { souci: t("Cette touche sert déjà dans le jeu.") } : { v: k };
  };
  return (
    <div className="raccourcis">
      <p>{t("Clique sur une touche pour la changer.")}</p>
      <table>
        <thead>
          <tr>
            <th>{t("En jeu")}</th>
            <th>{t("Clavier")}</th>
            <th>{t("Manette")}</th>
          </tr>
        </thead>
        <tbody>
          {ACTIONS.map(([id, nom]) => {
            const clavier = morceaux(r.clavier[id])
              .map((x) => t(x))
              .join(" + ");
            const b = r.manette[id];
            const manette = b === null ? [] : [nomBouton(SELECT), nomBouton(b)];
            const cellule = (mode: Mode, touches: string[]) => (
              <button
                className="combinaison"
                aria-label={[t(nom), mode === "clavier" ? t("Clavier") : t("Manette"), ...touches].join(", ")}
                onClick={() => setAttente({ id, nom: t(nom), mode })}
              >
                {touches.length ? touches.map((x) => <kbd key={x}>{x}</kbd>) : "–"}
              </button>
            );
            return (
              <tr key={id}>
                <td>{t(nom)}</td>
                <td>{cellule("clavier", [clavier])}</td>
                <td>{cellule("manette", manette)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {change && <button onClick={() => agir("reglerRaccourcis", DEPART)}>{t("Remettre d'origine")}</button>}
      {attente && (
        <Attente<string>
          mode={attente.mode}
          nom={t`le raccourci « ${attente.nom} »`}
          lire={lire}
          refuser={(n) => (n === SELECT ? t("Select sert déjà à lancer les raccourcis.") : null)}
          fermer={() => setAttente(null)}
          choisir={(v) => {
            const { id, mode } = attente;
            agir("reglerRaccourcis", {
              ...r,
              [mode]: echanger<string | number | null>(r[mode], id, v),
            });
            setAttente(null);
          }}
        />
      )}
    </div>
  );
}
