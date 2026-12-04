# MCP · La Machine à Souvenirs pour les agents IA

> Défi **« IA qu'à demander »** (Cyberg) : un serveur MCP branché sur le site du sujet national.
> Un assistant (Claude, ChatGPT, Copilot, Cursor, modèle local) doit pouvoir **utiliser le musée**
> pour répondre ou agir.

Statut : **proposition**, pas encore de code. Ce document fixe l'architecture, les 3 tools et le livrable.

---

## 1. Quel genre de MCP ?

**Un serveur MCP intégré au serveur du site, pas une démo à part.**

```
Assistant IA ──MCP (HTTP « streamable »)──▶ https://SITE/mcp ─┐
                                                              ├─ mêmes services que le site :
Navigateur ──HTTP──▶ https://SITE/ (3D)                       │  museeService, rouletteService,
curl ──────HTTP──▶ https://SITE/ (texte)                      │  Fortuna (quiz)
                                                              ┘  (@mas/content, @mas/core)
```

- **Où vit le code** : `MCP/` est un paquet du monorepo (`@mas/mcp`). Il exporte
  `creerServeurMcp(services)`, une fonction qui ne fait que décrire les tools. Le serveur Hono
  (`apps/server`) le **monte sur `/mcp`** avec les **mêmes instances** de services que le site 3D
  et la version curl. Un tirage fait par l'IA est donc un vrai tirage du musée.
- **Transport** :
  - **Streamable HTTP** sur `https://SITE/mcp`, en ligne sur Heroku, comme le site (bonus du défi) ;
  - **stdio** en secours pour le développement : `npm run mcp:stdio`, même `creerServeurMcp`.
- **SDK** : `@modelcontextprotocol/sdk` (TypeScript, comme le reste du projet), et zod
  (déjà utilisé) pour les schémas d'entrée et de sortie de chaque tool.

---

## 2. Trois tools originaux

Chaque tool exploite quelque chose que **seul notre musée** possède : des œuvres réelles, futures ou
corrompues ; Fortuna et son quiz ; la roulette.

### 🔎 `verifier_un_souvenir` · le musée comme détecteur d'intox _(lecture)_

> « Vérifie une affirmation sur une réussite de l'Humanité (2006-2046) auprès des archives du musée.
> Dit si c'est RÉEL, un SOUVENIR DU FUTUR (spéculation) ou une ARCHIVE CORROMPUE (fiction). »

- **Entrée** : `{ affirmation: string }`, par exemple « Trump a reçu le prix Nobel de la paix en 2046 ».
- **Ce qu'il fait** : il cherche les œuvres proches (titre, année, auteurs, résumé), puis renvoie
  leur **statut** (`reel`, `futur`, `corrompu`), le `pourquoi`, la source (`credit`) et
  le lien `https://SITE/salle/<id>?oeuvre=<id>`.
- **Pourquoi c'est original** : la salle zéro contient de **fausses archives assumées**. Le tool
  apprend à l'IA à **ne pas présenter une fiction comme un fait**. Le verdict est structuré
  (`statut: "corrompu"`), pas laissé à son interprétation.

### 🎰 `affronter_fortuna` · l'IA passe l'examen de la croupière _(action)_

> « Passe l'épreuve de Fortuna sur une œuvre : obtiens une question, puis réponds. Une bonne
> réponse lance la vraie roulette du musée et ouvre une salle. »

- **Étape 1** : `{ oeuvre?: string }` renvoie une question du quiz (les choix, **jamais la
  réponse**) et un `jeton` signé (HMAC) qui identifie la question.
- **Étape 2** : `{ jeton, reponse: "a" | "b" | "c" }` renvoie le verdict.
  - **Juste** : la **roulette du serveur** tourne (même physique et même hasard cryptographique que
    le site). Le tool renvoie la case, la salle tirée, son lien et la **carte** gagnée
    (rareté, impact, audace, éco).
  - **Fausse** : la bonne réponse et « ce qu'il fallait retenir ».
- **Pourquoi c'est original** : l'IA ne consulte pas le musée, elle **joue**. Elle peut le faire
  pour l'utilisateur (« fais-moi visiter au hasard ») ou contre lui (« qui de nous deux a la
  meilleure mémoire ? »). Elle ne peut pas tricher : la réponse n'est jamais dans le contexte,
  et le jeton empêche de rejouer la même question.

### 🕰️ `ma_vie_en_souvenirs` · la machine à remonter _votre_ temps _(lecture personnalisée)_

> « Donne l'année de naissance du visiteur (et, s'il le veut, ses centres d'intérêt) : la machine
> raconte sa vie à travers les réussites de l'Humanité, de 2006 à 2046, âge par âge. »

- **Entrée** : `{ naissance: number, interets?: ("planete" | "espace" | "mobilite" | "numerique"
| "societe" | "loisirs")[] }`. Aucune donnée personnelle conservée : rien n'est stocké.
- **Ce qu'il fait** : il range les œuvres du musée sur la vie du visiteur.
  - « Vous aviez 12 ans quand l'humanité a photographié son premier trou noir (2019, RÉEL). »
  - « Vous aurez 41 ans à l'ouverture de la première centrale à fusion (2041, SOUVENIR DU FUTUR). »
  - Pour chaque étape : l'âge, l'œuvre, son statut, et le **lien direct** vers sa salle
    (`https://SITE/salle/<id>?oeuvre=<id>`), pour continuer la visite en 3D ou dans curl.
  - Il termine par un **parcours de visite** : la salle qui revient le plus souvent dans sa vie.
- **Pourquoi c'est original** : le musée devient personnel. L'IA ne récite pas une liste, elle
  raconte « votre » frise ; les souvenirs du futur deviennent des promesses à votre âge.

> Tous les tools sont **pour le visiteur** : aucun compte, aucun jeton d'administration. L'IA
> lit le musée, joue à la roulette et guide la visite ; elle ne modifie jamais le catalogue.

---

## 3. Sécurité (bonus du défi)

| Risque                                     | Parade                                                                                                                           |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Entrées malformées ou énormes              | Schémas zod stricts sur chaque tool, limites de taille (déjà en place côté API)                                                  |
| Injection de prompt via le contenu renvoyé | Contenu des œuvres renvoyé en `structuredContent`, balisé comme données, jamais comme instructions ; descriptions de tools fixes |
| L'IA qui modifie le site                   | Aucun tool d'écriture au catalogue : la seule action est un lancer de roulette, borné comme sur le site                          |
| Triche ou abus de la roulette              | Réponse jamais exposée, jeton HMAC à usage unique, même limite de débit que les lancers                                          |
| Données personnelles                       | L'année de naissance sert au calcul et n'est jamais stockée ni journalisée                                                       |
| Fiction prise pour un fait                 | Statut `corrompu` explicite et `avertissement` dans la sortie de `verifier_un_souvenir`                                          |

---

## 4. Le livrable

Ce que le jury attend, et où le trouver :

| Attendu du défi                    | Notre livrable                                                                                                 |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Serveur MCP branché sur le site    | `https://SITE/mcp` : monté dans `apps/server`, mêmes services que le site                                      |
| ≥ 3 tools utiles, dont un qui agit | `verifier_un_souvenir` (lit), `affronter_fortuna` (agit : roulette), `ma_vie_en_souvenirs` (lit, personnalisé) |
| Noms et descriptions clairs        | En français, une phrase « quand m'appeler », schémas d'entrée et de sortie documentés                          |
| README pour brancher un client     | Ce fichier, section « Brancher » ci-dessous                                                                    |
| Bonus HTTP en ligne                | Streamable HTTP sur Heroku                                                                                     |
| Bonus sécurité                     | Section 3                                                                                                      |
| Bonus drôle                        | L'IA qui passe l'examen de Fortuna ; le détecteur d'archives corrompues ; votre vie racontée par le musée      |

### Arborescence prévue

```
MCP/
├── README.md               ← ce document (branchement, tools, sécurité, démo)
├── package.json            ← @mas/mcp
└── src/
    ├── serveur.ts          ← creerServeurMcp(services) : les 3 tools
    ├── tools/
    │   ├── verifier-un-souvenir.ts
    │   ├── affronter-fortuna.ts
    │   └── ma-vie-en-souvenirs.ts
    ├── stdio.ts            ← entrée locale (npm run mcp:stdio)
    └── serveur.test.ts     ← client MCP en mémoire : liste et appelle chaque tool
```

### Brancher un client (une fois en ligne)

```bash
# Claude Code
claude mcp add --transport http machine-a-souvenirs https://SITE/mcp

# Tester à la main
npx @modelcontextprotocol/inspector   # puis URL : https://SITE/mcp
```

Claude Desktop, Cursor, ChatGPT : ajouter un connecteur MCP distant avec l'URL `https://SITE/mcp`.
Aucune authentification : tous les tools sont ouverts aux visiteurs.

### Démo (2 minutes, pour l'effet « waouh »)

1. « Est-ce vrai que Trump a reçu le prix Nobel de la paix ? » : `verifier_un_souvenir` répond
   **ARCHIVE CORROMPUE · FICTION**, avec le lien vers la salle zéro.
2. « Fais-moi visiter le musée, mais mérite-le » : `affronter_fortuna`. L'IA répond, la roulette
   tourne sur le serveur et la salle s'ouvre. Le même tirage est visible avec
   `curl SITE/salle/<id>`.
3. « Je suis né en 2007, qu'est-ce que le musée raconte de ma vie ? » : `ma_vie_en_souvenirs`
   déroule la frise âge par âge, jusqu'aux souvenirs du futur, avec un lien par étape vers le site.

### Vérification avant rendu

- `npm test` : le test MCP liste les 3 tools et appelle chacun avec un client en mémoire.
- MCP Inspector sur l'URL de production.
- Une vraie conversation dans Claude Code ou Claude Desktop, enregistrée pour la démo.
