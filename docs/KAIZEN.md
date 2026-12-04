# KAIZEN · journal d'amélioration continue (défi Toyota TPS)

Un PDCA par étape marquante de la nuit : mesure, problème, action, résultat.

## PDCA #1 · sécurité D → A

- Mesure : premier scan Toyota, sécurité **D** (12 vulnérabilités, dont 1 critique), couverture 19 %.
- Problème : Dockerfile en root avec `COPY . .`, `npm ci` sans `--ignore-scripts`, pseudo écrit tel quel dans le navigateur.
- Action : image Docker en deux étapes sans root, scripts npm désactivés, suppression du pseudo (visite anonyme).
- Résultat : sécurité **A**, plus aucune vulnérabilité ouverte (hors fichier d'appel Toyota, accepté sur consigne).

## PDCA #2 · couverture 47 % → 91 %

- Mesure : couverture 47 %, dont 706 puis 1 700 lignes Python Blender à 0 %.
- Problème : les scripts Blender pilotent Blender et ne se testent pas sans lui ; chaque retouche 3D bloquait le Quality Gate.
- Action : tests du site (Hub, salle zéro, intro) et atelier Blender sorti dans son propre dépôt, historique conservé.
- Résultat : couverture **91 %**, qualité 60/60.

## PDCA #3 · Heijunka et fusions de branches

- Mesure : Heijunka 9,88 puis 9,04.
- Problème : une branche fusionnée apporte ses commits à leur heure d'origine : 57 commits sont tombés dans la même heure.
- Action : petites PR fusionnées au fil de l'eau plutôt qu'en fin de cycle ; commits réguliers chaque heure.
- Résultat : leçon retenue pour la prochaine nuit : fusionner tôt et souvent.
