// L'accueil, et la cartouche qui s'insère au lancement d'un jeu.
import { useEffect } from "react";
import {
  phraseEffacer,
  agir,
  duree,
  nomPrereglage,
  pluriel,
  type Etat,
  type Jeu,
  type Question,
  type Vue,
} from "./pont";
import { t } from "../electron/lib/langue.cjs";
import { adresseLogo, court, Vignette } from "./Vignette";
import { jeuxDe } from "./Dossier";
import { Icone } from "./icones";
import { son } from "./sons";

export function Accueil({
  etat,
  jeu,
  setCle,
  aller,
  demander,
  choisir,
}: {
  etat: Etat;
  jeu: Jeu;
  setCle: (c: string) => void;
  aller: (v: Vue) => void;
  demander: (q: Question) => void;
  choisir: () => void;
}) {
  const runs = etat.runs.filter((r) => r.jeu === jeu.cle);
  const jouables = runs.filter((x) => !x.allegee);
  const r = [...jouables].sort((a, b) => (b.jouee ?? 0) - (a.jouee ?? 0))[0];
  const modele = runs.find((x) => x.options);
  const tentatives = Math.max(0, ...runs.map((x) => (x.options ? (x.numero ?? 0) : 0)));
  const nouvelle = () => {
    if (!modele) return aller("randomiser");
    const prereglage = nomPrereglage(modele);
    const remplace = r?.ephemere ? r.id : undefined;
    const lancer = () => agir("nouvelleRun", { cle: jeu.cle, options: modele.options, prereglage, remplace });
    if (!remplace)
      return demander({
        titre: t("Commencer une nouvelle run ?"),
        texte: t`Préréglage : ${prereglage}. Ta run actuelle est gardée.`,
        oui: t("Nouvelle run"),
        faire: lancer,
      });
    if (!etat.reglages.prevenir) return lancer();
    demander({
      titre: t("Commencer une nouvelle run ?"),
      texte: phraseEffacer(r.nom),
      oui: t("Nouvelle run"),
      faire: lancer,
      nePlus: () => agir("regler", "prevenir", false),
    });
  };
  const actions: [string, string, boolean, () => void][] = [
    ["continuer", t("Continuer"), !!r, () => agir("jouer", r.id)],
    ["nouvelle", t("Nouvelle run"), true, nouvelle],
    ["randomiser", t("Randomiser"), true, () => aller("randomiser")],
    ["sauvegardes", t("Sauvegardes"), !!jouables.length, () => aller("sauvegardes")],
    ["options", t("Options"), true, () => aller("options")],
  ];
  const premierActif = actions.findIndex((a) => a[2]);
  return (
    <section className="accueil">
      <div className="titre" key={jeu.cle}>
        <h1 className={jeu.logo ? "avec-logo" : undefined}>
          {jeu.logo && <img alt="" src={adresseLogo(jeu)} />}
          <span>{court(jeu)}</span>
        </h1>
        <p>
          {r
            ? t`${r.nom}, ${nomPrereglage(r)}, ${duree(r.temps)} de jeu, ${pluriel(r.morts, "mort")}`
            : t("Aucune partie pour le moment")}
        </p>
        {tentatives > 1 && <p>{t`${tentatives} tentatives sur ce jeu`}</p>}
      </div>
      <div className="tuiles">
        {jeuxDe(etat, jeu.console).map((j) => (
          <button
            key={j.cle}
            className="tuile"
            aria-current={j.cle === jeu.cle}
            aria-label={j.nom}
            onFocus={() => setCle(j.cle)}
            onClick={() => {
              setCle(j.cle);
              document.querySelector<HTMLElement>("[data-premier]")?.focus();
            }}
          >
            <Vignette jeu={j} theme={etat.reglages.theme} />
          </button>
        ))}
        <button className="tuile ajout" onClick={choisir}>
          <Icone n="nouvelle" />
          <span>{t("Ajouter des jeux")}</span>
        </button>
      </div>
      <div className="actions">
        {actions.map(([id, nom, ok, faire], i) => (
          <button
            key={id}
            className={"action a-" + id}
            disabled={!ok}
            data-premier={i === premierActif ? "" : undefined}
            data-y={id === "options" ? nom : undefined}
            data-start={id === "continuer" ? nom : undefined}
            onClick={faire}
          >
            <i>
              <Icone n={id} />
            </i>
            <span>{nom}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** La console virtuelle : la cartouche attend au-dessus du port pendant la préparation, puis s'insère au lancement. */
export function Machine({ etat, jeu, theme }: { etat: Etat; jeu?: Jeu; theme: string }) {
  const s = etat.session;
  const sien = etat.jeux.find((j) => j.cle === etat.runs.find((x) => x.id === s?.run)?.jeu) ?? jeu;
  useEffect(() => {
    if (s && !s.fin) son("insere");
  }, [!!s]);
  return (
    <div className="voile" data-couche>
      <div
        className={`machine${s && !s.fin ? " insere" : ""}${etat.tache?.brasse ? " brasse" : ""}`}
        role="status"
      >
        <div className="port">
          <div className="cartouche">
            <div className="etiquette">{sien && <Vignette jeu={sien} theme={theme} />}</div>
          </div>
          <div className="fente" />
        </div>
        <h2>
          {s?.fin
            ? t("Sauvegarde et fermeture du jeu")
            : s
              ? t("Le jeu démarre")
              : (etat.tache?.texte ?? t("Nouvelle tentative"))}
        </h2>
        <progress max={1} value={s?.pret === false ? 1 : (etat.tache?.part ?? undefined)} />
      </div>
    </div>
  );
}
