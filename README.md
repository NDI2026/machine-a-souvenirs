# 🎰 Machine à Souvenirs

**Le musée des réussites de l'Humanité · 2006 → 2046** — Nuit de l'Info 2026.

Vous revenez de 2046 et vos souvenirs du futur s'effacent. Une roulette géante, au centre d'une rotonde 3D, choisit la salle que vous allez visiter… ou vous poussez vous-même une porte.

📚 Specs complètes : [`docs/plan/`](docs/plan/) · 🗂️ Tickets : projet GitHub « Projet principal » de l'organisation NDI2026.

---

## 🚀 Lancer le projet

Prérequis : **Node.js 22+** (testé avec Node 24). Rien d'autre à installer.

```bash
npm install
npm run dev
```

- Site : http://localhost:5173 (ajoutez `?intro=non` pour sauter l'écran d'arrivée)
- API : http://localhost:3000/api/salles

| Commande                             | Effet                                                                         |
| ------------------------------------ | ----------------------------------------------------------------------------- |
| `npm run dev`                        | Serveur (Hono, port 3000) + front (Vite, port 5173) avec rechargement à chaud |
| `npm test`                           | Tests + couverture (`coverage/lcov.info`, lu par SonarCloud)                  |
| `npm run lint` / `npm run typecheck` | Qualité du code                                                               |
| `npm run build && npm start`         | Version de production sur http://localhost:3000                               |
| `npm run models:optimize`            | Optimise les modèles Blender (voir plus bas)                                  |

---

## 🧩 Où je mets mon travail ?

| Je m'occupe de…                                  | Je modifie…                                                                                                                                                                                                                                                                                                                    | Je vois le résultat…                                                                                        |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| **Contenu des salles**                           | `packages/content/data/salle.json` (une entrée par salle, 8 événements max) : copiez un événement existant. `auteurs`, `resume`, `alt`, `carte` et `artefact` sont facultatifs (complétés automatiquement)                                                                                                                     | Dans la fiche de la salle. `npm test` signale toute erreur de format (année, champ manquant, id en double…) |
| **Tableaux des événements**                      | Image déposée dans `apps/web/public/oeuvres/`, au nom donné par `"chemin de l'image"` (ex. `trou-noir-2019.webp`), crédit dans le champ `credit`. Affiches générées : `assets-src/affiches/`                                                                                                                                   | Encadrée dans la niche derrière le socle (rien ne s'affiche tant que l'image manque)                        |
| **Les salles elles-mêmes** (nom, couleur, intro) | `packages/content/data/salles.json`                                                                                                                                                                                                                                                                                            | Hub (portes, roulette) et salles                                                                            |
| **Direction artistique**                         | `apps/web/src/theme/tokens.css` (charte : couleurs, polices, boutons, cartels)                                                                                                                                                                                                                                                 | Partout                                                                                                     |
| **Modèles 3D (Blender)**                         | Export `.glb` nommé `<id-de-l-oeuvre>.glb` dans `assets-src/models/`, puis `npm run models:optimize`. Conventions : [`assets-src/models/README.md`](assets-src/models/README.md)                                                                                                                                               | Sur le socle de l'œuvre (remplace sa statuette, choisie par le champ `artefact`)                            |
| **3D (rotonde, couloir, salle)**                 | La maquette `Musée3D_v2.blend` (scènes `Hub` et `Salle`) du dépôt [`machine-a-souvenirs-blender`](https://github.com/NDI2026/machine-a-souvenirs-blender), cloné à côté de celui-ci, puis `npm run scenes:export`. **Gardez les noms des objets** : voir son README. Animation et interactions : `apps/web/src/scenes/Hub.tsx` | Page d'accueil                                                                                              |
| **Animation des salles**                         | `apps/web/src/scenes/RoomScene.tsx` (couloir puis rail de socle en socle, gabarit unique pour toutes les salles)                                                                                                                                                              | `/salle/<id>`                                                                                               |
| **API / serveur**                                | `apps/server/src/` : `routes/` → `controllers/` → `services/` (+ `models/`, `middlewares/`). Tests à côté de chaque fichier (`*.test.ts`)                                                                                                                                     | `/api/...`                                                                                                  |
| **Version terminal (curl)**                      | Module à part `apps/server/src/terminal/` (écrans : `services/ecrans.service.ts`). Moteur ASCII : `packages/core/src/ascii/`                                                                                                                                                  | `curl -sL <site>/` (mêmes chemins que le web)                                                               |
| **Serveur MCP (IA)**                             | Module à part `apps/server/src/mcp/` : guide complet dans [`apps/server/src/mcp/README.md`](apps/server/src/mcp/README.md)                                                                                                                                                    | `/mcp` (MCP Inspector, Claude, Cursor…)                                                                     |
| **Logique de jeu**                               | `packages/core/src/` (pur, sans DOM, **toujours testé**)                                                                                                                                                                                                                      | Partout                                                                                                     |
| **Défi EROOM**                                   | `apps/web/src/eroom/` et `apps/server/src/eroom/` : mesure gzip, session et paliers T0–T8 (activation après build de production)                                                                                                                                               | `/memoire` en production; détails dans [`docs/plan/05-defi-eroom.md`](docs/plan/05-defi-eroom.md)             |


### Format d'une œuvre

```jsonc
{
  "id": "jwst-2021", // kebab-case, unique — c'est aussi le nom du fichier 3D
  "salle": "espace", // doit correspondre au fichier
  "annee": 2021, // 2006 → 2046
  "titre": "Le télescope spatial James Webb",
  "statut": "reel", // "reel" | "futur" | "corrompu" (salle 0)
  "auteurs": "NASA, ESA et CSA",
  "resume": "3 lignes max (réutilisé par curl, le MCP, les cartes)",
  "description": "Texte de la fiche (~120 mots)",
  "pourquoi": "En quoi c'est une réussite",
  "quiz": [{ "q": "Question ?", "choix": ["A", "B", "C"], "bonne": 1 }],
  "carte": { "rarete": "legendaire", "impact": 9, "audace": 10, "eco": 5 },
  "alt": "Description du modèle 3D pour l'accessibilité",
  "aVerifier": true, // fait réel pas encore vérifié
}
```

---

## 🏗️ Architecture

```
packages/
  content/   Salles et œuvres (JSON validé par zod) : LA source unique du contenu
  core/      Logique pure et testée : hasard (crypto), roulette, moteur ASCII (curl)…
apps/
  server/    Hono : /api, version terminal (curl), sert le front en production
    src/app.ts        assemblage : dépendances → services → controllers → routes
    src/routes/       déclaration des routes de l'API (api.routes)
    src/controllers/  lecture de la requête, validation, réponse HTTP
    src/services/     logique métier (musée, sessions, roulette)
    src/models/       types et schémas zod des entrées
    src/middlewares/  lecture du corps JSON
    src/terminal/     MODULE À PART : version curl (routes, controllers, services,
                      models, middlewares), ne dépend que du service musée
  web/       Vite + React Three Fiber : index.html (arrivée + hub), salle.html (/salle/<id>)
infra/       Dockerfile, docker-compose, Caddyfile (HTTPS) pour le VPS
docs/plan/   Specs du sujet et des défis
```

Principes :

- **Le serveur décide** de tout ce qui est aléatoire (roulette). Le client ne fait qu'animer vers le résultat reçu.
- **Une URL = une vraie page** (`/`, `/salle/espace`…), avec des transitions animées entre les pages.
- **La 3D n'est jamais le seul accès à l'information** : fiches en HTML, portes accessibles au clavier (Tab + Entrée), flèches pour parcourir une salle, `prefers-reduced-motion` respecté.
- **Même adresse, deux clients** : un navigateur reçoit le musée 3D, `curl` reçoit la version texte (80 colonnes). Le middleware de détection n'est posé que sur les routes de pages, jamais sur `/api`.
- **Pas de `Math.random`** pour le jeu (Security Hotspot SonarCloud) : utiliser `Rng` de `@mas/core`.

---

## 🌿 Git : comment on travaille

```
feat/ma-tache ──PR──▶ develop ──PR──▶ main (= production)
```

1. Partez de `develop` à jour : `git switch develop && git pull`.
2. Créez une branche : `git switch -c feat/roulette-sons` (préfixes : `feat/`, `fix/`, `content/`, `3d/`, `docs/`, `test/`).
3. Faites de **petits commits fréquents** au format _Conventional Commits_ : `feat(roulette): ajoute le son de la bille`, `content(espace): ajoute Ingenuity`.
4. Poussez et ouvrez une **pull request vers `develop`**. La CI (lint, types, tests, build) doit être verte.
5. `main` est **protégée** : on n'y arrive que par une PR `develop → main`, quand on veut mettre en production.

> Défi Toyota : chaque commit compte (20 minimum dans la nuit). **Pas de squash** au merge.

---

## 🚢 Déploiement (VPS)

```bash
cp .env.example .env          # puis renseignez DOMAIN
docker compose -f infra/docker-compose.yml up -d --build
```

Caddy obtient le certificat HTTPS tout seul. Pensez à pointer le DNS du domaine vers le VPS.
