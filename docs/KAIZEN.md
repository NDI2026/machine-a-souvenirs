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
