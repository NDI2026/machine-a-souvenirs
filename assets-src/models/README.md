# Modèles sources (Blender)

> Ce dossier ne contient que les statuettes des œuvres. La rotonde, la salle et Fortuna sont dans [`machine-a-souvenirs-blender`](https://github.com/NDI2026/machine-a-souvenirs-blender).

1. Exportez depuis Blender en **glTF binaire (.glb)** dans ce dossier.
2. Nommez le fichier **exactement comme l'id de l'œuvre** : `jwst-2021.glb`, `fusion-nif-2022.glb`…
   (les ids sont dans `packages/content/data/oeuvres/<salle>.json`).
3. Lancez `npm run models:optimize` → le fichier optimisé arrive dans `apps/web/public/models/`.
4. Rechargez la salle : votre modèle remplace la forme provisoire sur le socle.

## Conventions d'export

- **Y vers le haut** (option par défaut de l'export glTF de Blender), 1 unité ≈ 1 mètre.
- Objet **centré** à l'origine et **posé sur le sol** (la base à Y = 0). La taille est ajustée automatiquement sur le socle.
- **≤ 5 000 triangles** par œuvre, textures **≤ 1024 px**, matériaux PBR (Principled BSDF).
- Appliquez les transformations (Ctrl+A → All Transforms) avant l'export.
- Objectif : **≤ 300 Ko** par fichier après optimisation.
- Modèles téléchargés : uniquement **CC0** (Poly Pizza, Kenney, Quaternius) → notez la source dans `CREDITS.md`.
