# Défi 1 · Développez façon TPS (Toyota TMMF)

> **Ce qui est noté :** la *discipline de production*. Quality Gate vert, tests, couverture, régularité des commits et trajectoire kaizen. **Ce n'est pas le nombre de fonctionnalités.**
> Leaderboard mis à jour toutes les 15 min : https://haingue.github.io/nuitdelinfo2026/
> Repo de référence (template et instructions) : https://github.com/Haingue/nuitdelinfo2026

## 1. Exigences, à cocher dès la première heure

| # | Exigence | Comment on la remplit |
|---|---|---|
| 1 | Dépôt GitHub **public**, actif de l'inscription à la clôture | Le repo `musee-2046` est créé par **C** (propriétaire) à 19 h |
| 2 | **Fichier d'appel du workflow Toyota** strictement conforme (3 lignes, non modifiable) | Le **copier tel quel** depuis le README du repo Haingue, dans `.github/workflows/`. **On n'y touche plus jamais** (protégé via CODEOWNERS) |
| 3 | Branche `main` **protégée**, merge bloqué si le Quality Gate est rouge | Settings → Branches → règle sur `main` : *Require a pull request*, *Require status checks* (le check SonarCloud), *Do not allow bypassing* |
| 4 | Token SonarCloud de l'équipe, créé **par le propriétaire du dépôt**, dans le secret `SONAR_TOKEN` | C crée le token sur sonarcloud.io → GitHub → Settings → Secrets → Actions → `SONAR_TOKEN` |
| 5 | **Empreinte d'identité** (générée à l'inscription) présente dans le fichier d'appel | À coller dans le fichier d'appel lors de sa création, selon le template |
| 6 | **≥ 20 commits** pendant la nuit | Petites PR : on vise **60 commits ou plus**, répartis régulièrement |
| 7 | Tests avec **rapport de couverture** (LCOV/Vitest) | Vitest + `@vitest/coverage-v8`, reporter `lcov`, rapport fusionné à la racine |

> ⚠️ **Première action de C à 19 h :** lire *entièrement* le README du repo Haingue. Il dit quelle commande de test le workflow lance (`npm test` ? un script précis ?), où il attend le `lcov.info`, et quelle version de Node il utilise. **On adapte notre projet au workflow, jamais l'inverse.** Je ne connais pas le contenu exact du template : ne rien inventer, copier.

## 2. Mise en place technique

### Tests et couverture (monorepo pnpm)

`vitest.workspace.ts` à la racine, puis une config de couverture commune :

```ts
// vitest.config.ts (racine)
import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      reportsDirectory: "coverage",
      include: ["packages/*/src/**", "apps/server/src/**", "apps/web/src/logic/**"],
      exclude: ["**/*.test.ts", "**/types.ts"],
    },
  },
});
```

`package.json` à la racine : `"test": "vitest run --coverage"`, pour produire `coverage/lcov.info`.

### `sonar-project.properties`

```properties
sonar.sources=packages,apps
sonar.tests=packages,apps
sonar.test.inclusions=**/*.test.ts,**/*.test.tsx
sonar.exclusions=**/node_modules/**,**/dist/**,**/*.glb,**/*.hdr,**/public/**,**/data/ascii/**
sonar.javascript.lcov.reportPaths=coverage/lcov.info
# Composants de rendu 3D pur (shaders, scènes R3F) : non testables unitairement, exclus de la COUVERTURE seulement (ils restent analysés)
sonar.coverage.exclusions=apps/web/src/scenes/**,apps/web/src/shaders/**,**/main.tsx
```

> Les exclusions de couverture doivent être **justifiées** (dans le README et `KAIZEN.md`). On ne s'en sert pas pour masquer de la logique : toute la logique vit dans `packages/core` et elle est testée.

## 3. Architecture pensée pour la couverture

Le principe : **logique pure séparée de l'affichage**. C'est la meilleure façon d'avoir un Quality Gate vert sans s'épuiser.

| Couche | Comment on la teste | Cible de couverture |
|---|---|---|
| `packages/core` (économie, RNG, roulette, slots, cartes, quiz, eroom, ascii) | Tests unitaires Vitest. Le RNG est injectable, donc les tests sont déterministes | **≥ 90 %** |
| `packages/content` | Le schéma zod valide **tout** le contenu, plus l'unicité des ids et la présence de chaque fichier ASCII | 100 % |
| `apps/server` routes | `app.request("/api/roulette", {...})` de Hono, **sans réseau**, avec SQLite `:memory:` | ≥ 80 % |
| Rendu terminal | **Snapshots** + test « toutes les lignes ≤ 80 colonnes » sur chaque écran | ≥ 90 % |
| MCP | Client MCP en mémoire (`InMemoryTransport.createLinkedPair()` du SDK) qui appelle chaque tool | ≥ 80 % |
| EROOM | **Test de propriété** (`fast-check`) : pour toute suite aléatoire de navigation, chaque page ≤ 2/3 de la précédente ou ≤ seuil | 100 % |
| Composants React 3D | Exclus de la couverture (justifié), mais analysés pour les bugs et les code smells | — |

Exemple de test qui sert à la fois Toyota, curl et EROOM :

```ts
it.each(ALL_TERMINAL_ROUTES)("%s tient en 80 colonnes", async (route) => {
  const res = await app.request(route, { headers: { "user-agent": "curl/8.5.0" } });
  const lines = stripAnsi(await res.text()).split("\n");
  for (const l of lines) expect(stringWidth(l)).toBeLessThanOrEqual(80);
});
```

## 4. Pièges SonarCloud à éviter dès le départ

| Règle Sonar | Piège dans notre projet | Parade |
|---|---|---|
| **Security Hotspot** : PRNG faible (`Math.random`) | Casino, roulette, slots | `crypto.randomInt()` côté serveur, via `core/rng.ts` qui prend une source injectable |
| Identifiants en dur | Clé Azure, token MCP | `.env` (ignoré par git) + `.env.example` ; **jamais** de clé dans le code |
| Injection SQL | Livre d'or, votes | `better-sqlite3` avec requêtes préparées uniquement |
| XSS (`dangerouslySetInnerHTML`) | Affichage du livre d'or ou de l'ASCII | Rendu texte React (échappé automatiquement), ASCII dans `<pre>{texte}</pre>` |
| ReDoS (regex complexes) | Détection du User-Agent curl | Regex simple et ancrée `^(curl|wget)\/` |
| Complexité cognitive > 15 | Logique des machines | Petites fonctions pures, une par mécanique |
| Duplication > 3 % | Paliers EROOM, salles | Un **gabarit unique** paramétré, pas de copier-coller de salle |
| Dépendances vulnérables | npm | `pnpm audit` en CI, Dependabot activé |

Les hotspots doivent être **revus** (marqués *Safe*, avec justification) dans SonarCloud, sinon le QG peut rester orange ou rouge.

## 5. La philosophie TPS appliquée à la nuit (à raconter au jury)

| Concept Toyota | Chez nous |
|---|---|
| **Jidoka** (arrêt de la ligne au défaut) | Quality Gate bloquant sur `main`. Un QG rouge arrête les merges, et on répare avant de continuer |
| **Andon** (le cordon d'alerte) | Un canal « 🚨 andon » sur Discord : quiconque voit un QG rouge tire le cordon, et C coordonne la réparation |
| **Poka-yoke** (anti-erreur) | `husky` + `lint-staged` : ESLint, Prettier et tests liés au commit **avant** chaque commit. Typage strict `strict: true` |
| **Kaizen** (amélioration continue) | `docs/KAIZEN.md` : un mini-PDCA par heure (mesure, problème, action, résultat). La courbe de couverture et du nombre d'issues doit progresser |
| **Heijunka** (lissage) | Des commits réguliers toute la nuit (pas de « big bang » à 7 h). Objectif : au moins 1 merge toutes les 20-30 min |
| **5S** | Arborescence claire, conventions de nommage, README à jour, pas de code mort |
| **Genchi genbutsu** (aller voir sur le terrain) | On teste en prod sur le VPS, avec le vrai `curl` depuis la 4G |

### Modèle d'entrée de `docs/KAIZEN.md`

```md
## 23h00 — PDCA #4
- Mesure : couverture 71 %, 3 code smells, QG ✅
- Problème : la logique des slots est dans le composant React → non testée
- Action : extraction dans core/slots.ts + 12 tests
- Résultat (23h40) : couverture 78 %, 0 code smell
```

## 6. Workflow Git de l'équipe

1. `main` est protégée. Chacun travaille sur `feat/xxx`, `fix/xxx` ou `test/xxx`.
2. **Conventional Commits** (`feat(roulette): …`, `test(core): …`, `fix(curl): …`).
3. PR petite (moins de 300 lignes), CI verte, puis merge **sans squash** (merge commit ou rebase), pour que **chaque commit compte** dans l'historique (20 minimum). À vérifier : comment le leaderboard compte les commits (uniquement sur `main` ?).
4. Une PR rouge ne bloque pas les autres : on la corrige dans sa branche.
5. Le déploiement sur le VPS se déclenche au push sur `main` (GitHub Action séparée, qui ne touche **pas** au fichier Toyota) : ce qui est sur `main` est en prod.

## 7. Planning qualité

| Heure | Action |
|---|---|
| 19 h 00 | Repo public, fichier Toyota, `SONAR_TOKEN`, protection de `main`, **premier test trivial**, QG vert |
| 19 h 30 | Vérifier sur le leaderboard que l'équipe apparaît |
| Toutes les heures | Entrée PDCA dans `KAIZEN.md`, coup d'œil au dashboard SonarCloud |
| 5 h 00 | Chasse aux code smells et aux hotspots restants |
| 7 h 30 | Dernier contrôle : QG vert, couverture finale, ≥ 20 commits sur la nuit |

## 8. Checklist de rendu

- [ ] Repo public, fichier d'appel conforme et intact
- [ ] `main` protégée avec le check SonarCloud requis
- [ ] `SONAR_TOKEN` créé par le propriétaire
- [ ] Empreinte d'identité présente
- [ ] ≥ 20 commits (objectif 60+)
- [ ] `coverage/lcov.info` produit et lu par Sonar
- [ ] QG vert au moment de la clôture
- [ ] `docs/KAIZEN.md` rempli
