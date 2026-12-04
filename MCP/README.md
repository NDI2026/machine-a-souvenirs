# MCP · La Machine à Souvenirs pour les agents IA

> Défi **« IA qu'à demander »** (Cyberg) : un serveur MCP branché sur le site du sujet national.
> Un assistant (Claude, ChatGPT, Copilot, Cursor, modèle local) doit pouvoir **utiliser le musée**
> pour répondre ou agir.

Statut : **livré**. Les 3 tools tournent sur `/mcp` du serveur du site, testés (24 tests).

---

## 1. Quel genre de MCP ?

**Un serveur MCP intégré au serveur du site, pas une démo à part.**

```
Assistant IA ──MCP (HTTP « streamable »)──▶ https://SITE/mcp ─┐
                                                              ├─ mêmes services que le site :
Navigateur ──HTTP──▶ https://SITE/ (3D)                       │  museeService, roulette de
curl ──────HTTP──▶ https://SITE/ (texte)                      │  @mas/core, quiz des œuvres
                                                              ┘  (@mas/content)
```

- **Où vit le code** : `MCP/` est un paquet du monorepo (`@mas/mcp`). Il exporte
  `creerMachineMcp(deps)`, qui décrit les tools. Le serveur Hono (`apps/server`) le **monte sur
  `/mcp`** (`apps/server/src/routes/mcp.routes.ts`) avec les **mêmes instances** que le site 3D
  et la version curl : même contenu, même hasard cryptographique pour la roulette.
- **Transport** :
  - **Streamable HTTP sans session** sur `https://SITE/mcp`, en ligne sur Heroku comme le site
    (bonus du défi). Un `McpServer` par requête ; l'état de Fortuna (jetons déjà joués, débit
    de la roulette) est partagé entre les requêtes ;
  - **stdio** pour le développement et les clients locaux : `npm run mcp:stdio`.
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
- **Ce qu'il fait** : il classe les œuvres par pertinence (titre ×3, auteurs ×2, textes ×1,
  bonus si l'année concorde) et renvoie :
  - `verdict` : `reel`, `futur`, `corrompu`, ou `inconnu` si rien ne correspond vraiment (le musée
    ne conclut pas à la place de l'IA) ;
  - `preuve` : l'œuvre, son résumé, son `pourquoi` et son lien `https://SITE/salle/<id>?oeuvre=<id>` ;
  - `annee_contestee` si l'affirmation se trompe d'année (« Ingenuity en 2020 » → archives : 2021) ;
  - `autres_pistes` : jusqu'à 3 œuvres qui partagent un mot de leur titre avec l'affirmation.
- **Pourquoi c'est original** : la salle zéro contient de **fausses archives assumées**. Le tool
  apprend à l'IA à **ne pas présenter une fiction comme un fait**. Le verdict est structuré
  (`statut: "corrompu"`), pas laissé à son interprétation.

### 🎰 `affronter_fortuna` · l'IA passe l'examen de la croupière _(action)_

> « Passe l'épreuve de Fortuna sur une œuvre : obtiens une question, puis réponds. Une bonne
> réponse lance la vraie roulette du musée et ouvre une salle. »

- **Étape 1** : `{ oeuvre?: string }` (id ou titre ; vide = au hasard) renvoie une des 111
  questions du quiz (les choix, **jamais la réponse**) et un `jeton` signé (HMAC-SHA256),
  valable 10 minutes et une seule fois.
- **Étape 2** : `{ jeton, reponse }` (une lettre, un numéro ou le texte du choix) renvoie le verdict.
  - **Juste** : la **roulette du serveur** tire une case sur les 37 (même roue, même hasard
    cryptographique que le site). Le tool renvoie la case, sa couleur, la salle tirée et son lien,
    la **carte** gagnée (rareté, impact, audace, éco) et une œuvre à découvrir dans cette salle.
  - **Fausse** : la bonne réponse, « ce qu'il fallait retenir » et une **nouvelle question**.
  - Une réponse illisible, ou un lancer refusé faute de débit (30 par minute), ne consomme pas
    le jeton.
- **Pourquoi c'est original** : l'IA ne consulte pas le musée, elle **joue**. Elle peut le faire
  pour l'utilisateur (« fais-moi visiter au hasard ») ou contre lui (« qui de nous deux a la
  meilleure mémoire ? »). Elle ne peut pas tricher : la réponse n'est jamais dans le contexte,
  et le jeton empêche de rejouer la même question.

### 🕰️ `ma_vie_en_souvenirs` · la machine à remonter _votre_ temps _(lecture personnalisée)_

> « Donne l'année de naissance du visiteur (et, s'il le veut, ses centres d'intérêt) : la machine
> raconte sa vie à travers les réussites de l'Humanité, de 2006 à 2046, âge par âge. »

- **Entrée** : `{ naissance: number, interets?: ("planete" | "espace" | "mobilite" | "numerique"
| "societe" | "loisirs")[] }`. Aucune donnée personnelle conservée : rien n'est stocké.
- **Ce qu'il fait** : il range les œuvres du musée sur la vie du visiteur (né en 2007, par exemple).
  - « 2019 · Vous aviez 12 ans : La première image d'un trou noir (2019). »
  - « 2041 · Vous aurez 34 ans : La première centrale à fusion (2041, souvenir du futur). »
  - Les fictions de la salle secrète n'entrent jamais dans une vie.
  - Pour chaque étape : l'âge, l'œuvre, son statut, et le **lien direct** vers sa salle
    (`https://SITE/salle/<id>?oeuvre=<id>`), pour continuer la visite en 3D ou dans curl.
  - Il termine par un **parcours de visite** : la salle qui revient le plus souvent dans sa vie.
- **Pourquoi c'est original** : le musée devient personnel. L'IA ne récite pas une liste, elle
  raconte « votre » frise ; les souvenirs du futur deviennent des promesses à votre âge.

> Tous les tools sont **pour le visiteur** : aucun compte, aucun jeton d'administration. L'IA
> lit le musée, joue à la roulette et guide la visite ; elle ne modifie jamais le catalogue.

---

## 3. Sécurité (bonus du défi)

| Risque                                     | Parade                                                                                                                     |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Entrées malformées ou énormes              | Schémas zod stricts sur chaque tool (longueurs, bornes, listes fermées), corps HTTP limité à 64 Kio (413)                  |
| Injection de prompt via le contenu renvoyé | Contenu fixe du musée, renvoyé aussi en `structuredContent` ; les `instructions` du serveur disent que ce sont des données |
| L'IA qui modifie le site                   | Aucun tool d'écriture au catalogue : la seule action est un lancer de roulette, borné comme sur le site                    |
| Triche ou abus de la roulette              | Réponse jamais exposée, jeton HMAC (MCP_SECRET) qui expire et ne sert qu'une fois, 30 lancers par minute                   |
| Données personnelles                       | L'année de naissance sert au calcul et n'est jamais stockée ni journalisée                                                 |
| Fiction prise pour un fait                 | Verdict `corrompu` ou `futur` explicite, avec une `explication` qui dit de ne pas le présenter comme un fait               |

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

### Arborescence

```
MCP/
├── README.md                     ← ce document
├── package.json                  ← @mas/mcp (SDK officiel @modelcontextprotocol/sdk, zod)
└── src/
    ├── index.ts                  ← creerMachineMcp(deps) : un McpServer avec les 3 tools
    ├── tools/
    │   ├── verifier-un-souvenir.ts
    │   ├── affronter-fortuna.ts
    │   └── ma-vie-en-souvenirs.ts
    ├── jeton.ts                  ← jetons signés de Fortuna, limite de lancers
    ├── musee.ts, contexte.ts     ← lecture du musée, liens du site, format des réponses
    ├── stdio.ts                  ← entrée locale (npm run mcp:stdio)
    └── mcp.test.ts               ← un vrai client MCP en mémoire appelle chaque tool
apps/server/src/routes/
├── mcp.routes.ts                 ← POST /mcp (HTTP « streamable »)
└── mcp.routes.test.ts            ← JSON-RPC de bout en bout sur l'application
```

### Brancher un client

```bash
# Claude Code (site en ligne, ou http://localhost:3000/mcp avec npm run dev)
claude mcp add --transport http machine-a-souvenirs https://SITE/mcp

# Inspecteur officiel
npx @modelcontextprotocol/inspector   # transport « Streamable HTTP », URL : https://SITE/mcp

# À la main, en JSON-RPC
curl -s https://SITE/mcp \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"verifier_un_souvenir","arguments":{"affirmation":"Trump a reçu le Nobel de la paix"}}}'
```

Claude Desktop, Cursor, ChatGPT : ajouter un connecteur MCP distant avec l'URL `https://SITE/mcp`.
Aucune authentification : tous les tools sont ouverts aux visiteurs.

Client local sans HTTP (stdio), par exemple dans la configuration de Claude Desktop :

```json
{
  "mcpServers": {
    "machine-a-souvenirs": {
      "command": "npm",
      "args": ["run", "-s", "mcp:stdio", "--prefix", "/chemin/vers/machine-a-souvenirs"],
      "env": { "PUBLIC_URL": "https://SITE" }
    }
  }
}
```

Variables du serveur : `PUBLIC_URL` (adresse des liens renvoyés), `MCP_SECRET` (signe les jetons
de Fortuna ; sans elle, un secret aléatoire est tiré à chaque démarrage).

### Démo (2 minutes, pour l'effet « waouh »)

1. « Est-ce vrai que Trump a reçu le prix Nobel de la paix ? » : `verifier_un_souvenir` répond
   **ARCHIVE CORROMPUE · FICTION**, avec le lien vers la salle zéro.
2. « Fais-moi visiter le musée, mais mérite-le » : `affronter_fortuna` pose la question, le
   visiteur répond, la roulette tourne sur le serveur et donne le lien de la salle tirée, à
   ouvrir en 3D dans le navigateur ou avec `curl -sL`.
3. « Je suis né en 2007, qu'est-ce que le musée raconte de ma vie ? » : `ma_vie_en_souvenirs`
   déroule la frise âge par âge, jusqu'aux souvenirs du futur, avec un lien par étape vers le site.

### Vérification avant rendu

- `npm test` : `MCP/src/mcp.test.ts` (18 tests, client MCP en mémoire) et
  `apps/server/src/routes/mcp.routes.test.ts` (6 tests, JSON-RPC sur l'application).
- MCP Inspector sur l'URL de production.
- Une vraie conversation dans Claude Code ou Claude Desktop, enregistrée pour la démo.
