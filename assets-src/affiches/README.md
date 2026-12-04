# Affiches des tableaux

`affiches.html` dessine en SVG les affiches Art déco des souvenirs du futur, des archives corrompues
(salle zéro) et des événements sans image libre (Minecraft, IA générative, Nuit de l'Info, mariage
pour tous, Rust). Ouvrez-le dans Chrome avec l'identifiant de l'œuvre après `#` :

    assets-src/affiches/affiches.html#centrale-fusion-2041

Chaque affiche fait 1600 × 1200. Faites une capture (DevTools → « Capture node screenshot » sur le
`<svg>`), convertissez-la en WebP, puis déposez-la dans `apps/web/public/oeuvres/<id>.webp`.

`ferris.png` : Ferris, par Karen Rustad Tölva (CC0), utilisé dans l'affiche Rust.
`trump.png` : portrait officiel de Donald Trump par Shealah Craighead (Maison-Blanche, domaine public),
passé en vert phosphore par l'affiche `nobel-de-la-discorde-2046`.
Les autres tableaux sont des photos libres listées dans `apps/web/public/oeuvres/CREDITS.md`.
