import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { getCookie, setCookie } from "hono/cookie";
import type { Context, Hono } from "hono";
import {
  choisirPalierEroom,
  FORMATER_POIDS_JS,
  formaterPoids,
  PALIERS_EROOM,
  SEUIL_EROOM_OCTETS,
  type PalierEroom,
} from "@mas/core";
import { creerPalette } from "@mas/core/ascii";
import type { Salle } from "@mas/content";
import { COOKIE_SESSION, DUREE_SESSION_SECONDES, type Session } from "../models";
import type { MuseeService } from "../services/musee.service";
import type { SessionService } from "../services/session.service";
import { ecranAccueil, ecranOeuvre, ecranSalle } from "../terminal/services/ecrans.service";
import type { Contexte } from "../terminal/models/terminal.model";

interface PagePoids {
  T0: number;
  T1: number;
}

interface ManifesteEroom {
  hub: PagePoids;
  salle: Record<string, PagePoids>;
}

interface PageMusee {
  titre: string;
  salle?: Salle;
  type: "hub" | "salle" | "memoire";
}

interface RenduPage {
  corps: Uint8Array;
  poids: number;
}

const LIBELLES: Record<PalierEroom, string> = {
  T0: "Souvenir intact",
  T1: "Souvenir vif",
  T2: "Souvenir net",
  T3: "Souvenir flou",
  T4: "Souvenir pâle",
  T5: "Esquisse",
  T6: "Notes",
  T7: "Trace",
  T8: "ASCII · seuil",
};

const STYLES = `
:root{color-scheme:dark;background:#0b0a08;color:#f4efe6;font:16px/1.6 system-ui,sans-serif}
*{box-sizing:border-box}body{margin:0}a{color:#f4d28a}main{max-width:70rem;margin:auto;padding:1rem}
header,.jauge{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap}
header{padding:.8rem 0;border-bottom:1px solid #6e5520}h1,h2{font-family:Georgia,serif}h1{font-size:clamp(2rem,6vw,4rem)}
article,section{margin:1rem 0;padding:1rem;border:1px solid #6e5520;background:#16130f}
.illustration{display:block;width:min(100%,36rem);height:auto;margin:1rem auto;color:#c8a04b}
.illustration line,.illustration path,.illustration circle,.illustration rect{vector-effect:non-scaling-stroke}
.jauge{position:sticky;top:0;z-index:2;padding:.7rem;background:#16130ff2;border:1px solid #c8a04b;font-size:.86rem}
.jauge strong{color:#f4d28a}.memoire{margin-left:auto}nav{display:flex;gap:.8rem;flex-wrap:wrap}
pre{white-space:pre-wrap;overflow-wrap:anywhere;font: .82rem/1.35 ui-monospace,monospace}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;animation:none!important;transition:none!important}}
`;

const SCRIPT = `(()=>{const fmt=${FORMATER_POIDS_JS};let fait=false;const corps=p=>{const n=Number(document.documentElement.dataset.eroomNumero);return JSON.stringify(Number.isSafeInteger(n)&&n>=1?{poids:p,numero:n}:{poids:p})};const poids=()=>{const n=performance.getEntriesByType("navigation")[0];const r=performance.getEntriesByType("resource").filter(x=>!new URL(x.name,location.href).pathname.endsWith("/api/eroom/mesure"));return(n?.encodedBodySize||n?.transferSize||n?.decodedBodySize||0)+r.reduce((s,x)=>s+(x.encodedBodySize||x.transferSize||x.decodedBodySize),0)};const afficher=()=>{const p=poids();if(p<=0)return;document.querySelector("#poids-page").textContent=fmt(p);document.querySelector("#poids-session").textContent=fmt(Number(document.querySelector("#poids-session").dataset.precedent)+p)};addEventListener("load",afficher,{once:true});if(typeof PerformanceObserver!=="undefined")new PerformanceObserver(afficher).observe({type:"resource",buffered:true});let envoi=null;const envoyer=()=>envoi??=(async()=>{const p=poids();if(p<=0)throw Error("Poids de page indisponible");const r=await fetch("/api/eroom/mesure",{method:"POST",headers:{"content-type":"application/json"},body:corps(p),keepalive:true});if(!r.ok)throw Error("Mesure EROOM refusée ("+r.status+")");fait=true})().catch(e=>{envoi=null;throw e});document.addEventListener("click",e=>{if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||!(e.target instanceof Element))return;const a=e.target.closest("a[href]");if(!a||a.target||a.hasAttribute("download"))return;const u=new URL(a.href,location.href);if(u.origin!==location.origin)return;e.preventDefault();envoyer().then(()=>location.assign(u.href)).catch(()=>{const s=document.querySelector("[role=status]");if(s)s.textContent="Impossible de valider la mesure EROOM; réessayez."})});addEventListener("pagehide",()=>{if(fait||envoi)return;const p=poids();if(p>0)navigator.sendBeacon("/api/eroom/mesure",new Blob([corps(p)],{type:"application/json"}))})})();`;

function echapper(texte: string): string {
  return texte
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function illustration(type: PageMusee["type"], palier: PalierEroom): string {
  if (type === "memoire" || palier === "T7" || palier === "T8") return "";
  const niveau = Number(palier.slice(1));
  if (niveau >= 6) return "";
  const couleur = type === "salle" ? "#8b5cf6" : "#c8a04b";
  if (niveau === 2) {
    return `<svg class="illustration" viewBox="0 0 640 180" role="img" aria-label="Plan illustré du musée"><path d="M40 140 320 25l280 115-280 28z" fill="#0f3d2e" stroke="${couleur}" stroke-width="3"/><circle cx="320" cy="104" r="44" fill="none" stroke="#f4d28a" stroke-width="8"/><path d="M320 58v92M274 104h92" stroke="${couleur}" stroke-width="3"/></svg>`;
  }
  if (niveau === 3) {
    return `<svg class="illustration" viewBox="0 0 640 130" role="img" aria-label="Galerie simplifiée"><path d="M80 110V40h480v70M80 40l40-25h400l40 25" fill="none" stroke="${couleur}" stroke-width="5"/><path d="M180 110V65h55v45m85 0V55h55v55m85 0V65h55v45" fill="none" stroke="#f4d28a" stroke-width="4"/></svg>`;
  }
  if (niveau === 4) {
    return `<svg class="illustration" viewBox="0 0 640 100" role="img" aria-label="Silhouette du musée"><path d="M50 85h540M100 85V42h90v43m40 0V20h90v65m40 0V42h90v43m40 0V30h50v55" fill="none" stroke="${couleur}" stroke-width="2"/></svg>`;
  }
  return `<svg class="illustration" viewBox="0 0 640 55" role="img" aria-label="Esquisse du musée"><path d="M40 45h560M110 44V12h60v32m80 0V6h60v38m80 0V12h60v32m80 0V20h40v24" fill="none" stroke="${couleur}" stroke-width="1"/></svg>`;
}

function contenuPage(page: PageMusee, palier: PalierEroom, musee: MuseeService, ctx: Contexte): string {
  if (palier === "T8") {
    const ascii =
      page.type === "hub"
        ? ecranAccueil(ctx, musee.listerSalles())
        : page.type === "salle" && page.salle
          ? [
              ecranSalle(ctx, page.salle, musee.oeuvresDeSalle(page.salle.id)),
              ...musee
                .oeuvresDeSalle(page.salle.id)
                .map((oeuvre) => ecranOeuvre(ctx, oeuvre, page.salle)),
            ].join("\n")
          : "EROOM · Méthode de mesure\n\nPoids compressé des ressources nécessaires à chaque page.\nSeuil annoncé : 20 Ko.";
    return `<pre>${echapper(ascii)}</pre>`;
  }

  const rooms = musee.listerSalles().filter((salle) => !salle.secrete);
  if (page.type === "hub") {
    const liste = rooms
      .map(
        (salle) =>
          `<article><h2><a href="/salle/${encodeURIComponent(salle.id)}">${echapper(salle.nom)}</a></h2><p>${echapper(salle.intro)}</p></article>`,
      )
      .join("");
    return `<h1>La rotonde</h1><p>Vos souvenirs du futur s'effacent. Parcourez les réussites de l'Humanité, de 2006 à 2046.</p>${illustration(page.type, palier)}<nav aria-label="Salles du musée">${rooms.map((salle) => `<a href="/salle/${encodeURIComponent(salle.id)}">${echapper(salle.nom)}</a>`).join("")}</nav>${liste}`;
  }
  if (page.type === "memoire") {
    return `<h1>La mémoire du musée</h1><p>Chaque changement de page réduit le poids des ressources nécessaires d'au moins un tiers, jusqu'au seuil annoncé de 20 Ko (1 Ko = 1 024 octets). Le poids comprend les ressources compressées, même lorsqu'elles viennent du cache.</p><p>La jauge mesure le document courant et ses ressources de même origine. Le premier écran n'est pas artificiellement alourdi : il charge uniquement les éléments utiles à son affichage.</p><p>Les paliers s'allègent de la scène 3D aux représentations SVG, texte et ASCII. Les fiches restent consultables.</p>`;
  }

  const salle = page.salle;
  if (!salle) return "<h1>Salle introuvable</h1>";
  const oeuvres = musee.oeuvresDeSalle(salle.id);
  const details = oeuvres
    .map(
      (oeuvre) =>
        `<article><p>${oeuvre.annee} · ${echapper(oeuvre.statut.toUpperCase())}</p><h2>${echapper(oeuvre.titre)}</h2><p>${echapper(oeuvre.resume)}</p><p>${echapper(oeuvre.description)}</p><h3>Pourquoi c'est une réussite</h3><p>${echapper(oeuvre.pourquoi)}</p><p>Par : ${echapper(oeuvre.auteurs)}</p></article>`,
    )
    .join("");
  return `<h1>${echapper(salle.nom)}</h1><p>${echapper(salle.intro)}</p>${illustration(page.type, palier)}<p>${oeuvres.length} souvenirs à découvrir</p>${details}`;
}

/** Ce que la page affiche et renvoie du suivi de session : cumul, rang, numéro de page. */
interface SuiviPage {
  cumul: number;
  pages: number;
  numero: number;
}

function suiviDe(session: Session): SuiviPage {
  return {
    cumul: session.eroom.poidsTotal,
    pages: session.eroom.pages + 1,
    numero: (session.pagesServies ?? 0) + 1,
  };
}

function htmlPage(
  page: PageMusee,
  palier: PalierEroom,
  musee: MuseeService,
  ctx: Contexte,
  suivi: SuiviPage,
): string {
  const titre = `${page.titre} · Machine à Souvenirs`;
  const titrePalier = LIBELLES[palier];
  return `<!doctype html><html lang="fr" data-eroom-palier="${palier}" data-eroom-numero="${suivi.numero}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${echapper(titre)}</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><style>${STYLES}</style></head><body><main><header><a href="/">Machine à Souvenirs</a><a href="/memoire">Méthode EROOM</a></header><aside class="jauge" aria-label="Mesure EROOM"><strong>Mémoire · ${titrePalier} (${palier})</strong><span>Cette page : <span id="poids-page">mesure en cours</span> · Session : <span id="poids-session" data-precedent="${suivi.cumul}">${formaterPoids(suivi.cumul)}</span> · ${suivi.pages} page(s) · seuil 20 Ko</span><span role="status" aria-live="polite"></span></aside>${contenuPage(page, palier, musee, ctx)}<nav aria-label="Navigation du musée"><a href="/">Retour à la rotonde</a><a href="/memoire">Comprendre le poids de page</a></nav></main><script>${SCRIPT}</script></body></html>`;
}

function rendreCompresse(
  page: PageMusee,
  palier: PalierEroom,
  musee: MuseeService,
  ctx: Contexte,
  suivi: SuiviPage,
): RenduPage {
  const corps = gzipSync(htmlPage(page, palier, musee, ctx, suivi));
  return { corps, poids: corps.byteLength };
}

function htmlPalierHtml(html: string, palier: PalierEroom, numero: number): string {
  return html.replace(
    '<html lang="fr">',
    `<html lang="fr" data-eroom-palier="${palier}" data-eroom-numero="${numero}">`,
  );
}

export function ajouterPagesEroom(
  app: Hono,
  sessions: SessionService,
  musee: MuseeService,
  dossierDist: string,
): void {
  const manifeste = JSON.parse(
    readFileSync(`${dossierDist}/eroom-manifest.json`, "utf8"),
  ) as ManifesteEroom;

  const envoyer = (page: PageMusee, pageId: string) => async (c: Context) => {
    let session = sessions.lire(getCookie(c, COOKIE_SESSION));
    if (!session) {
      session = sessions.creer();
      setCookie(c, COOKIE_SESSION, session.id, {
        httpOnly: true,
        sameSite: "Lax",
        path: "/",
        secure: true,
        maxAge: DUREE_SESSION_SECONDES,
      });
    }

    // La page précédente restée sans mesure compte pour ses ressources nécessaires.
    sessions.cloturerPageEroom(session.id);
    const suivi = suiviDe(session);

    const url = new URL(c.req.url);
    const ctx: Contexte = { base: url.origin, palette: creerPalette(false) };
    const poids = page.type === "salle" ? manifeste.salle[pageId] : manifeste.hub;
    if (!poids) return c.text("Manifeste EROOM manquant pour cette page.", 500);
    const poidsPaliers = Object.fromEntries(
      PALIERS_EROOM.map((palier) => [
        palier,
        palier === "T0"
          ? poids.T0
          : palier === "T1"
            ? poids.T1
            : rendreCompresse(page, palier, musee, ctx, suivi).poids,
      ]),
    ) as Record<PalierEroom, number>;

    if (poidsPaliers.T8 > SEUIL_EROOM_OCTETS) {
      console.error(`T8 dépasse le seuil EROOM (${pageId} : ${poidsPaliers.T8} o).`);
      return c.text("La page ASCII dépasse le seuil EROOM configuré.", 500);
    }
    const prochainIndex = Math.min(
      PALIERS_EROOM.indexOf(session.eroom.dernierPalier ?? "T0") +
        (session.eroom.dernierPalier === null ? 0 : 1),
      PALIERS_EROOM.length - 1,
    );
    const premierPalier = PALIERS_EROOM[
      Math.max(page.type === "memoire" ? 2 : 0, prochainIndex)
    ]!;
    const palier = choisirPalierEroom(
      session.eroom.dernierPoids,
      poidsPaliers,
      SEUIL_EROOM_OCTETS,
      premierPalier,
    );
    if (palier === "T0" || palier === "T1") {
      const fichier =
        palier === "T0"
          ? page.type === "salle"
            ? "salle.html"
            : "index.html"
          : page.type === "salle"
            ? "salle-lite.html"
            : "hub-lite.html";
      const html = readFileSync(`${dossierDist}/${fichier}`, "utf8");
      sessions.ouvrirPageEroom(session.id, palier, poidsPaliers[palier]);
      c.header("Vary", "Cookie");
      c.header("Cache-Control", "private, no-store");
      return c.html(htmlPalierHtml(html, palier, suivi.numero));
    }

    const rendu = rendreCompresse(page, palier, musee, ctx, suivi);
    if (rendu.poids > SEUIL_EROOM_OCTETS && palier === "T8") {
      console.error(`T8 dépasse le seuil EROOM (${pageId} : ${rendu.poids} o).`);
      return c.text("La page ASCII dépasse le seuil EROOM configuré.", 500);
    }
    sessions.ouvrirPageEroom(session.id, palier, rendu.poids);
    c.header("Vary", "Cookie");
    c.header("Content-Encoding", "gzip");
    c.header("Content-Type", "text/html; charset=utf-8");
    c.header("Cache-Control", "private, no-store");
    return c.body(Uint8Array.from(rendu.corps).buffer);
  };

  app.get("/", envoyer({ type: "hub", titre: "Rotonde" }, "hub"));
  app.get("/salle/:id", (c) => {
    const salle = musee.trouverSalle(String(c.req.param("id")));
    if (!salle) return c.text("404 Not Found", 404);
    return envoyer({ type: "salle", titre: salle.nom, salle }, salle.id)(c);
  });
  app.get("/memoire", (c) =>
    envoyer({ type: "memoire", titre: "La mémoire du musée" }, "hub")(c),
  );
}
