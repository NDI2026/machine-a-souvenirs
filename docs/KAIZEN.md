# Kaizen : journal d'amélioration continue

Un mini-PDCA (Plan, Do, Check, Act) par étape : on mesure, on nomme le problème, on agit, on vérifie.

## 4 déc. — PDCA : contenu réel des salles (feat/casino-v2)

- **Mesure** : 407 tests verts, couverture globale 97,3 %. Sur le code nouveau de la branche :
  181/181 lignes couvertes, 92/98 conditions.
- **Problème** : une passe des règles SonarJS sur le code nouveau relève trois défauts qui auraient
  coûté au Quality Gate : un `Math.random` (hotspot « PRNG faible ») dans le grésillement des écrans
  de la salle zéro, un `innerHTML` dans le générateur d'affiches, et une expression régulière à
  retour arrière (`/\s+\S*$/`, risque de ReDoS) dans le résumé des œuvres.
- **Action** : grésillement tiré d'un hasard déterministe (`hasard()`), affiche insérée via
  `DOMParser` + `replaceChildren`, coupe du résumé par `lastIndexOf`, avec un test pour le cas
  sans espace.
- **Résultat** : 0 défaut SonarJS sur le code nouveau, rendu des affiches identique au pixel près.

## 4 déc. — PDCA : couverture Sonar (refactor/amelioration-qualite-code)

- **Mesure** : SonarCloud sur `main` à 92,1 % (167 lignes et 79 conditions non couvertes), 0 bug,
  0 vulnérabilité, 0 code smell. Sur `develop`, l'arrivée d'EROOM faisait tomber la couverture
  locale à 89,4 % (`lite.ts` à 0 %, jauge à 28 %).
- **Problème** : le workflow Toyota n'accepte aucune exclusion. Les points d'entrée (`index.ts`,
  `main-*.tsx`), les configs Vite et les scripts de build étaient exclus de Vitest mais comptés par
  Sonar, donc à 0 %. Et deux scripts plantaient : `gltf-transform.mjs` n'avait jamais été commité.
- **Action** : un commit par zone. Tests de la page légère et de la jauge EROOM, du démarrage du
  serveur, des points d'entrée, des plugins Vite, des scripts (projet Vitest « scripts »), de la
  coquille Canvas des scènes ; exclusions retirées ; fichier manquant ajouté.
- **Résultat** : 786 tests, 99,9 % des lignes et 94,6 % des conditions en local. Estimation Sonar
  ≈ 96,4 %, limitée par `apps/server/scripts/verifier-curl.ps1` (61 lignes PowerShell, que Vitest
  ne peut pas exécuter).
