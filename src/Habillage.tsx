// Ce qui entoure les pages : décor, heure, bandeau, aide en bas, questions.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { son } from "./sons";
import { animer } from "./scene";
import { region, t } from "../electron/lib/langue.cjs";
import { agir, type Entree, type Etat, type Nouveaute, type Question } from "./pont";
import { Dialogue } from "./Dossier";
import { nomsMenu } from "./navigation";

const calme = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Passage d'un écran à l'autre : sabre (Nuit violette) ou disque de couleur (Console). */
export function couper(changer: () => void) {
  son("page");
  if (calme()) return changer();
  document.querySelector(".coupe")?.remove();
  const r = document.activeElement?.getBoundingClientRect();
  const c = document.createElement("div");
  c.className = "coupe";
  c.append(document.createElement("i"), document.createElement("i"));
  c.style.setProperty("--x", `${r?.width ? r.x + r.width / 2 : innerWidth / 2}px`);
  c.style.setProperty("--y", `${r?.width ? r.y + r.height / 2 : innerHeight / 2}px`);
  document.body.append(c);
  setTimeout(changer, 260);
  setTimeout(() => c.remove(), 700);
}

export function Decor({ lire }: { lire: Parameters<typeof animer>[1] }) {
  const c = useRef<HTMLCanvasElement>(null);
  const l = useRef(lire);
  l.current = lire;
  useEffect(() => animer(c.current!, () => l.current()), []);
  return <canvas ref={c} className="decor" aria-hidden="true" />;
}

export function Horloge() {
  const lire = () => new Date().toLocaleTimeString(region(), { hour: "2-digit", minute: "2-digit" });
  const [h, setH] = useState(lire);
  useEffect(() => {
    const m = setInterval(() => setH(lire()), 5000);
    return () => clearInterval(m);
  }, []);
  return <time>{h}</time>;
}

export const phraseMaj = (m: Etat["maj"]) =>
  m.phase === "telechargement"
    ? t`Téléchargement de la version ${m.version}, ${Math.round(m.part * 100)} %`
    : m.phase === "installation"
      ? t("Installation. Cartouche va se relancer.")
      : t`La version ${m.version} est prête.`;

/** Ce que la mise à jour a changé, montré une fois au premier lancement. */
export function QuoiDeNeuf({ versions, fermer }: { versions: Nouveaute[]; fermer: () => void }) {
  return (
    <Dialogue fermer={fermer}>
      {(clore) => (
        <>
          <h2>{t("Quoi de neuf")}</h2>
          <div className="nouveautes">
            {versions.map(({ version, points }) => (
              <section key={version}>
                <h3>{t`Version ${version}`}</h3>
                <ul>
                  {points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <div className="barre">
            <button data-premier data-retour className="fort" onClick={clore}>
              {t("Fermer")}
            </button>
          </div>
        </>
      )}
    </Dialogue>
  );
}

export function BandeauMaj({ etat }: { etat: Etat }) {
  const m = etat.maj;
  const [tard, setTard] = useState<string | null>(null);
  if (!m.version || tard === m.version) return null;
  return (
    <div className="maj" role="status">
      <span>{phraseMaj(m)}</span>
      {m.phase === "repos" && (
        <>
          <button className="fort" onClick={() => agir("installerMaj")}>
            {t("Mettre à jour")}
          </button>
          <button onClick={() => setTard(m.version)}>{t("Plus tard")}</button>
        </>
      )}
    </div>
  );
}

const Touche = ({ k, children }: { k: string; children: ReactNode }) => (
  <span>
    <kbd>{k}</kbd>
    {children}
  </span>
);

export function Aide({ entree, accueil }: { entree: Entree; accueil: boolean }) {
  const m = entree === "manette";
  const noms = nomsMenu();
  return (
    <footer>
      <Touche k={m ? noms.valider : t("Entrée")}>{t("Valider")}</Touche>
      {!accueil && <Touche k={m ? noms.retour : t("Échap")}>{t("Retour")}</Touche>}
      <Touche k={m ? noms.son : "F3"}>{t("Son")}</Touche>
      {!m && <Touche k="F11">{t("Plein écran")}</Touche>}
    </footer>
  );
}

export function Confirmer({ q, fermer }: { q: Question; fermer: () => void }) {
  const d = useRef<HTMLDialogElement>(null);
  const [nePlus, setNePlus] = useState(false);
  // showModal choisit le premier bouton : on remet le choix sans risque.
  useEffect(() => {
    d.current?.showModal();
    d.current?.querySelector<HTMLElement>("[data-retour]")?.focus();
  }, []);
  return (
    <dialog ref={d} onClose={fermer}>
      <h2>{q.titre}</h2>
      <p>{q.texte}</p>
      {q.nePlus && (
        <label className="case">
          <input type="checkbox" checked={nePlus} onChange={(e) => setNePlus(e.target.checked)} />
          {t("Ne plus demander")}
        </label>
      )}
      <div className="barre">
        <button
          className="fort"
          onClick={() => {
            fermer();
            if (nePlus) q.nePlus?.();
            q.faire();
          }}
        >
          {q.oui}
        </button>
        <button data-retour onClick={fermer}>
          {t("Annuler")}
        </button>
      </div>
    </dialog>
  );
}
