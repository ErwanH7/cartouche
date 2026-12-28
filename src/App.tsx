import { useEffect, useRef, useState, type ReactNode } from "react";
import { agir, brancherErreurs, duree, nomPrereglage, pluriel, quand, type Etat, type Jeu, type Limite, type Message, type Reglages, type Run, type Bilan } from "./pont";
import { Randomiser } from "./Randomiser";
import { AjouterJeux, BilanDossier, consolesDe, LigneDossier, Onglets, Reconnus } from "./Dossier";
import { Partie, Raccourcis } from "./Partie";
import { PageTouches } from "./Touches";
import { definir, region, t } from "../electron/lib/langue.cjs";
import { Icone } from "./icones";
import { animer, vignette } from "./scene";
import { brancherNavigation, premier } from "./navigation";
import { reglerSons, son } from "./sons";

type Vue = "accueil" | "randomiser" | "sauvegardes" | "options" | "touches";
export type Question = { titre: string; texte: string; oui: string; faire: () => void };
type Entree = "clavier" | "manette" | "souris";
const calme = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Passage d'un écran à l'autre : sabre (Nuit violette) ou disque de couleur (Console). */
function couper(changer: () => void) {
  son("page");
  if (calme()) return changer();
  document.querySelector(".coupe")?.remove();
  const r = document.activeElement?.getBoundingClientRect(), c = document.createElement("div");
  c.className = "coupe"; c.append(document.createElement("i"), document.createElement("i"));
  c.style.setProperty("--x", `${r?.width ? r.x + r.width / 2 : innerWidth / 2}px`); c.style.setProperty("--y", `${r?.width ? r.y + r.height / 2 : innerHeight / 2}px`);
  document.body.append(c); setTimeout(changer, 260); setTimeout(() => c.remove(), 700);
}

export function App() {
  const [etat, setEtat] = useState<Etat | null>(null);
  const [vue, setVue] = useState<Vue>("accueil");
  const [cle, setCle] = useState<string>(localStorage.jeu ?? "");
  const [msg, setMsg] = useState<Message | null>(null);
  const [q, setQ] = useState<Question | null>(null);
  const [survol, setSurvol] = useState(false);
  const [console_, setConsole] = useState<string>(localStorage.console ?? "3ds"), [autre, setAutre] = useState(""), [ajout, setAjout] = useState(false), [bilan, setBilan] = useState<Bilan | null>(null);
  const [entree, setEntree] = useState<Entree>("clavier");
  const vivant = useRef<{ etat: Etat | null; cle: string; vue: Vue; console: string }>({ etat: null, cle: "", vue: "accueil", console: "3ds" });
  const jeu = etat?.jeux.find((j) => j.cle === cle) ?? etat?.jeux[0];
  vivant.current = { etat, cle: jeu?.cle ?? "", vue, console: "3ds" };
  const theme = etat?.reglages.theme ?? "nuit";
  const rattrape = useRef(false);
  useEffect(() => { if (etat && !etat.tache && !etat.session && !rattrape.current) { rattrape.current = true; agir("rattraperVisuels"); } }, [etat]);

  const regler = <K extends keyof Reglages>(k: K, v: Reglages[K]) => agir("regler", k, v);
  useEffect(() => { document.documentElement.dataset.theme = theme; reglerSons(etat?.reglages.son ?? false, theme, etat?.reglages.volume ?? "moyen"); }, [theme, etat?.reglages.son, etat?.reglages.volume]);
  useEffect(() => { document.documentElement.dataset.entree = entree; }, [entree]);
  useEffect(() => { if (jeu) localStorage.jeu = jeu.cle; }, [jeu?.cle]);
  useEffect(() => {
    brancherErreurs(setMsg);
    window.cartouche.surEtat(setEtat); window.cartouche.surMessage(setMsg);
    window.cartouche.action("etat").then((r) => (r.erreur ? setMsg({ texte: r.erreur, genre: "erreur" }) : setEtat(r.valeur)));
    brancherNavigation({
      enJeu: () => !!vivant.current.etat?.session?.pret && !document.hasFocus(), raccourci: (n) => agir("raccourci", n),
      surManette: (n) => { agir("manette", !!n); if (n) setMsg({ genre: "info", texte: t("Manette branchée.") }); },
      surEntree: setEntree, basculerSon: () => { const e = vivant.current.etat; if (e) regler("son", !e.reglages.son); },
    });
  }, []);
  useEffect(() => { if (msg?.genre === "erreur") son("erreur"); if (msg?.genre === "info") { const m = setTimeout(() => setMsg(null), 5000); return () => clearTimeout(m); } }, [msg]);
  // Le focus suit l'écran affiché : la manette n'a jamais à le chercher.
  useEffect(() => { if (etat && !q) requestAnimationFrame(premier); }, [vue, !!etat, etat?.jeux.length, !!etat?.tache, etat?.session?.pret, !!etat?.session, etat?.session?.menu, !!q]);

  definir(etat?.langue ?? "fr"); document.documentElement.lang = etat?.langue ?? "fr";
  if (!etat) return <main className="attente">{msg?.texte}</main>;
  const aller = (v: Vue) => couper(() => { setVue(v); scrollTo(0, 0); });
  const accueil = () => { if (vue !== "accueil") aller("accueil"); };
  const recu = (r: any) => { if (r?.bilan) setBilan(r.bilan); else if (r?.nom) setMsg({ genre: "info", texte: r.intacte ? t`${r.nom} est prêt.` : t`${r.nom} est ajouté. Attention : cette ROM diffère de la cartouche d'origine, le résultat n'est pas garanti.` }); };
  const choisir = async () => recu(await agir("choisirRom")), dossier = async () => recu(await agir("choisirDossier"));
  const deposer = async (e: React.DragEvent) => { e.preventDefault(); setSurvol(false); const f = e.dataTransfer.files[0]; if (f) recu(await agir("ajouterRom", window.cartouche.cheminDe(f))); };
  // Une console disparaît de l'accueil quand son dernier jeu n'est plus dans le dossier.
  const lesConsoles = consolesDe(etat), laConsole = lesConsoles.find((c) => c.id === console_)?.id ?? lesConsoles[0]?.id ?? "3ds";
  vivant.current.console = laConsole;
  const occupe = !!etat.tache || !!etat.session || etat.enchaine;

  return (
    <main data-depot={t("Dépose ta ROM ou ton dossier ici")} onDragOver={(e) => { e.preventDefault(); setSurvol(true); }} onDragLeave={(e) => { if (!e.relatedTarget) setSurvol(false); }} onDrop={deposer} className={`vue-${vue}${survol ? " survol" : ""}`}
      onClickCapture={(e) => { const b = (e.target as HTMLElement).closest("button"); if (b && !b.disabled) son(b.dataset.retour !== undefined ? "retour" : "valide"); }}>
      <Decor lire={() => ({ jeu: vivant.current.cle, theme: vivant.current.etat?.reglages.theme ?? "nuit", actif: !vivant.current.etat?.session?.pret, fixe: vivant.current.vue !== "accueil", fond: vivant.current.console === "3ds" ? fondDe(vivant.current.etat?.jeux.find((j) => j.cle === vivant.current.cle)) : null })} />
      <div className="contenu" inert={occupe}>
        <header>
          <span className="marque">Cartouche</span>
          {vue === "accueil" && <Onglets etat={etat} valeur={laConsole} changer={(c) => { setConsole(c); localStorage.console = c; }} />}
          <div className="outils">
            <Horloge />
            <button className="rond" aria-label={etat.reglages.son ? t("Couper le son") : t("Remettre le son")} aria-pressed={!etat.reglages.son} onClick={() => regler("son", !etat.reglages.son)}><Icone n={etat.reglages.son ? "son" : "muet"} /></button>
            <button className="rond" aria-label={t("Changer de thème")} onClick={() => couper(() => regler("theme", theme === "nuit" ? "console" : "nuit"))}><Icone n="theme" /></button>
            <button className="rond" aria-label={t("Quitter Cartouche")} onClick={() => setQ({ titre: t("Quitter Cartouche ?"), texte: t("Tes runs et tes sauvegardes sont déjà enregistrées."), oui: t("Quitter"), faire: () => agir("fermer") })}><Icone n="quitter" /></button>
          </div>
        </header>
        <BandeauMaj etat={etat} />
        {vue === "accueil" && (laConsole !== "3ds" ? <Reconnus etat={etat} console={laConsole} cle={autre} setCle={setAutre} ajouter={() => setAjout(true)} options={() => aller("options")} /> : jeu ? <Accueil etat={etat} jeu={jeu} setCle={setCle} aller={aller} demander={setQ} choisir={() => setAjout(true)} />
          : <section className="vide"><h1>{t("Insère ton premier jeu")}</h1><p>{t("Choisis le dossier où tu ranges les ROM extraites de tes cartouches, ou dépose-le ici. X, Y, Rubis Oméga, Saphir Alpha, Soleil, Lune, Ultra-Soleil et Ultra-Lune sont jouables. Le reste s'installe tout seul.")}</p><div className="barre"><button data-premier className="fort" onClick={dossier}>{t("Choisir un dossier")}</button><button onClick={choisir}>{t("Choisir un seul fichier")}</button></div></section>)}
        {vue === "randomiser" && jeu && <Randomiser key={jeu.cle} etat={etat} jeu={jeu} demander={setQ} fermer={accueil} lancer={(prereglage, options) => { setVue("accueil"); agir("nouvelleRun", { cle: jeu.cle, options, prereglage }); }} />}
        {vue === "sauvegardes" && jeu && <Sauvegardes etat={etat} jeu={jeu} fermer={accueil} demander={setQ} />}
        {vue === "options" && <OptionsPage etat={etat} jeu={jeu} fermer={accueil} demander={setQ} regler={regler} touches={() => aller("touches")} dossier={dossier} relire={async () => recu(await agir("relireDossier"))} />}
        {vue === "touches" && <PageTouches etat={etat} fermer={() => aller("options")} />}
        <Aide entree={entree} accueil={vue === "accueil"} />
      </div>
      {occupe && (etat.session?.pret && !etat.session.fin ? <Partie etat={etat} regler={regler} demander={setQ} dire={(texte) => setMsg({ genre: "info", texte })} /> : <Machine etat={etat} jeu={jeu} theme={theme} />)}
      {ajout && <AjouterJeux fermer={() => setAjout(false)} dossier={dossier} fichier={choisir} />}
      {bilan && !occupe && <BilanDossier b={bilan} fermer={() => setBilan(null)} />}
      {q && <Confirmer q={q} fermer={() => setQ(null)} />}
      {msg && <div className={`message ${msg.genre}`} role="alert"><span>{msg.texte}</span>{msg.genre === "erreur" && <button onClick={() => setMsg(null)}>{t("Fermer")}</button>}</div>}
    </main>
  );
}

const fondDe = (j?: Affiche) => (j?.fond ? { jeu: j.cle, ...j.fond } : null);
/** « Y » tout seul ne se lit pas comme un titre. */
const phraseLimite = (l: Limite) => (l.nom ? t`Limite de niveau : ${l.niveau} avant ${l.nom}, ${l.lieu.toLowerCase()}. Boss battus : ${l.rang} sur ${l.total}.` : t("Tous les boss sont battus."));
const court = (j: Affiche) => (j.famille === "xy" ? j.nom : j.nom.replace("Pokémon ", ""));
type Affiche = Pick<Jeu, "cle" | "nom"> & Partial<Jeu>;
/** Image d'une tuile ou d'une cartouche : illustration du jeu, ou dessin avec le logo du jeu posé dessus. */
export function Vignette({ jeu, theme }: { jeu: Affiche; theme: string }) {
  const [src, setSrc] = useState(""), f = fondDe(jeu), illustre = !!f && f.genre !== "partie";
  useEffect(() => { let ici = true; vignette(jeu.cle, theme, f).then((s) => { if (ici) setSrc(s); }); return () => { ici = false; }; }, [jeu.cle, theme, f?.genre, f?.version]);
  return <>{src && <img alt="" src={src} />}{!illustre && jeu.logo ? <img alt="" className="logo" src={`etat://visuel/${jeu.cle}/logo`} /> : <b>{court(jeu)}</b>}</>;
}
function Decor({ lire }: { lire: Parameters<typeof animer>[1] }) {
  const c = useRef<HTMLCanvasElement>(null), l = useRef(lire); l.current = lire;
  useEffect(() => animer(c.current!, () => l.current()), []);
  return <canvas ref={c} className="decor" aria-hidden="true" />;
}
function Horloge() {
  const lire = () => new Date().toLocaleTimeString(region(), { hour: "2-digit", minute: "2-digit" });
  const [h, setH] = useState(lire);
  useEffect(() => { const m = setInterval(() => setH(lire()), 5000); return () => clearInterval(m); }, []);
  return <time>{h}</time>;
}
const phraseMaj = (m: Etat["maj"]) => m.phase === "telechargement" ? t`Téléchargement de la version ${m.version}, ${Math.round(m.part * 100)} %` : m.phase === "installation" ? t("Installation. Cartouche va se relancer.") : t`La version ${m.version} est prête.`;
function BandeauMaj({ etat }: { etat: Etat }) {
  const m = etat.maj, [tard, setTard] = useState<string | null>(null);
  if (!m.version || tard === m.version) return null;
  return <div className="maj" role="status"><span>{phraseMaj(m)}</span>{m.phase === "repos" && <><button className="fort" onClick={() => agir("installerMaj")}>{t("Mettre à jour")}</button><button onClick={() => setTard(m.version)}>{t("Plus tard")}</button></>}</div>;
}
const Touche = ({ k, children }: { k: string; children: ReactNode }) => <span><kbd>{k}</kbd>{children}</span>;
function Aide({ entree, accueil }: { entree: Entree; accueil: boolean }) {
  const m = entree === "manette";
  return <footer><Touche k={m ? "A" : t("Entrée")}>{t("Valider")}</Touche>{!accueil && <Touche k={m ? "B" : t("Échap")}>{t("Retour")}</Touche>}<Touche k={m ? "Y" : "F3"}>{t("Son")}</Touche>{!m && <Touche k="F11">{t("Plein écran")}</Touche>}</footer>;
}
function Confirmer({ q, fermer }: { q: Question; fermer: () => void }) {
  const d = useRef<HTMLDialogElement>(null);
  // showModal choisit le premier bouton : on remet le choix sans risque.
  useEffect(() => { d.current?.showModal(); d.current?.querySelector<HTMLElement>("[data-retour]")?.focus(); }, []);
  return <dialog ref={d} onClose={fermer}><h2>{q.titre}</h2><p>{q.texte}</p><div className="barre"><button className="fort" onClick={() => { fermer(); q.faire(); }}>{q.oui}</button><button data-retour onClick={fermer}>{t("Annuler")}</button></div></dialog>;
}

function Accueil({ etat, jeu, setCle, aller, demander, choisir }: { etat: Etat; jeu: Jeu; setCle: (c: string) => void; aller: (v: Vue) => void; demander: (q: Question) => void; choisir: () => void }) {
  const runs = etat.runs.filter((r) => r.jeu === jeu.cle), r = [...runs].sort((a, b) => (b.jouee ?? 0) - (a.jouee ?? 0))[0], modele = runs.find((x) => x.options), tentatives = Math.max(0, ...runs.map((x) => (x.options ? x.numero ?? 0 : 0)));
  const nouvelle = () => modele
    ? demander({ titre: t("Commencer une nouvelle run ?"), texte: t`Préréglage : ${nomPrereglage(modele)}. Ta run actuelle reste dans Sauvegardes, et une copie est faite avant de commencer.`, oui: t("Nouvelle run"), faire: () => agir("nouvelleRun", { cle: jeu.cle, options: modele.options, prereglage: nomPrereglage(modele) }) })
    : aller("randomiser");
  const actions: [string, string, boolean, () => void][] = [
    ["continuer", t("Continuer"), !!r, () => agir("jouer", r.id)], ["nouvelle", t("Nouvelle run"), true, nouvelle], ["randomiser", t("Randomiser"), true, () => aller("randomiser")],
    ["sauvegardes", t("Sauvegardes"), !!runs.length, () => aller("sauvegardes")], ["options", t("Options"), true, () => aller("options")],
  ];
  const premierActif = actions.findIndex((a) => a[2]);
  return (
    <section className="accueil">
      <div className="titre" key={jeu.cle}><h1 className={jeu.logo ? "avec-logo" : undefined}>{jeu.logo && <img alt="" src={`etat://visuel/${jeu.cle}/logo`} />}<span>{court(jeu)}</span></h1><p>{r ? t`${r.nom}, ${nomPrereglage(r)}, ${duree(r.temps)} de jeu, ${pluriel(r.morts, "mort")}` : t("Aucune partie pour le moment")}</p>{tentatives > 1 && <p>{t`${tentatives} tentatives sur ce jeu`}</p>}</div>
      <div className="tuiles">
        {etat.jeux.map((j) => <button key={j.cle} className="tuile" aria-current={j.cle === jeu.cle} aria-label={j.nom} onFocus={() => setCle(j.cle)} onClick={() => { setCle(j.cle); document.querySelector<HTMLElement>("[data-premier]")?.focus(); }}><Vignette jeu={j} theme={etat.reglages.theme} /></button>)}
        <button className="tuile ajout" onClick={choisir}><Icone n="nouvelle" /><span>{t("Ajouter des jeux")}</span></button>
      </div>
      <div className="actions">{actions.map(([id, nom, ok, faire], i) => <button key={id} className={"action a-" + id} disabled={!ok} data-premier={i === premierActif ? "" : undefined} onClick={faire}><i><Icone n={id} /></i><span>{nom}</span></button>)}</div>
    </section>
  );
}

/** La console virtuelle : la cartouche attend au-dessus du port pendant la préparation, puis s'insère au lancement. */
function Machine({ etat, jeu, theme }: { etat: Etat; jeu?: Jeu; theme: string }) {
  const s = etat.session, sien = etat.jeux.find((j) => j.cle === etat.runs.find((x) => x.id === s?.run)?.jeu) ?? jeu;
  useEffect(() => { if (s && !s.fin) son("insere"); }, [!!s]);
  return (
    <div className="voile" data-couche>
      <div className={`machine${s && !s.fin ? " insere" : ""}${etat.tache?.brasse ? " brasse" : ""}`} role="status">
        <div className="port"><div className="cartouche"><div className="etiquette">{sien && <Vignette jeu={sien} theme={theme} />}</div></div><div className="fente" /></div>
        <h2>{s?.fin ? t("Sauvegarde et fermeture du jeu") : s ? t("Le jeu démarre") : etat.tache?.texte ?? t("Nouvelle tentative")}</h2>
        <progress max={1} value={s?.pret === false ? 1 : etat.tache?.part ?? undefined} />
      </div>
    </div>
  );
}
export const nomEtat = (n: number, nom?: string) => nom || (n === 0 ? t("Rapide") : n === 10 ? t("Reprise") : t`Emplacement ${n}`);
function Sauvegardes({ etat, jeu, fermer, demander }: { etat: Etat; jeu: Jeu; fermer: () => void; demander: (q: Question) => void }) {
  const runs = etat.runs.filter((r) => r.jeu === jeu.cle), [id, setId] = useState(runs[0]?.id), r = runs.find((x) => x.id === id) ?? runs[0];
  const [seed, setSeed] = useState<string | null>(null);
  useEffect(() => setSeed(null), [r?.id]);
  if (!r) return <section className="page"><h1>{t("Sauvegardes")}</h1><p>{t("Aucune run. Les runs supprimées se restaurent dans Options.")}</p><div className="barre"><button data-retour onClick={fermer}>{t("Retour")}</button></div></section>;
  return (
    <section className="page">
      <h1>{t("Sauvegardes")}</h1>
      <div className="deux">
        <ul className="runs">{runs.map((x, i) => <li key={x.id}><button data-premier={i === 0 ? "" : undefined} aria-current={x.id === r.id} onFocus={() => setId(x.id)} onClick={() => setId(x.id)}><strong>{x.nom}</strong><span>{nomPrereglage(x)}, {duree(x.temps)}</span></button></li>)}</ul>
        <div>
          <Nom de={r.id} nom={r.nom} titre={t("Nom de la run")} garder={(v) => agir("renommer", r.id, v)} />
          <p>{t`${nomPrereglage(r)}, créée le ${quand(r.creee)}. Temps de jeu : ${duree(r.temps)}. ${pluriel(r.morts, "mort")}.`}{r.strict ? " " + t("Mode strict.") : r.strictLeve ? " " + t("Mode strict levé en cours de route.") : ""}</p>
          {r.limite && <p>{phraseLimite(r.limite)}</p>}
          <div className="barre">
            <button className="fort" onClick={() => agir("jouer", r.id)}>{t("Continuer")}</button>
            {r.options && <button onClick={() => demander({ titre: t("Ouvrir le journal ?"), texte: t("Il contient tous les spoilers : rencontres, équipes des dresseurs, objets."), oui: t("Ouvrir quand même"), faire: () => agir("ouvrirJournal", r.id) })}>{t("Journal (spoilers)")}</button>}
            {r.options && <button onClick={async () => setSeed(String(await agir("seed", r.id)))}>{seed ? t`Seed : ${seed}` : t("Voir la seed")}</button>}
            {r.strict && <button onClick={() => demander({ titre: t("Lever le mode strict ?"), texte: t("Tu pourras de nouveau charger tes sauvegardes instantanées. La fiche de la run le mentionnera, et c'est définitif."), oui: t("Lever"), faire: () => agir("leverStrict", r.id) })}>{t("Lever le mode strict")}</button>}
            {r.options && r.options.portes !== "origine" && <button onClick={() => demander({ titre: t("Remettre les bâtiments en place ?"), texte: t("À utiliser si tu es bloqué. Le reste de la run ne change pas et ta sauvegarde faite dans le jeu est gardée. Les sauvegardes instantanées, elles, ne pourront plus être chargées."), oui: t("Remettre en place"), faire: () => agir("batimentsOrigine", r.id) })}>{t("Je suis bloqué")}</button>}
            <button onClick={() => demander({ titre: t`Supprimer ${r.nom} ?`, texte: t("Elle quitte la liste. Une copie complète est gardée et se restaure dans Options."), oui: t("Supprimer"), faire: () => agir("supprimerRun", r.id) })}>{t("Supprimer")}</button>
          </div>
          <div className="etats">
            {r.emplacements.map((e) => (
              <div className="etat" key={e.n}>
                {e.image ? <img alt="" src={`etat://image/${r.id}/${e.n}?${e.date}`} /> : <div className="sansimage">{t("Pas d'image")}</div>}
                <Nom de={`${r.id}/${e.n}`} nom={e.nom ?? ""} vide={nomEtat(e.n)} titre={t("Nom de la sauvegarde")} petit garder={(v) => agir("renommerEtat", r.id, e.n, v)} /><span>{quand(e.date)}</span><span>{t`${duree(e.temps)} de jeu`}</span>
                <div className="barre"><button disabled={r.strict && !(e.n === 10 && r.reprise)} onClick={() => agir("jouer", r.id, e.n)}>{t("Charger")}</button><button onClick={() => demander({ titre: t("Supprimer cette sauvegarde ?"), texte: t("Elle est mise de côté dans le dossier de la run."), oui: t("Supprimer"), faire: () => agir("supprimerEtat", r.id, e.n) })}>{t("Supprimer")}</button></div>
              </div>
            ))}
            {!r.emplacements.length && <p>{t("Aucune sauvegarde instantanée. En jeu, appuie sur F5 pour en créer une.")}</p>}
          </div>
        </div>
      </div>
      <div className="barre"><button data-retour onClick={fermer}>{t("Retour")}</button></div>
    </section>
  );
}
/** Un nom qui se change sur place. « vide » : nom affiché tant que rien n'est écrit. */
function Nom({ de, nom, vide, titre, petit, garder }: { de: string; nom: string; vide?: string; titre: string; petit?: boolean; garder: (v: string) => void }) {
  const [v, setV] = useState(nom);
  useEffect(() => setV(nom), [de, nom]);
  return <input type="text" className={petit ? "nom petit" : "nom"} aria-label={titre} title={titre} placeholder={vide} value={v} maxLength={40} spellCheck={false} onChange={(e) => setV(e.target.value)} onBlur={() => v !== nom && garder(v)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />;
}

function Choix({ premier, nom, aide, valeur, choix, changer }: { premier?: boolean; nom: string; aide: string; valeur: unknown; choix: [any, string][]; changer: (v: any) => void }) {
  return <div className="ligne"><div><strong>{nom}</strong><p>{aide}</p></div><div className="segments" role="radiogroup" aria-label={nom}>{choix.map(([v, texte]) => <button key={String(v)} role="radio" aria-checked={valeur === v} data-premier={premier && valeur === v ? "" : undefined} onClick={() => changer(v)}>{texte}</button>)}</div></div>;
}
function OptionsPage({ etat, jeu, fermer, demander, regler, touches, dossier, relire }: { etat: Etat; jeu?: Jeu; fermer: () => void; demander: (q: Question) => void; regler: (k: any, v: any) => void; touches: () => void; dossier: () => void; relire: () => void }) {
  const g = etat.reglages, m = etat.maj, [cherche, setCherche] = useState(false);
  const image = etat.carte?.nom ? `${etat.carte.nom}. ` : "";
  return (
    <section className="page">
      <h1>{t("Options")}</h1>
      <Choix premier nom={t("Thème")} aide={t("Nuit violette est sombre, Console est clair.")} valeur={g.theme} choix={[["nuit", t("Nuit violette")], ["console", t("Console")]]} changer={(v) => v !== g.theme && couper(() => regler("theme", v))} />
      <LigneDossier etat={etat} choisir={dossier} relire={relire} />
      <Choix nom={t("Langue")} aide={t("Automatique suit Windows. Un nouveau jeu démarre sur la même langue, et tu peux encore en choisir une autre à ce moment-là.")} valeur={g.langue} choix={[["auto", t("Automatique")], ["fr", "Français"], ["en", "English"]]} changer={(v) => regler("langue", v)} />
      <Choix nom={t("Son")} aide={t("Menu et jeu ensemble. F3 à tout moment.")} valeur={g.son} choix={[[true, t("Activé")], [false, t("Coupé")]]} changer={(v) => regler("son", v)} />
      <Choix nom={t("Volume")} aide={t("Tout de suite dans le menu, au prochain lancement dans le jeu.")} valeur={g.volume} choix={[["faible", t("Faible")], ["moyen", t("Moyen")], ["fort", t("Fort")]]} changer={(v) => regler("volume", v)} />
      <Choix nom={t("Écrans du jeu")} aide={t("Au prochain lancement. En jeu, F10 passe de l'une à l'autre.")} valeur={g.disposition} choix={[["large", t("Grand et petit")], ["cote", t("Côte à côte")], ["hybride", t("Hybride")], ["unique", t("Un seul")]]} changer={(v) => regler("disposition", v)} />
      <Choix nom={t("Fiche du Pokémon")} aide={t("À côté du jeu : statistiques, attaques, et ce que tu sais de l'adversaire.")} valeur={g.fiche} choix={[[true, t("Affichée")], [false, t("Cachée")]]} changer={(v) => regler("fiche", v)} />
      <Choix nom={t("Images des Pokémon")} aide={t("Dans la fiche : leur modèle 3D, ou le petit dessin des boîtes du jeu.")} valeur={g.images} choix={[["3d", "3D"], ["2d", "2D"]]} changer={(v) => regler("images", v)} />
      <Choix nom={t("Commandes en jeu")} aide={t("Automatique : la manette si elle est branchée au lancement, sinon le clavier.")} valeur={g.commandes} choix={[["auto", t("Automatique")], ["clavier", t("Clavier")], ["manette", t("Manette")]]} changer={(v) => regler("commandes", v)} />
      <div className="ligne"><div><strong>{t("Touches du jeu")}</strong><p>{t("Choisis tes propres touches, au clavier et à la manette.")}</p></div><button onClick={touches}>{t("Changer les touches")}</button></div>
      <Choix nom={t("Affichage pour OBS")} aide={g.obs ? t`Dans OBS, ajoute une source Navigateur avec l'adresse ${etat.adresseObs}` : t("Tentative, chrono et morts par-dessus ta vidéo.")} valeur={g.obs} choix={[[true, t("Activé")], [false, t("Coupé")]]} changer={(v) => regler("obs", v)} />
      <h2>{t("Image du jeu")}</h2>
      <p>{t("Pris en compte au prochain lancement du jeu. Si le jeu ralentit, baisse d'abord la résolution.")}</p>
      <Choix nom={t("Résolution")} aide={t("x1 est l'image de la vraie console. Plus haut, tout devient plus fin.")} valeur={g.nettete} choix={[[1, "x1"], [2, "x2"], [4, "x4"], [6, "x6"], [8, "x8"]]} changer={(v) => regler("nettete", v)} />
      <Choix nom={t("Lissage des dessins")} aide={t("Visages, textes et décors dessinés. Très lisse efface aussi des détails.")} valeur={g.filtre} choix={[["aucun", t("D'origine")], ["anime4k", t("Net")], ["xbrz", t("Lisse")], ["bicubique", t("Très lisse")]]} changer={(v) => regler("filtre", v)} />
      <Choix nom={t("Contours lisses")} aide={t("Enlève les marches d'escalier autour des personnages.")} valeur={g.contours} choix={[[0, t("Non")], [2, "x2"], [4, "x4"], [8, "x8"]]} changer={(v) => regler("contours", v)} />
      <Choix nom={t("Carte graphique")} aide={t`${image}Garde Automatique, sauf si l'image du jeu a un problème.`} valeur={g.rendu} choix={[["auto", t("Automatique")], ["vulkan", "Vulkan"], ["opengl", "OpenGL"]]} changer={(v) => regler("rendu", v)} />
      {jeu && <>
        <h2>{jeu.nom}</h2>
        <Choix nom={t("Arrière-plan")} aide={t("Tiré de ta ROM, de ta dernière partie, ou une image à toi.")} valeur={jeu.choixFond === "image" && !jeu.illustration ? "auto" : jeu.choixFond} choix={[["auto", t("Légendaire en 3D")], ...(jeu.illustration ? [["image", t("Illustration 2D")] as [string, string]] : []), ["partie", t("Dernière partie")], ["perso", t("Mon image")], ["dessin", t("Paysage")]]} changer={(v) => agir("choisirFond", jeu.cle, v)} />
        <div className="ligne"><div><strong>{t("Partie sans randomisation")}</strong><p>{t("Le jeu d'origine, avec ses propres sauvegardes.")}</p></div><button disabled={!true} onClick={() => agir("nouvelleRun", { cle: jeu.cle, normale: true })}>{t("Commencer")}</button></div>
        <div className="ligne"><div><strong>{t("Retirer de la liste")}</strong><p>{t("Ta ROM et tes runs sont conservées.")}</p></div><button onClick={() => demander({ titre: t`Retirer ${jeu.nom} ?`, texte: t("Ta ROM et tes runs ne sont pas supprimées. Tu les retrouveras en ajoutant de nouveau la ROM."), oui: t("Retirer"), faire: () => { agir("retirerJeu", jeu.cle); fermer(); } })}>{t("Retirer")}</button></div>
      </>}
      <h2>{t("Raccourcis")}</h2>
      <Raccourcis />
      <h2>{t("Captures et copies")}</h2>
      <div className="ligne"><div><strong>{t("Captures d'écran")}</strong><p>{t("Dans Images, Cartouche.")}</p></div><button onClick={() => agir("ouvrirCaptures")}>{t("Ouvrir le dossier")}</button></div>
      {etat.supprimees.map((c) => <div className="ligne" key={c.dossier}><div><strong>{c.nom}</strong><p>{t`Run supprimée le ${quand(c.date)}`}</p></div><button onClick={() => agir("restaurerRun", c.dossier)}>{t("Restaurer")}</button></div>)}
      {!!etat.supprimees.length && <div className="ligne"><div><strong>{t("Libérer de la place")}</strong><p>{t("Efface pour de bon les runs supprimées ci-dessus.")}</p></div><button onClick={() => demander({ titre: t("Effacer les runs supprimées ?"), texte: t`${pluriel(etat.supprimees.length, "run")} et leurs sauvegardes seront perdues. Impossible de revenir en arrière.`, oui: t("Effacer"), faire: () => agir("viderSupprimees") })}>{t("Effacer")}</button></div>}
      <h2>{t("Mise à jour")}</h2>
      <div className="ligne"><div><strong>{m.version ? phraseMaj(m) : t`Tu as la version ${etat.version}`}</strong><p className="notes">{m.version ? m.notes : m.vuLe ? t("Aucune version plus récente.") : t("Cartouche vérifie tout seul de temps en temps.")}</p></div>{m.version ? m.phase === "repos" && <button onClick={() => agir("installerMaj")}>{t("Mettre à jour")}</button> : <button disabled={cherche} onClick={async () => { setCherche(true); await agir("verifierMaj"); setCherche(false); }}>{cherche ? t("Recherche…") : t("Rechercher")}</button>}</div>
      <h2>{t("Logiciels utilisés")}</h2>
      {etat.outils.map((o, i) => <div className="ligne" key={o.nom}><div><strong>{o.nom} {o.version}</strong><p>{t`Logiciel libre, licence ${o.licence}`}</p></div><button onClick={() => agir("ouvrirDepot", i)}>{t("Voir le projet")}</button></div>)}
      <div className="barre"><button data-retour onClick={fermer}>{t("Retour")}</button></div>
    </section>
  );
}
