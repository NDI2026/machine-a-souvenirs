import * as THREE from "three";
import { formaterPoids } from "@mas/core/eroom";
import { corpsMesure, mesurerPage } from "./measure";

interface Salle {
  id: string;
  nom: string;
  couleur: string;
  intro: string;
  secrete: boolean;
}

interface Oeuvre {
  id: string;
  annee: number;
  titre: string;
  resume: string;
  description: string;
  pourquoi: string;
  auteurs: string;
}

interface SalleDetaillee extends Salle {
  oeuvres: Oeuvre[];
}

interface EtatEroom {
  dernierPoids: number | null;
  poidsTotal: number;
  pages: number;
}

let etatEroom: EtatEroom = { dernierPoids: null, poidsTotal: 0, pages: 0 };

async function json<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Le serveur répond ${response.status}.`);
  return (await response.json()) as T;
}

async function demarrerSession(): Promise<void> {
  let response = await fetch("/api/eroom");
  if (response.status === 401) {
    response = await fetch("/api/session", { method: "POST" });
    if (!response.ok) throw new Error(`Création de session impossible (${response.status}).`);
    response = await fetch("/api/eroom");
  }
  if (!response.ok) throw new Error(`Lecture de session impossible (${response.status}).`);
  etatEroom = (await response.json()) as EtatEroom;
}

function afficherPoids(): void {
  const element = document.querySelector<HTMLElement>("#meter");
  if (!element) return;
  const { octets } = mesurerPage();
  const total = etatEroom.poidsTotal + octets;
  const palier = document.documentElement.dataset.eroomPalier ?? "T1";
  element.textContent = `Mémoire ${palier} · Page ${formaterPoids(octets)} · Session ${formaterPoids(total)} · ${etatEroom.pages + 1} page(s) · `;
  // textContent vient d'effacer le contenu : le lien vers la méthode est remis à chaque fois
  ajouterLien(element, "/memoire", "méthode");
}

/** Une seule mesure par page : un second clic réutilise la première, la balise de sortie se tait. */
let enregistrement: Promise<void> | null = null;
let pageEnregistree = false;

async function envoyerPoids(): Promise<void> {
  const { octets } = mesurerPage();
  if (octets <= 0) throw new Error("Le poids de la page n'a pas pu être mesuré.");
  const response = await fetch("/api/eroom/mesure", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: corpsMesure(octets),
    keepalive: true,
  });
  if (!response.ok) throw new Error(`Enregistrement EROOM impossible (${response.status}).`);
  etatEroom = (await response.json()) as EtatEroom;
  pageEnregistree = true;
}

function enregistrerPoids(): Promise<void> {
  enregistrement ??= envoyerPoids().catch((cause: unknown) => {
    enregistrement = null;
    throw cause;
  });
  return enregistrement;
}

function activerMesures(): void {
  afficherPoids();
  if (typeof PerformanceObserver !== "undefined") {
    new PerformanceObserver(afficherPoids).observe({ type: "resource", buffered: true });
  }
  document.addEventListener("click", (event) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      !(event.target instanceof Element)
    )
      return;
    const lien = event.target.closest<HTMLAnchorElement>("a[href]");
    if (!lien || lien.target || lien.hasAttribute("download")) return;
    const url = new URL(lien.href, window.location.href);
    if (url.origin !== window.location.origin) return;
    event.preventDefault();
    void enregistrerPoids()
      .then(() => window.location.assign(url.href))
      .catch((cause: unknown) => {
        const element = document.querySelector<HTMLElement>("#meter");
        if (element) {
          element.textContent =
            cause instanceof Error ? cause.message : "Mesure EROOM indisponible.";
        }
      });
  });
  window.addEventListener("pagehide", () => {
    if (pageEnregistree || enregistrement) return;
    const { octets } = mesurerPage();
    if (octets > 0) {
      navigator.sendBeacon?.(
        "/api/eroom/mesure",
        new Blob([corpsMesure(octets)], { type: "application/json" }),
      );
    }
  });
}

function scene3D(): void {
  const canvas = document.querySelector<HTMLCanvasElement>("#scene");
  if (!canvas) return;
  try {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0b0a08");
    const camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      0.1,
      100,
    );
    camera.position.set(0, 3, 10);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
    renderer.setPixelRatio(1);
    renderer.setSize(window.innerWidth, window.innerHeight);
    scene.add(new THREE.HemisphereLight("#f4efe6", "#0f3d2e", 2));
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.4, 0.08, 4, 28),
      new THREE.MeshBasicMaterial({ color: "#c8a04b", wireframe: true }),
    );
    scene.add(ring);
    for (let index = 0; index < 6; index++) {
      const porte = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 1.8, 0.18),
        new THREE.MeshBasicMaterial({
          color: ["#10b981", "#8b5cf6", "#f97316", "#06b6d4", "#ef4444", "#eab308"][index],
          wireframe: true,
        }),
      );
      const angle = (index / 6) * Math.PI * 2;
      porte.position.set(Math.cos(angle) * 4, 0, Math.sin(angle) * 4);
      porte.lookAt(0, 0, 0);
      scene.add(porte);
    }
    const animer = () => {
      ring.rotation.y += 0.0015;
      renderer.render(scene, camera);
      requestAnimationFrame(animer);
    };
    animer();
    window.addEventListener("resize", () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });
  } catch {
    console.error("La scène 3D légère n'a pas pu être initialisée.");
    canvas.hidden = true;
  }
}

function ajouterLien(parent: HTMLElement, href: string, texte: string): void {
  const lien = document.createElement("a");
  lien.href = href;
  lien.textContent = texte;
  parent.append(lien);
}

async function hub(): Promise<void> {
  const salles = await json<Salle[]>("/api/salles");
  const nav = document.querySelector<HTMLElement>("#rooms");
  if (!nav) return;
  for (const salle of salles.filter((item) => !item.secrete)) {
    ajouterLien(nav, `/salle/${encodeURIComponent(salle.id)}`, salle.nom);
  }
}

async function salle(): Promise<void> {
  const id = /^\/salle\/([a-z0-9-]+)\/?$/.exec(window.location.pathname)?.[1];
  if (!id) throw new Error("Cette salle est introuvable.");
  const detail = await json<SalleDetaillee>(`/api/salles/${encodeURIComponent(id)}`);
  const content = document.querySelector<HTMLElement>("#content");
  if (!content) return;
  const titre = document.createElement("h1");
  titre.textContent = detail.nom;
  const intro = document.createElement("p");
  intro.textContent = detail.intro;
  const oeuvres = document.createElement("ol");
  for (const oeuvre of detail.oeuvres) {
    const item = document.createElement("li");
    const nom = document.createElement("h2");
    nom.textContent = `${oeuvre.annee} · ${oeuvre.titre}`;
    const resume = document.createElement("p");
    resume.textContent = oeuvre.resume;
    const description = document.createElement("p");
    description.textContent = oeuvre.description;
    const pourquoi = document.createElement("p");
    pourquoi.textContent = `Pourquoi c'est une réussite : ${oeuvre.pourquoi}`;
    const auteurs = document.createElement("p");
    auteurs.textContent = `Par : ${oeuvre.auteurs}`;
    item.append(nom, resume, description, pourquoi, auteurs);
    oeuvres.append(item);
  }
  content.replaceChildren(titre, intro, oeuvres);
}

async function demarrer(): Promise<void> {
  scene3D();
  await demarrerSession();
  activerMesures();
  if (document.body.dataset.eroomPage === "hub") await hub();
  else await salle();
  afficherPoids();
}

void demarrer().catch((cause: unknown) => {
  const content = document.querySelector<HTMLElement>("#content");
  if (content) {
    const erreur = document.createElement("p");
    erreur.setAttribute("role", "alert");
    erreur.textContent =
      cause instanceof Error ? cause.message : "La page légère n'a pas pu être chargée.";
    content.append(erreur);
  }
});
