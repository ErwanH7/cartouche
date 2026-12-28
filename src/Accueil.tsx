// L'accueil, et la cartouche qui s'insère au lancement d'un jeu.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  phraseEffacer,
  remplacees,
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
  const modele = runs.filter((x) => x.options).sort((a, b) => (b.jouee ?? b.creee) - (a.jouee ?? a.creee))[0];
  const tentatives = Math.max(0, ...runs.map((x) => (x.options ? (x.numero ?? 0) : 0)));
  const nouvelle = () => {
    if (!modele?.options) return aller("randomiser");
    const prereglage = nomPrereglage(modele);
    const { options } = modele;
    const perdues = remplacees(runs, jeu.cle, options);
    const remplace = perdues.map((x) => x.id);
    const lancer = () => agir("nouvelleRun", { cle: jeu.cle, options, prereglage, remplace });
    if (!perdues.length)
      return demander({
        titre: t("Commencer une nouvelle run ?"),
        texte: t`Préréglage : ${prereglage}. Tes autres parties sont gardées.`,
        oui: t("Nouvelle run"),
        faire: lancer,
      });
    if (!etat.reglages.prevenir) return lancer();
    demander({
      titre: t("Commencer une nouvelle run ?"),
      texte: phraseEffacer(perdues.map((x) => x.nom)),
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
        <Tuiles etat={etat} jeu={jeu} setCle={setCle} />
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

/** Les jeux, à déplacer à la souris. La tuile tirée suit le curseur, les autres lui font de la place. */
function Tuiles({ etat, jeu, setCle }: { etat: Etat; jeu: Jeu; setCle: (c: string) => void }) {
  const siens = jeuxDe(etat, jeu.console);
  const cles = siens.map((j) => j.cle).join();
  const [ordre, setOrdre] = useState<string[] | null>(null);
  const prise = useRef<{ cle: string; el: HTMLElement; x: number; tire: boolean; dx: number } | null>(null);
  const tiree = useRef(false);
  useEffect(() => setOrdre(null), [cles]);
  const liste = ordre ? ordre.flatMap((c) => siens.find((j) => j.cle === c) ?? []) : siens;

  /** Place sans le déplacement en cours, dans la fenêtre. */
  const gauche = (el: HTMLElement) =>
    el.getBoundingClientRect().left - (el === prise.current?.el ? prise.current.dx : 0);
  const suivre = (x: number) => {
    const p = prise.current!;
    p.dx = 0;
    p.el.style.transform = "";
    p.dx = x - p.x - gauche(p.el);
    p.el.style.transform = `translateX(${p.dx}px)`;
  };
  const curseur = useRef(0);
  useLayoutEffect(() => {
    if (prise.current?.tire) suivre(curseur.current);
  }, [ordre]);

  const bouger = (e: React.PointerEvent) => {
    const p = prise.current;
    if (!p) return;
    curseur.current = e.clientX;
    if (!p.tire) {
      if (Math.abs(e.clientX - p.x - gauche(p.el)) < 6) return;
      p.tire = true;
      p.el.setPointerCapture(e.pointerId);
      p.el.classList.add("tiree");
    }
    suivre(e.clientX);
    const milieu = gauche(p.el) + p.dx + p.el.offsetWidth / 2;
    const autres = [...p.el.parentElement!.querySelectorAll<HTMLElement>("[data-cle]")].filter(
      (x) => x !== p.el,
    );
    const n = autres.filter((x) => gauche(x) + x.offsetWidth / 2 < milieu).length;
    const nouveau = autres.map((x) => x.dataset.cle!);
    nouveau.splice(n, 0, p.cle);
    if (nouveau.join() !== liste.map((j) => j.cle).join()) setOrdre(nouveau);
  };
  const lacher = (garder: boolean) => {
    const p = prise.current;
    prise.current = null;
    if (!p?.tire) return;
    tiree.current = true;
    p.el.classList.remove("tiree");
    p.el.style.transform = "";
    if (!garder) setOrdre(null);
    else if (ordre && ordre.join() !== cles) agir("ranger", ordre);
  };
  return liste.map((j) => (
    <button
      key={j.cle}
      data-cle={j.cle}
      className="tuile"
      aria-current={j.cle === jeu.cle}
      aria-label={j.nom}
      onFocus={() => setCle(j.cle)}
      onPointerDown={(e) => {
        tiree.current = false;
        if (e.button) return;
        const el = e.currentTarget;
        prise.current = {
          cle: j.cle,
          el,
          x: e.clientX - el.getBoundingClientRect().left,
          tire: false,
          dx: 0,
        };
      }}
      onPointerMove={bouger}
      onPointerUp={() => lacher(true)}
      onPointerCancel={() => lacher(false)}
      onClick={() => {
        if (tiree.current) return void (tiree.current = false);
        setCle(j.cle);
        document.querySelector<HTMLElement>("[data-premier]")?.focus();
      }}
    >
      <Vignette jeu={j} theme={etat.reglages.theme} />
    </button>
  ));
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
