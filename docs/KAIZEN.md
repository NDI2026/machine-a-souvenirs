# KAIZEN · journal d'amélioration continue (défi Toyota TPS)

Un PDCA par étape marquante de la nuit : mesure, problème, action, résultat.

## PDCA #1 · sécurité D → A

- Mesure : premier scan Toyota, sécurité **D** (12 vulnérabilités, dont 1 critique), couverture 19 %.
- Problème : Dockerfile en root avec `COPY . .`, `npm ci` sans `--ignore-scripts`, pseudo écrit tel quel dans le navigateur.
- Action : image Docker en deux étapes sans root, scripts npm désactivés, suppression du pseudo (visite anonyme).
- Résultat : sécurité **A**, plus aucune vulnérabilité ouverte (hors fichier d'appel Toyota, accepté sur consigne).
