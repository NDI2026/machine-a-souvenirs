> ℹ️ **Le projet s'appelle désormais « Machine à Souvenirs »** (dépôt `machine-a-souvenirs`). Ces specs ont été écrites sous le nom de travail « Musée 2046 » : lisez l'un pour l'autre.

> 🧱 Les maquettes Blender (rotonde, salle, Fortuna) vivent dans le dépôt [`machine-a-souvenirs-blender`](https://github.com/NDI2026/machine-a-souvenirs-blender), cloné à côté de celui-ci.

# MUSÉE 2046 · « Faites vos jeux, le futur est en jeu »

> Plan d'attaque de la Nuit de l'Info 2026. Ce fichier sert d'index et regroupe les décisions communes.
> Un fichier détaille chaque défi :

| Fichier | Contenu |
|---|---|
| [00-sujet-principal-musee.md](00-sujet-principal-musee.md) | Le musée 3D, le hub et la roulette, les salles, le contenu, l'accessibilité |
| [01-defi-tps-toyota.md](01-defi-tps-toyota.md) | Développez façon TPS : SonarCloud, tests |
| [02-defi-curl-moi-ca.md](02-defi-curl-moi-ca.md) | curl-moi ça : la version terminal du musée |
| [03-defi-all-in-casino.md](03-defi-all-in-casino.md) | All in sur l'UX : casino, jetons, TCG, IA croupier |
| [04-defi-mcp-ia-qu-a-demander.md](04-defi-mcp-ia-qu-a-demander.md) | IA qu'à demander : le serveur MCP du musée |
| [05-defi-eroom.md](05-defi-eroom.md) | EROOM : les souvenirs qui s'effacent page après page |
| [06-salle-secrete-archives-corrompues.md](06-salle-secrete-archives-corrompues.md) | Salle 0 : mélange 3D, 2D et ASCII, événements insolites, bug de 2038 |

---

## 1. Le concept en une phrase

Le visiteur arrive dans une **rotonde 3D rétro-futuriste**. Une **roulette de casino géante** occupe le centre, entourée de **6 portes**, une par salle thématique. Il lance la roulette, ou choisit lui-même une porte, et visite les réussites de l'Humanité entre 2006 et 2046. Il gagne des **jetons « Chronos »** en apprenant, les mise sur des **machines thématiques** et collectionne les **cartes TCG** des inventions. Mais ses **souvenirs du futur s'effacent** : à chaque page, le musée perd en fidélité, de la 3D HD jusqu'à l'ASCII. Cet ASCII est exactement ce que voit `curl`.

## 2. Décisions déjà prises

| Sujet | Décision |
|---|---|
| Navigation | **Hybride** : hub avec roulette, ou clic direct sur une porte (accessibilité). Dans une salle, **rail caméra au scroll** le long des œuvres |
| Casino | **Intégré au musée**, sans mode séparé. La roulette sert à naviguer, les jetons récompensent l'apprentissage, les cartes représentent le contenu |
| EROOM | **« Souvenirs qui s'effacent »** : dégradation progressive avec des informations toujours lisibles. Le dernier palier ASCII **utilise le même moteur que curl** |
| Salles | **6 salles + 1 salle secrète** (la case **0 verte** de la roulette) |
| Stack | **TypeScript full-stack** : Vite + React Three Fiber, Hono (Node), SQLite, Vitest |
| Hébergement | **VPS** : Docker et Caddy (HTTPS automatique) |
| IA | **Azure AI Foundry** (modèle type GPT-4o-mini ou 4.1-mini), avec un **repli sans LLM** si ça ne marche pas |
| Équipe | 5 personnes ou plus, dont au moins une qui a déjà fait de la 3D |

## 3. Pourquoi tout tient dans **un seul** projet (la synergie)

Le principe : **une source de vérité** (le contenu et la logique de jeu), et **plusieurs façons de la présenter** au client (navigateur 3D, navigateur allégé, terminal, IA).

```mermaid
flowchart LR
  subgraph packages
    C[content<br/>salles, œuvres, cartes, quiz]
    K[core<br/>économie, RNG, roulette, slots,<br/>cartes, eroom, ascii]
  end
  subgraph apps/server [apps/server — Hono sur le VPS]
    D{détection client<br/>UA + Accept}
    API[/api/* JSON/]
    T[rendu terminal<br/>text/plain 80 col]
    H[HTML par palier EROOM]
    M[/mcp Streamable HTTP/]
    AI[IA Azure Foundry<br/>croupier Fortuna]
    DB[(SQLite)]
  end
  W[apps/web<br/>R3F 3D + paliers légers]
  C --> K --> API & T & H & M
  D -->|curl| T
  D -->|navigateur| H --> W
  W --> API
  M --> API
  API --> DB
  API --> AI
```

| Brique | Sert à |
|---|---|
| `packages/content` | Musée, curl, MCP, prompts IA, cartes TCG |
| `packages/core/ascii` | **curl** et palier ASCII d'**EROOM** (mêmes écrans) |
| `packages/core` économie et RNG | Web, curl (POST), MCP (tools d'action) : **le serveur fait foi**, l'état est identique partout |
| Tests de `core` | Couverture SonarCloud (**Toyota**) |
| Vote du public, livre d'or, derniers tirages | Une **interaction** curl visible sur le web (**curl**), un **tool d'action** (**MCP**), du **social casino** (**All in**) |

## 4. Arborescence du monorepo

```
musee-2046/
├─ .github/workflows/toyota.yml        # fichier d'appel Toyota (3 lignes, NE PAS MODIFIER)
├─ sonar-project.properties
├─ package.json / pnpm-workspace.yaml
├─ packages/
│  ├─ content/        # data/*.json + types + validation zod
│  └─ core/           # logique pure 100 % testable (aucun DOM, aucun I/O)
│     └─ src/{rng,economy,roulette,slots,cards,quiz,eroom}.ts + ascii/
├─ apps/
│  ├─ server/         # Hono + better-sqlite3 + MCP + IA
│  │  └─ src/{index.ts, middleware/, routes/{web,api,terminal}.ts, mcp/, ai/, db/}
│  └─ web/            # Vite multi-entrées : t0-hd, t3-lite3d, t5-svg, t6-html, t8-ascii
├─ infra/{Dockerfile, Caddyfile, docker-compose.yml}
└─ README.md          # incluant la section « Brancher le MCP »
```

## 5. Répartition des rôles (pour 5 ou 6 personnes)

| Rôle | Responsable de | Défis principalement servis |
|---|---|---|
| **A · 3D Hub** (la personne qui a fait de la 3D) | Rotonde, roulette 3D, portes, post-processing, direction artistique | Sujet, All in |
| **B · 3D Salles + paliers** | Gabarit de salle, rail au scroll, socles d'œuvres, paliers allégés (lite3D, SVG) | Sujet, EROOM |
| **C · Back + DevOps + Qualité (Andon)** | Hono, SQLite, API, session, VPS, CI Toyota, SonarCloud | Toyota, tous |
| **D · Terminal + ASCII** | `core/ascii`, routes curl, palier ASCII web, animation | curl, EROOM |
| **E · Casino + IA + MCP** | Machines, économie, TCG, Fortuna (Azure), serveur MCP | All in, MCP |
| **F · Contenu + design des cartes** (ou réparti) | 6 salles × 5 œuvres, fiches, quiz, visuels des cartes, textes | Sujet (le cœur !) |

> Règle d'or : **personne ne pousse directement sur `main`**. On travaille en petites branches et petites PR, et on merge souvent (voir Toyota).

## 6. Planning de la nuit (fin à **8 h 01**)

| Créneau | Objectif | Jalon vérifiable |
|---|---|---|
| **19 h – 20 h** | Repo public, monorepo, CI Toyota **verte**, VPS + Caddy + déploiement auto, squelette de chaque app | `curl https://domaine/` répond un texte, Quality Gate vert |
| **20 h – 23 h** | Hub 3D + roulette, gabarit de salle, contenu v1 (6 salles), API session/jetons, accueil curl + 3 écrans, MCP avec 3 tools en lecture | Démo bout à bout « roulette → salle → fiche » |
| **23 h – 2 h** | Machines par salle, TCG, Fortuna (Azure), paliers EROOM + jauge, POST curl (vote, roulette), tools MCP d'action | Les 5 défis sont « conformes au minimum » |
| **2 h – 5 h** | Polish visuel, sons, easter eggs, accessibilité, animation curl, sécurité MCP, tests | Aucune régression, couverture en hausse |
| **5 h – 6 h 30** | **Gel des fonctionnalités.** Bugs, README, vérifs sur 4G et sous Windows (`curl.exe`), Lighthouse, a11y | Checklist de chaque défi cochée |
| **6 h 30 – 8 h 01** | Rendus sur le site NDI (sujet + 5 défis), vidéo ou captures si demandées, dernier commit propre | Tout est soumis **avant 7 h 45** |

## 7. Risques principaux et parades

| Risque | Parade |
|---|---|
| La 3D est trop lourde ou instable | Modèles low-poly CC0 optimisés (`gltf-transform`), `PerformanceMonitor`, palier lite3D en secours |
| Azure ne marche pas | `ai/` derrière une interface `Oracle`, avec une implémentation `StaticOracle` (contenu pré-écrit). Le site ne casse jamais |
| curl bloqué par l'hébergeur | VPS sans proxy anti-bot (pas de Cloudflare « Bot Fight »), test depuis la 4G |
| Quality Gate rouge à 6 h | Vérifier le QG **à chaque PR** dès 19 h. Les PR rouges ne sont pas mergées |
| EROOM casse l'expérience de démo | Le budget laisse environ 5 pages en 3D. Le bouton « Restaurer mes souvenirs » ouvre une nouvelle session |
| Contenu faible (le jury du sujet veut « rêver ») | Une personne dédiée au contenu dès 19 h, avec les faits réels marqués « réel » et la fiction marquée « souvenir du futur » |
