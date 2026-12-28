// Le décor : l'image du jeu quand il y en a une, sinon un astre au-dessus de la mer, dessiné par la carte graphique. Un seul dessin, deux rendus :
// tramé en violet (Nuit violette) ou en prune (Pixel), ou en aplats de couleur (Console).
const SOMMET = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;

const RENDU = `
precision highp float;
uniform vec2 taille; uniform float t, lune, console_, entree, vignette, avec, heros, prune; uniform sampler2D img; uniform vec2 taimg;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float bruit(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float b2(vec2 a){ a = floor(a); return fract(a.x/2. + a.y*a.y*.75); }
float b8(vec2 a){ return (b2(.25*a)*.25 + b2(.5*a))*.25 + b2(a); }
vec3 couleur(vec3 a, vec3 b, vec3 c, float v){ return v < .34 ? a : v < .67 ? b : c; }
/** Agrandissement doux (Catmull-Rom) : ces images font 220 à 400 pixels de large. */
vec4 lisse4(vec2 uv){
  vec2 p = uv * taimg - .5, f = fract(p); p = floor(p); vec4 s = vec4(0.); float n = 0.;
  for (int j = -1; j < 3; j++) for (int i = -1; i < 3; i++) {
    vec2 o = vec2(float(i), float(j)), d = abs(o - f); vec2 w = mix(4. - 8.*d + 5.*d*d - d*d*d, 2. - 5.*d*d + 3.*d*d*d, step(d, vec2(1.)));
    s += texture2D(img, clamp((p + o + .5) / taimg, vec2(0.), vec2(1.))) * w.x * w.y; n += w.x * w.y;
  }
  return clamp(s / n, 0., 1.);
}
vec3 lisse(vec2 uv){ return lisse4(uv).rgb; }
/** Quatre teintes de violet au lieu de deux : les formes restent lisibles, même tramées. */
vec3 violets(float v, float tr){
  float n = floor(clamp(v, 0., 1.) * 3. + tr);
  return n < .5 ? vec3(.055,.035,.13) : n < 1.5 ? vec3(.27,.19,.56) : n < 2.5 ? vec3(.643,.533,1.) : vec3(.90,.87,1.);
}
/** Le légendaire du jeu, entier, devant l'astre. Couleur déjà multipliée par la transparence. */
vec4 legende(vec2 u, float r){
  float ri = taimg.x / taimg.y, large = vignette > .5 ? .94 : console_ < .5 ? 1.02 : 1.2, haut = vignette > .5 ? .9 : console_ < .5 ? .92 : 1.08;
  float hh = min(haut, large / ri); vec2 c = vignette > .5 ? vec2(.5, .53) : vec2(r * (console_ < .5 ? .70 : .79), console_ < .5 ? .5 : .97 - hh * .5);
  c.y += (sin(t * .5) * .006 - (1. - entree) * .1) * (1. - vignette);
  vec2 p = (vec2(u.x * r, u.y) - c) / vec2(hh * ri, hh) + .5; if (p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1.) return vec4(0.);
  return lisse4(vec2(p.x, 1. - p.y));
}
vec3 photo(vec2 u, float r){
  float ri = taimg.x / taimg.y; vec2 k = ri > r ? vec2(r / ri, 1.) : vec2(1., ri / r);
  // Image presque carrée : entière à droite dans Nuit violette ; dans Console, la bande étroite vise un peu plus bas que le milieu.
  if (vignette < .5 && ri < 1.4) {
    if (console_ < .5) { float x = (u.x - 1. + ri / r) * r / ri; return lisse(vec2(max(x, 0.), 1. - u.y) * .97 + .015 + vec2(sin(t * .11), cos(t * .13)) * .008) * smoothstep(0., .4, x); }
    return lisse(vec2(.5, .64) + (vec2(u.x, 1. - u.y) - .5) * k * .95 + vec2(sin(t * .11), cos(t * .13)) * .008);
  }
  k *= mix(.95 + .012 * sin(t * .16), 1., vignette);
  return lisse(vec2(.5) + (vec2(u.x, 1. - u.y) - .5) * k + vec2(sin(t * .11), cos(t * .13)) * .008 * (1. - vignette));
}
/** Pixel : les mêmes teintes, du prune au rose, sur un ciel en dégradé tramé. */
vec3 prunes(vec3 k, vec2 px, float y){
  float v = dot(k, vec3(1.)) / 3.;
  if (v < .05) { float n = floor(clamp(1. - y, 0., 1.) * 3.4 + b8(px)); return n < 1. ? vec3(.165,.059,.161) : n < 2. ? vec3(.247,.09,.227) : n < 3. ? vec3(.36,.137,.32) : vec3(.48,.196,.42); }
  return v < .2 ? vec3(.21,.07,.20) : v < .5 ? vec3(.50,.20,.43) : v < .8 ? vec3(.93,.52,.74) : vec3(1.,.93,.97);
}
void main(){
  vec2 px = gl_FragCoord.xy, u = px / taille; float r = taille.x / taille.y;
  vec2 q = vec2(u.x * r, u.y);
  float mer = .33;
  vec2 c = vec2(mix(r * .7, r * .5, vignette), mix(.63, .6, vignette) - (1. - entree) * .7);
  float R = mix(.235, .27, vignette);
  vec2 d = q - c; float l = length(d), a = atan(d.y, d.x);
  float soleil = step(l, R), croissant = step(l, R) * step(R * .93, length(d - vec2(-.40, .22) * R));
  // Rayons de deux longueurs, qui tournent lentement.
  float n = 12., s = abs(fract((a + t * .05) / 6.2831 * n) - .5), s2 = abs(fract((a + t * .05) / 6.2831 * n + .5) - .5);
  float ray = step(R * 1.16, l) * max(step(s, .19 * (1. - smoothstep(R * 1.1, R * 2.2, l))), step(s2, .13 * (1. - smoothstep(R * 1.1, R * 1.75, l))));
  // Étoiles à quatre branches.
  vec2 g = q * 7., gi = floor(g), gf = fract(g) - .5; float e = h(gi);
  gf -= (vec2(h(gi + 3.), h(gi + 7.)) - .5) * .5;
  float br = .5 + .5 * sin(t * (.5 + e) + e * 40.), et = step(.62, e) * step(sqrt(abs(gf.x)) + sqrt(abs(gf.y)), .22 + .2 * br * e) * step(R * 1.15, l);
  float astre = mix(soleil, croissant, lune);
  float eau = step(u.y, mer), prof = (mer - u.y) / mer;
  // Île au loin.
  float ile = step(u.y, mer + .10 * smoothstep(.0, .5, 1. - abs(q.x / r - .16) / .2) * (.55 + .7 * bruit(vec2(q.x * 7., 2.)))) * (1. - eau);
  // Reflet haché par les vagues, crêtes qui défilent.
  float onde = bruit(vec2(q.x * 3. / (.15 + prof), prof * 30. - t * .7));
  float reflet = eau * step(abs(q.x - c.x) / (R * (.55 + prof * 1.1)), .4 + .85 * onde) * step(.47, bruit(vec2(q.x * 5., pow(prof + .02, .6) * 34. + t * .55)));
  float crete = eau * step(.7, bruit(vec2(q.x * 4. + t * .12, pow(prof, .55) * 26. + t * .3))) * step(.04, prof);
  if (console_ < .5) {
    float ciel = mix(.02, .2, pow(clamp(1. - l / (R * 4.2), 0., 1.), 1.5));
    float ombre = .74 + .26 * smoothstep(-R, R, d.x * .6 + d.y);
    float v = mix(ciel + ray * .5 * (1. - lune), ombre, astre) + et * lune * .9 * (1. - astre);
    v = mix(v, .10 + .16 * bruit(q * 40.), ile);
    v = mix(v, .04 + .09 * (1. - prof) + crete * .3 + reflet * .75, eau);
    // Le côté gauche s'éteint pour laisser lire le titre.
    v *= mix(mix(.12, 1., smoothstep(.12, .62, u.x)), 1., vignette);
    if (avec > 0. && heros < .5) { vec3 f = photo(u, r); float g = pow(dot(f, vec3(.3, .55, .25)), .8) * 1.12; v = mix(v, g * mix(mix(.10, 1., smoothstep(.10, .60, u.x)), 1., vignette), avec); }
    float tr = b8(px) + .012 + (1. - entree) * .5;
    vec3 k = v > tr ? (v > .9 ? vec3(.863,.820,1.) : vec3(.643,.533,1.)) : vec3(0.);
    if (avec > 0.5 && heros < .5) k = violets(v, tr) * step(.02, v);
    if (avec > 0. && heros > .5) {
      vec4 f = legende(u, r);
      if (f.a * avec > max(tr, .35)) { float g = dot(f.rgb / f.a, vec3(.34, .46, .20)); k = violets(pow(g, .85) * 1.12, tr); }
      else {
        // Fin contour clair, puis un peu de noir autour : la silhouette se détache de l'astre.
        vec2 e = 1.5 / taille; float a = 0., b = 0.; for (int i = 0; i < 8; i++) { vec2 o = vec2(cos(float(i) * .785), sin(float(i) * .785)) * e; a = max(a, legende(u + o, r).a); b = max(b, legende(u + o * 4., r).a); }
        if (b * avec > .5) k = vec3(0.); if (a * avec > .5) k = vec3(.863,.820,1.);
      }
    }
    gl_FragColor = vec4(prune > .5 ? prunes(k, px, u.y) : k, 1.);
  } else {
    float bande = clamp(l / (R * 5.), 0., 1.);
    vec3 ciel = mix(couleur(vec3(1.,.87,.55), vec3(1.,.76,.41), vec3(1.,.65,.33), bande), couleur(vec3(.67,.72,1.), vec3(.53,.58,.95), vec3(.42,.46,.86), bande), lune);
    vec3 k = mix(ciel, vec3(1.,.93,.70), ray * (1. - lune));
    k = mix(k, vec3(1.,.98,.86), et * lune);
    k = mix(k, mix(vec3(1.,.97,.85), vec3(1.,.95,.76), lune), astre);
    k = mix(k, mix(vec3(.93,.45,.32), vec3(.29,.31,.66), lune), ile);
    vec3 m = mix(vec3(.08,.62,.74), vec3(.22,.27,.62), lune);
    m = mix(m, m * 1.22 + .05, crete); m = mix(m, mix(vec3(1.,.90,.62), vec3(.93,.92,1.), lune), reflet);
    k = mix(k, m, eau); if (avec > 0.) { if (heros > .5) { vec4 f = legende(u, r); k = k * (1. - f.a * avec) + f.rgb * avec; } else k = mix(k, photo(u, r), avec); }
    gl_FragColor = vec4(k, 1.);
  }
}`;

function preparer(c: HTMLCanvasElement) {
  const g = c.getContext("webgl", {
    preserveDrawingBuffer: true,
    antialias: false,
    depth: false,
    powerPreference: "low-power",
  })!;
  const p = g.createProgram()!;
  for (const [type, src] of [
    [g.VERTEX_SHADER, SOMMET],
    [g.FRAGMENT_SHADER, RENDU],
  ] as const) {
    const s = g.createShader(type)!;
    g.shaderSource(s, src);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? "shader");
    g.attachShader(p, s);
  }
  g.linkProgram(p);
  g.useProgram(p);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  g.enableVertexAttribArray(0);
  g.bindAttribLocation(p, 0, "p");
  g.vertexAttribPointer(g.getAttribLocation(p, "p"), 2, g.FLOAT, false, 0, 0);
  const u = (n: string) => g.getUniformLocation(p, n);
  const l = {
    taille: u("taille"),
    t: u("t"),
    lune: u("lune"),
    console_: u("console_"),
    entree: u("entree"),
    vignette: u("vignette"),
    avec: u("avec"),
    heros: u("heros"),
    prune: u("prune"),
    taimg: u("taimg"),
  };
  g.bindTexture(g.TEXTURE_2D, g.createTexture());
  for (const x of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, x, g.NEAREST);
  for (const x of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, x, g.CLAMP_TO_EDGE);
  g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  let vue: TexImageSource | null = null;
  return (v: {
    t: number;
    lune: number;
    console: boolean;
    prune?: boolean;
    entree: number;
    vignette?: boolean;
    image?: HTMLCanvasElement | null;
    heros?: boolean;
    avec?: number;
  }) => {
    if (v.image && v.image !== vue) {
      vue = v.image;
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, v.image);
      g.uniform2f(l.taimg, v.image.width, v.image.height);
    }
    g.uniform1f(l.avec, v.image ? (v.avec ?? 1) : 0);
    g.uniform1f(l.heros, v.heros ? 1 : 0);
    g.viewport(0, 0, c.width, c.height);
    g.uniform2f(l.taille, c.width, c.height);
    g.uniform1f(l.t, v.t);
    g.uniform1f(l.lune, v.lune);
    g.uniform1f(l.console_, v.console ? 1 : 0);
    g.uniform1f(l.prune, v.prune ? 1 : 0);
    g.uniform1f(l.entree, v.entree);
    g.uniform1f(l.vignette, v.vignette ? 1 : 0);
    g.drawArrays(g.TRIANGLES, 0, 3);
  };
}

export type Fond = { jeu: string; genre: "image" | "partie" | "heros"; version: number } | null;
const adresse = (f: NonNullable<Fond>) => `etat://visuel/${f.jeu}/fond?${f.version}`;
const chargees = new Map<string, Promise<HTMLCanvasElement | null>>();

/** Les illustrations des jeux font 220 à 400 pixels de large. Agrandies quatre fois puis lissées par zones (filtre de Kuwahara), elles ressemblent à une peinture au lieu de montrer leurs points. */
const PEINTURE = `precision highp float; uniform sampler2D img; uniform vec2 taille;
void main(){ vec2 u = vec2(gl_FragCoord.x, taille.y - gl_FragCoord.y) / taille; vec3 mieux = vec3(0.); float bas = 1e9;
  for (int q = 0; q < 8; q++) { vec3 s = vec3(0.), c2 = vec3(0.); float n = 0., a0 = float(q) * .7854;
    for (int i = 0; i < 7; i++) for (int j = -2; j < 3; j++) { float a = a0 + float(j) * .19, d = float(i) * 1.25; vec3 c = texture2D(img, u + vec2(cos(a), sin(a)) * d / taille).rgb; s += c; c2 += c * c; n += 1.; }
    vec3 m = s / n, v = abs(c2 / n - m * m); float e = v.r + v.g + v.b; if (e < bas) { bas = e; mieux = m; } }
  gl_FragColor = vec4(mieux, 1.); }`;

function peindre(petite: HTMLCanvasElement) {
  let source = petite;
  try {
    for (const k of [4, 1]) {
      const grand = document.createElement("canvas");
      grand.width = petite.width * 4;
      grand.height = petite.height * 4;
      const d = grand.getContext("2d")!;
      d.imageSmoothingQuality = "high";
      if (k === 4) d.filter = "blur(2px)";
      d.drawImage(source, 0, 0, grand.width, grand.height);
      const c = document.createElement("canvas");
      c.width = grand.width;
      c.height = grand.height;
      const g = c.getContext("webgl", { preserveDrawingBuffer: true, antialias: false })!;
      const p = g.createProgram()!;
      for (const [type, src] of [
        [g.VERTEX_SHADER, SOMMET],
        [g.FRAGMENT_SHADER, PEINTURE],
      ] as const) {
        const s = g.createShader(type)!;
        g.shaderSource(s, src);
        g.compileShader(s);
        g.attachShader(p, s);
      }
      g.linkProgram(p);
      g.useProgram(p);
      g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
      g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
      const l = g.getAttribLocation(p, "p");
      g.enableVertexAttribArray(l);
      g.vertexAttribPointer(l, 2, g.FLOAT, false, 0, 0);
      g.bindTexture(g.TEXTURE_2D, g.createTexture());
      for (const x of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER])
        g.texParameteri(g.TEXTURE_2D, x, g.LINEAR);
      for (const x of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, x, g.CLAMP_TO_EDGE);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, grand);
      g.uniform2f(g.getUniformLocation(p, "taille"), c.width, c.height);
      g.viewport(0, 0, c.width, c.height);
      g.drawArrays(g.TRIANGLES, 0, 3);
      const r = document.createElement("canvas");
      r.width = c.width;
      r.height = c.height;
      r.getContext("2d")!.drawImage(c, 0, 0);
      g.getExtension("WEBGL_lose_context")?.loseContext();
      source = r;
    }
    return source;
  } catch {
    return petite;
  }
}

/** Image du jeu prête à dessiner. D'une partie, on ne garde que l'écran du haut (400 x 240, à gauche). */
function charger(f: NonNullable<Fond>, haut = 0) {
  const cle = adresse(f) + "#" + haut;
  if (!chargees.has(cle))
    chargees.set(
      cle,
      new Promise((ok) => {
        const i = new Image();
        i.crossOrigin = "anonymous";
        i.onerror = () => ok(null);
        i.onload = () => {
          const w = f.genre === "partie" ? Math.min(i.width, Math.round((i.height * 5) / 3)) : i.width;
          const k = f.genre === "heros" ? Math.min(1, haut / Math.max(w, i.height)) : Math.min(1, 1600 / w);
          const c = document.createElement("canvas");
          c.width = Math.round(w * k);
          c.height = Math.round(i.height * k);
          const g = c.getContext("2d")!;
          g.imageSmoothingQuality = "high";
          g.drawImage(i, 0, 0, w, i.height, 0, 0, c.width, c.height);
          ok(f.genre === "image" && w < 600 ? peindre(c) : c);
        };
        i.src = adresse(f);
      }),
    );
  return chargees.get(cle)!;
}

const NUIT = ["lune", "ultra-lune", "y"];
const estNuit = (jeu: string) => (NUIT.includes(jeu) ? 1 : 0);
const images = new Map<string, Promise<string>>();

/** Image fixe d'un jeu, pour sa tuile et sa cartouche. */
export function vignette(jeu: string, theme: string, fond: Fond) {
  // Une image de partie change sans arrêt : la tuile garde alors le dessin, avec le logo par-dessus.
  const f = fond && fond.genre !== "partie" ? fond : null;
  const cle = jeu + theme + (f ? f.genre + f.version : "");
  if (!images.has(cle))
    images.set(
      cle,
      (async () => {
        const n = theme !== "console";
        const image = f && (await charger(f, n ? 190 : 480));
        const c = document.createElement("canvas");
        c.width = c.height = n ? 190 : 480;
        try {
          preparer(c)({
            t: 3,
            lune: estNuit(jeu),
            console: !n,
            prune: theme === "pixel",
            entree: 1,
            vignette: true,
            image,
            heros: f?.genre === "heros",
          });
        } catch {
          return "";
        }
        const r = c.toDataURL();
        c.getContext("webgl")?.getExtension("WEBGL_lose_context")?.loseContext();
        return r;
      })(),
    );
  return images.get(cle)!;
}

/** Décor animé, 24 images par seconde. Rien du tout quand « actif » est faux (jeu lancé, autre page), quand la fenêtre n'est plus devant ou après une minute sans rien toucher. */
export function animer(
  c: HTMLCanvasElement,
  lire: () => { jeu: string; theme: string; actif: boolean; fixe: boolean; fond: Fond },
) {
  let dessiner: ReturnType<typeof preparer>;
  try {
    dessiner = preparer(c);
  } catch {
    return () => {};
  }
  const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const debut = performance.now();
  let fini = false;
  let dernier = 0;
  let lune = -1;
  let entree = calme ? 1 : 0;
  let touche = performance.now();
  let signature = "";
  let voulue = "";
  let image: HTMLCanvasElement | null = null;
  let suivante: HTMLCanvasElement | null = null;
  let avec = 0;
  let legendaire = false;
  let prochain = false;
  const tour = (m: number) => {
    if (fini) return;
    // Pas de requestAnimationFrame : sur un écran 300 Hz, il réveillerait la page 300 fois par seconde.
    const lu = lire();
    const repos = lu.fixe || !document.hasFocus() || m - touche > 60000;
    setTimeout(() => tour(performance.now()), repos ? 400 : 42);
    const dt = Math.min(0.1, (m - dernier) / 1000);
    const { jeu, theme, actif, fond } = lu;
    dernier = m;
    if (!actif || document.hidden || !c.clientHeight) return;
    const pas = theme === "pixel" ? 3 : theme === "nuit" ? 2 : 1;
    const w = Math.max(1, Math.round(c.clientWidth / pas));
    const h = Math.max(1, Math.round(c.clientHeight / pas));
    const but = estNuit(jeu);
    const cle = fond ? adresse(fond) + fond.genre + theme : "";
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
      signature = "";
    }
    if (cle !== voulue) {
      voulue = cle;
      suivante = null;
      if (fond)
        charger(fond, Math.round(h * (theme === "console" ? 1.45 : 1))).then((x) => {
          if (voulue === cle) {
            suivante = x;
            prochain = fond.genre === "heros";
          }
        });
    }
    // Changement d'image : la première s'efface, l'autre apparaît. Entre les deux, on voit le dessin.
    if (image !== suivante) {
      avec -= calme ? 1 : dt * 4;
      if (avec <= 0) {
        avec = 0;
        image = suivante;
        legendaire = prochain;
      }
    } else if (image) avec = Math.min(1, avec + (calme ? 1 : dt * 1.8));
    // Changement de jeu : l'astre plonge dans la mer, l'autre se lève.
    if (lune < 0 || calme) lune = but;
    if (lune !== but) {
      entree -= dt * 3;
      if (entree <= 0) {
        entree = 0;
        lune = but;
      }
    } else entree = Math.min(1, entree + dt * 1.1);
    const e = 1 - (1 - entree) ** 3;
    const sig = `${theme}${lune}${w}${h}${voulue}${avec}`;
    if ((calme || repos) && sig === signature && entree === 1 && avec % 1 === 0) return;
    signature = sig;
    dessiner({
      t: calme ? 3 : (m - debut) / 1000,
      lune,
      console: theme === "console",
      prune: theme === "pixel",
      entree: e,
      image,
      heros: legendaire,
      avec,
    });
  };
  const bouge = () => {
    touche = performance.now();
  };
  const GENRES = ["pointermove", "keydown", "focusin", "focus"] as const;
  GENRES.forEach((g) => addEventListener(g, bouge));
  tour(performance.now());
  return () => {
    fini = true;
    GENRES.forEach((g) => removeEventListener(g, bouge));
  };
}
