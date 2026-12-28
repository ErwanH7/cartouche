import { useEffect, useRef, useState } from "react";
import { agir } from "./pont";
import { combien, refus } from "../electron/lib/favoris.cjs";
import { t } from "../electron/lib/langue.cjs";

export type Espece = { id: number; nom: string; total: number; legendaire: boolean };

const simple = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Huit Pokémon au plus dont le nom contient ce qui est écrit, ceux qui commencent pareil d'abord. */
export const chercher = (l: Espece[], texte: string, sauf: number[]) => {
  const v = simple(texte.trim());
  if (!v) return [];
  return l
    .filter((e) => simple(e.nom).includes(v) && !sauf.includes(e.id))
    .sort((a, b) => Number(simple(b.nom).startsWith(v)) - Number(simple(a.nom).startsWith(v)))
    .slice(0, 8);
};

/** Les favoris d'IronMon : si l'un d'eux est proposé en starter, on a le droit de le choisir. */
export function Favoris({
  choisis,
  jeu,
  niveau,
  nomNiveau,
  fermer,
}: {
  choisis: number[];
  jeu: { nom: string; famille: string };
  niveau: string;
  nomNiveau: string;
  fermer: () => void;
}) {
  const max = combien(jeu.famille);
  const d = useRef<HTMLDialogElement>(null);
  const [tout, setTout] = useState<{ jeu: string; l: Espece[] } | null>(null);
  const [v, setV] = useState("");
  useEffect(() => {
    d.current?.showModal();
    agir("especes").then((x) => (x?.l ? setTout(x) : d.current?.close()));
  }, []);
  const par = new Map(tout?.l.map((e) => [e.id, e]));
  const leg = choisis.some((n) => par.get(n)?.legendaire);
  const plein = choisis.length >= max;
  const trouves = tout ? chercher(tout.l, v, choisis) : [];
  const poser = (l: number[]) => agir("reglerFavoris", l);
  const image = (e: Espece) => <img alt="" src={`etat://modele/${tout!.jeu}/${e.id}-0-0-0`} />;
  return (
    <dialog ref={d} onClose={fermer} className="favoris">
      <h2>{t("Mes favoris IronMon")}</h2>
      <p>{t`${max} au plus, dont un légendaire. Proposé en starter, tu peux le prendre.`}</p>
      <p className="droit">
        <strong>{t`${
          choisis.filter((n, i) => {
            const e = par.get(n);
            return e && !refus(jeu.famille, niveau, i, e);
          }).length
        } sur ${max}`}</strong>{" "}
        {t`Affiché pour IronMon ${nomNiveau}.`}
      </p>
      {!tout ? (
        <p role="status">{t("Lecture des Pokémon de ton jeu…")}</p>
      ) : (
        <>
          <ul className="choisis">
            {choisis.map((n, i) => {
              const e = par.get(n);
              const non = e && refus(jeu.famille, niveau, i, e);
              return (
                e && (
                  <li key={n}>
                    <button
                      className={non ? "refuse" : undefined}
                      title={t("Retirer")}
                      aria-label={t`Retirer ${e.nom} des favoris`}
                      onClick={() => poser(choisis.filter((x) => x !== n))}
                    >
                      {image(e)}
                      <strong>{e.nom}</strong>
                      <span>{non ? t(non) : t("Compte")}</span>
                    </button>
                  </li>
                )
              );
            })}
          </ul>
          <input
            type="text"
            className="champ"
            aria-label={t("Chercher un Pokémon")}
            placeholder={plein ? t("Retire un favori d'abord") : t("Chercher un Pokémon")}
            disabled={plein}
            value={v}
            spellCheck={false}
            autoFocus
            onChange={(e) => setV(e.target.value)}
          />
          {v.trim() && !trouves.length && <p className="souci">{t("Aucun Pokémon de ce nom.")}</p>}
          <ul className="choisis trouves">
            {trouves.map((e) => (
              <li key={e.id}>
                <button
                  disabled={plein || (e.legendaire && leg)}
                  onClick={() => {
                    poser([...choisis, e.id]);
                    setV("");
                  }}
                >
                  {image(e)}
                  <strong>{e.nom}</strong>
                  <span>
                    {refus(jeu.famille, niveau, 0, e)
                      ? t(refus(jeu.famille, niveau, 0, e)!)
                      : e.legendaire
                        ? leg
                          ? t("Un seul légendaire")
                          : t`Légendaire, ${e.total}`
                        : t`Total ${e.total}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="barre">
        <button data-retour onClick={() => d.current?.close()}>
          {t("Fermer")}
        </button>
      </div>
    </dialog>
  );
}
