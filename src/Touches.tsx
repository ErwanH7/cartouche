import { useEffect, useRef, useState } from "react";
import {
  changer,
  SEUL_3DS,
  codeClavier,
  DEPART,
  DEPLACER,
  deplacerAvec,
  GROUPES,
  nomClavier,
  type Touches,
} from "../electron/lib/touches.cjs";
import { enJeu } from "../electron/lib/combinaisons.cjs";
import { t } from "../electron/lib/langue.cjs";
import { agir, type Etat } from "./pont";
import { attendreBouton, manettePresente, nomBouton } from "./navigation";

type Mode = "clavier" | "manette";

const reserve = (k: string) =>
  /^F\d+$/.test(k)
    ? t("Les touches F1 à F12 servent aux raccourcis de Cartouche.")
    : t("Cette touche ne peut pas servir en jeu. Essaies-en une autre.");

/** Toutes les touches du jeu, au clavier et à la manette. Chaque changement est gardé tout de suite. */
export function PageTouches({ etat, fermer }: { etat: Etat; fermer: () => void }) {
  const ds = etat.jeux.length > 0 && etat.jeux.every((j) => j.console === "ds");
  const c = etat.reglages.touches;
  const [mode, setMode] = useState<Mode>(() => (manettePresente() ? "manette" : "clavier"));
  const [attente, setAttente] = useState<{ id: string; nom: string } | null>(null);
  const garder = (n: Touches) => agir("reglerTouches", n);
  const nom = (n: number) => (mode === "manette" ? nomBouton(n) : t(nomClavier(n)));
  const croix = mode === "manette" && c.deplacer === "croix";
  const depart =
    mode === "manette"
      ? { ...c, manette: DEPART.manette, deplacer: DEPART.deplacer }
      : { ...c, clavier: DEPART.clavier };
  const change = JSON.stringify(depart) !== JSON.stringify(c);
  return (
    <section className="page">
      <h1>{t("Touches")}</h1>
      <div className="entete">
        <div
          className="segments gauche"
          data-pages={t("Appareil")}
          role="radiogroup"
          aria-label={t("Appareil")}
        >
          {(["clavier", "manette"] as const).map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={mode === m}
              data-premier={mode === m ? "" : undefined}
              onClick={() => setMode(m)}
            >
              {m === "clavier" ? t("Clavier") : t("Manette")}
            </button>
          ))}
        </div>
        <button disabled={!change} data-y={t("Remettre d'origine")} onClick={() => garder(depart)}>
          {t("Remettre d'origine")}
        </button>
      </div>
      <p className="consigne">{t("Au prochain lancement du jeu.")}</p>
      {mode === "manette" && (
        <div className="ligne">
          <div>
            <strong>{t("Se déplacer avec")}</strong>
            <p>
              {croix
                ? t("Le stick gauche remplace alors la croix de la console.")
                : t("L'autre stick sert de petit stick C.")}
            </p>
          </div>
          <div className="segments" role="radiogroup" aria-label={t("Se déplacer avec")}>
            {DEPLACER.map(([v, n]) => (
              <button
                key={v}
                role="radio"
                aria-checked={c.deplacer === v}
                onClick={() => garder(deplacerAvec(c, v))}
              >
                {t(n)}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="groupes">
        {GROUPES.filter((g) => !(ds && g.nom === "Petit stick C") && (!ds || !g.croix || mode === "manette"))
          .filter((g) => mode === "clavier" || (!g.clavierSeul && !(g.croix && croix)))
          .map((g) => (
            <div key={g.nom} className="groupe">
              <h2>{t(g.nom)}</h2>
              <div className="touches">
                {g.touches
                  .filter(([id]) => !ds || !SEUL_3DS.includes(id))
                  .map(([id, n]) => (
                    <button
                      key={id}
                      aria-label={[t(g.nom), t(n), nom(c[mode][id])].join(", ")}
                      onClick={() =>
                        setAttente({
                          id,
                          nom:
                            g.nom === "Boutons"
                              ? t`le bouton ${n}`
                              : [t(g.nom), t(n).toLowerCase()].join(", "),
                        })
                      }
                    >
                      <span>{t(n)}</span>
                      <kbd>{nom(c[mode][id])}</kbd>
                    </button>
                  ))}
              </div>
            </div>
          ))}
      </div>
      <div className="barre">
        <button data-retour onClick={fermer}>
          {t("Retour")}
        </button>
      </div>
      {attente && (
        <Attente
          mode={mode}
          nom={attente.nom}
          lire={(e) => {
            const v = codeClavier(e);
            if (v === null) return { souci: reserve(e.key) };
            const pris = Object.values(etat.reglages.raccourcis.clavier).some((k) => enJeu(k, { v }));
            return pris ? { souci: t("Cette touche sert déjà à un raccourci.") } : { v };
          }}
          refuser={(n) => (croix && n >= 12 && n <= 15 ? t("La croix sert déjà à te déplacer.") : null)}
          fermer={() => setAttente(null)}
          choisir={(v) => {
            garder({ ...c, [mode]: changer(c[mode], attente.id, v as number) });
            setAttente(null);
          }}
        />
      )}
    </section>
  );
}

/** Attend un appui. Échap annule, et au bout de dix secondes on abandonne : à la manette, aucun bouton ne peut servir à annuler. */
export function Attente<T>({
  mode,
  nom,
  lire,
  refuser,
  choisir,
  fermer,
}: {
  mode: Mode;
  nom: string;
  /** L'appui lu : une valeur, une raison de le refuser, ou null pour attendre la suite. */
  lire: (e: KeyboardEvent) => { v: T } | { souci: string } | null;
  refuser: (bouton: number) => string | null;
  choisir: (v: T | number) => void;
  fermer: () => void;
}) {
  const d = useRef<HTMLDialogElement>(null);
  const [souci, setSouci] = useState("");
  const [reste, setReste] = useState(10);
  const agit = useRef({ choisir, fermer });
  agit.current = { choisir, fermer };
  useEffect(() => {
    if (reste <= 0) return agit.current.fermer();
    const m = setTimeout(() => setReste(reste - 1), 1000);
    return () => clearTimeout(m);
  }, [reste]);
  useEffect(() => {
    d.current?.showModal();
    d.current?.focus();
    const ecoute = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type !== "keydown" || e.repeat) return;
      if (e.key === "Escape") return agit.current.fermer();
      if (mode === "manette") return;
      const c = lire(e);
      if (!c) return;
      if ("souci" in c) {
        setSouci(c.souci);
        setReste(10);
      } else agit.current.choisir(c.v);
    };
    addEventListener("keydown", ecoute, true);
    addEventListener("keyup", ecoute, true);
    const lacher = attendreBouton((n) => {
      if (mode !== "manette") return;
      const non = n > 15 ? t("Ce bouton est réservé à Windows.") : refuser(n);
      if (non) {
        setSouci(non);
        setReste(10);
      } else agit.current.choisir(n);
    });
    return () => {
      removeEventListener("keydown", ecoute, true);
      removeEventListener("keyup", ecoute, true);
      lacher();
    };
  }, []);
  const absente = mode === "manette" && !manettePresente();
  return (
    <dialog ref={d} className="attente-touche" tabIndex={-1} onCancel={(e) => e.preventDefault()}>
      <h2>{mode === "manette" ? t("Appuie sur un bouton") : t("Appuie sur une touche")}</h2>
      <p>{t`Pour ${nom}.`}</p>
      {(souci || absente) && (
        <p role="alert">
          <strong>{souci || t("Aucune manette reconnue.")}</strong>
        </p>
      )}
      <div className="barre">
        <button data-retour onClick={fermer}>
          {t("Annuler")}
        </button>
        <span>{t`Abandon dans ${reste} s`}</span>
      </div>
    </dialog>
  );
}
