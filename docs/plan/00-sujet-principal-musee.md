# Sujet principal · Le musée des réussites de l'Humanité (2006 → 2046)

> « Imaginer, concevoir et donner vie à votre musée ; un musée ouvert à toutes et tous, accessible au plus grand nombre, pour transmettre, inspirer […]. Faites-nous rêver ! »

Ce qu'il faut retenir du sujet :
1. **Musée** des réussites de l'Humanité **entre 2006 et 2046** (on vient du futur).
2. Format libre : visites guidées, salles thématiques, collections insolites, expositions permanentes ou éphémères.
3. **« Vos souvenirs du futur commencent déjà à s'effacer »**. C'est notre fil narratif (EROOM).
4. **Accessible au plus grand nombre**. C'est un critère implicite fort : la 3D ne doit **jamais** être le seul accès à l'information.
5. « Faites-nous rêver » : le visuel doit claquer.

---

## 1. L'expérience visiteur, étape par étape

1. **Arrivée** (`/`) : écran noir, glitch temporel, texte « Vous revenez de 2046… vos souvenirs s'effacent déjà ». On choisit un **pseudo** (facultatif) et on reçoit **100 Chronos** (les jetons). Bouton « Entrer ».
2. **Le hub (la rotonde)** : la caméra descend dans une rotonde art déco rétro-futuriste (sol de marbre sombre et réfléchissant, néons dorés). Au centre, la **roulette géante** est encastrée dans le sol. Autour, **6 portes monumentales**, chacune éclairée de la couleur de sa salle.
3. **Deux façons d'aller dans une salle** (navigation hybride) :
   - **« Faites vos jeux »** : on mise (ou non) des Chronos sur une salle. La bille tourne et la salle tirée s'ouvre. Si on a misé sur la bonne salle, on gagne un bonus.
   - **Clic direct sur une porte**, ou Tab + Entrée : on y va gratuitement. **Personne n'est obligé de jouer**, c'est important pour l'accessibilité et pour le jury du sujet.
   - **Case 0 verte** : la **salle secrète « 2046 »** (téléporteur, Hall of Fame « nous qui gagnons la NDI »). On ne l'atteint *que* par la roulette, ou par un easter egg.
4. **Dans une salle** : un **rail caméra au scroll** glisse d'œuvre en œuvre (5 à 6 socles). À chaque arrêt, un **panneau HTML** (pas un rendu WebGL) affiche la fiche : titre, année, auteurs, « pourquoi c'est une réussite », badge **RÉEL** ou **SOUVENIR DU FUTUR**. Le visiteur gagne des Chronos en lisant et au mini-quiz.
5. **La machine de la salle**, au bout du rail : un jeu de casino thématique qui fait gagner les **cartes TCG** des œuvres de la salle (voir [03-defi-all-in-casino.md](03-defi-all-in-casino.md)).
6. **Retour au hub** par la porte, puis la roulette à nouveau… À chaque page, le musée « s'efface » d'un cran (voir [05-defi-eroom.md](05-defi-eroom.md)). Une jauge « Mémoire » est visible partout.
7. **Vitrine personnelle** (`/collection`) : album de cartes, progression par salle, succès.
8. **Expositions éphémères** (`/visite/:code`) : parcours guidés générés par l'IA via le MCP (voir [04](04-defi-mcp-ia-qu-a-demander.md)). On répond ainsi à « visites guidées, expositions éphémères » du sujet.

---

## 2. Les salles (6 + 1 secrète)

Fusion des 8 thèmes du tableau. Couleur = couleur de la case sur la roulette.

| # | id | Salle | Thèmes du tableau | Couleur | Machine (All in) |
|---|---|---|---|---|---|
| 1 | `planete` | **Planète & Énergie** | Écologie (fonds marins, fusion nucléaire) | émeraude | Machine à sous « Fusion Jackpot » |
| 2 | `espace` | **Espace** | Espace, Mars | violet | « Plus haut / Plus bas » chronologique |
| 3 | `mobilite` | **Mobilité** | Voiture (clin d'œil Toyota), transports | orange | Plinko / planche de Galton |
| 4 | `numerique` | **Numérique & IA** | Informatique, Rust, IA | cyan | **« Vrai ou Bluff »** contre l'IA croupier |
| 5 | `societe` | **Société & Droits** | Histoire, droits des femmes | rouge | Cartes à retourner (memory) |
| 6 | `loisirs` | **Sport & Loisirs** | Sport (escalade, ski), Loisir (jeux vidéo, photo, art) | jaune | Roue de la fortune / tickets à gratter |
| 0 | `zero` | **Archives Corrompues** (détail dans [06](06-salle-secrete-archives-corrompues.md)) | Futur (téléporteur, « nous qui gagnons la NDI »), événements insolites | vert | Jackpot Maudit |

### Pistes de contenu (à compléter et **vérifier** par la personne en charge du contenu)

Règle : chaque salle contient environ **3 réussites réelles (2006-2026)** et environ **2 « souvenirs du futur » (2027-2046)**, clairement étiquetées. C'est honnête, pédagogique et ça colle au récit.

| Salle | Réel (2006-2026) | Souvenir du futur (fiction) |
|---|---|---|
| Planète | Accord de Paris (2015), ignition de fusion au NIF (déc. 2022), traité sur la haute mer (2023) | Récifs coralliens régénérés (2035), première centrale à fusion commerciale (2041) |
| Espace | Curiosity se pose sur Mars (2012), atterrissage d'un 1er étage orbital (2015), JWST (2021), Ingenuity, 1er vol motorisé sur une autre planète (2021) | Premiers humains sur Mars (2039), serre martienne autonome (2044) |
| Mobilité | Berline à hydrogène de série (2014), essor du vélo à assistance électrique en ville, train à hydrogène en service (2018) | Réseau de recharge solaire des routes (2032), le « téléporteur » d'objets (2046, cf. salle 0) |
| Numérique & IA | Smartphone tactile grand public (2007), AlexNet (2012), Rust 1.0 (2015), AlphaGo (2016), AlphaFold 2 (2020), IA générative grand public (2022) | IA médicale de diagnostic universel (2031), Internet décentralisé citoyen (2038) |
| Société | Mariage pour tous en France (2013), #MeToo (2017), IVG inscrite dans la Constitution (2024), 1re Nuit de l'Info (2007) | Parité réelle dans les métiers du numérique (2040) |
| Loisirs | Escalade aux JO (2021), breaking aux JO de Paris (2024), réalité augmentée grand public (2016), photographie computationnelle | Ski sur neige 100 % recyclée (2036), musée holographique accessible à toutes et tous (2045) |
| Salle 0 | — | Téléporteur (2046), « L'équipe [NOM] remporte la NDI » (Hall of Fame), **notre propre site exposé comme pièce de musée** (mise en abyme) |

### Format d'une œuvre (aujourd'hui : `packages/content/data/salle.json`, voir le README)

```jsonc
{
  "id": "fusion-nif-2022",
  "salle": "planete",
  "annee": 2022,
  "titre": "Première ignition de fusion",
  "statut": "reel",                // "reel" | "futur"
  "auteurs": "Lawrence Livermore National Laboratory",
  "resume": "3 lignes max (réutilisées en curl et par le MCP)",
  "description": "Texte long de la fiche (≈ 120 mots)",
  "pourquoi": "En quoi c'est une réussite pour l'Humanité",
  "quiz": [{ "q": "…", "choix": ["…","…","…"], "bonne": 1 }],
  "carte": { "rarete": "epique", "impact": 9, "audace": 8, "eco": 10 },
  "ascii": "fusion.txt",           // illustration ASCII ≤ 40 col (curl + palier ASCII)
  "modele": "fusion.glb",          // modèle 3D du socle
  "alt": "Description textuelle du modèle 3D (accessibilité)"
}
```

Le contenu est validé par un schéma **zod** au build et testé en CI. Le jury lit donc toujours un contenu valide.

---

## 3. Implémentation 3D (React Three Fiber)

### Librairies
- `three`, `@react-three/fiber`, `@react-three/drei` (Environment, MeshReflectorMaterial, Float, Text, ScrollControls, useGLTF, PerformanceMonitor, Html)
- `@react-three/postprocessing` (Bloom, Vignette, ChromaticAberration léger pour le « glitch temporel »)
- `gsap` (ou `maath/easing`) pour les transitions de caméra
- Modèles : **CC0** (Poly Pizza, Kenney, Quaternius) ou low-poly maison dans Blender, **compressés** : `npx @gltf-transform/cli optimize in.glb out.glb --compress draco --texture-compress webp`

### Le hub
- **Rotonde** : un cylindre ouvert, 6 arches (instancing), une coupole avec un léger dégradé ; sol `MeshReflectorMaterial` (marbre sombre, blur) ; colonnes dorées émissives et Bloom sélectif.
- **Roulette** : un groupe 3D avec 7 cases (6 salles + 0), plateau qui tourne, bille animée sur une spirale qui ralentit (pas besoin de moteur physique) :
  1. le client appelle `POST /api/roulette` avec `{ mise, pari }` ;
  2. le **serveur tire le résultat** (RNG crypto, voir All in) et renvoie `{ case, gain, solde }` ;
  3. le client **calcule l'angle final** pour que la bille tombe sur la case reçue, puis anime environ 4 s (ease-out) ;
  4. la porte correspondante s'illumine et la caméra avance vers elle, transition, navigation vers `/salle/:id`.
  - `prefers-reduced-motion` : pas d'animation, on affiche directement le résultat.
- **Portes** : `onClick` + `onPointerOver` (curseur et halo). Chaque porte a aussi un **bouton HTML invisible mais focusable** (overlay DOM), donc la navigation au clavier et au lecteur d'écran fonctionne.
- **Écran géant du hub** (`<Html>` ou texture canvas) : derniers tirages, prix du public, messages du livre d'or. Ce sont les interactions faites en **curl** et via le **MCP**, visibles ici en direct (polling toutes les 10 s, ou SSE).

### Les salles
- Un **gabarit unique** `RoomScene` paramétré par la salle (couleur, ambiance, liste des œuvres) : pas de copier-coller, ce qui compte pour Sonar.
- `ScrollControls` (drei) : la caméra suit une `CatmullRomCurve3` qui passe devant chaque socle ; `scroll.offset` donne la position sur la courbe et l'index de l'œuvre active.
- L'œuvre active est un modèle qui flotte (`Float`), éclairé par un spot à la couleur de la salle. Le panneau de fiche est en **DOM** (accessible, sélectionnable, traduisible).
- Ambiances : particules sous-marines (Planète), champ d'étoiles (Espace), lignes de vitesse (Mobilité), pluie de code (Numérique), etc. Tout en shaders et instancing : très léger, gros effet.

### Transitions entre pages
On utilise de **vraies pages** (une URL = une page, nécessaire pour EROOM, curl et le partage) avec la **View Transitions API cross-document** (`@view-transition { navigation: auto; }`) et un fondu « glitch » en CSS. On a la fluidité d'une SPA sans tricher sur le poids.

### Performance
- `dpr={[1, 1.5]}`, `PerformanceMonitor` qui baisse le Bloom et la résolution si les FPS chutent.
- Les textures en webp ou KTX2, un HDRI 1k maximum (ou un environnement procédural via `<Environment>` + `Lightformer`, presque gratuit).
- Chargement progressif : la scène s'affiche d'abord, les modèles arrivent ensuite (Suspense + placeholder low-poly).

---

## 4. Accessibilité (« ouvert à toutes et tous »)

| Exigence | Implémentation |
|---|---|
| Tout le contenu est accessible sans WebGL | Les fiches sont en DOM. `/salle/:id?mode=simple` donne le palier HTML. Si WebGL est indisponible, bascule automatique |
| Clavier | Les portes, les œuvres et les machines sont des `<button>` overlay ; ordre de tabulation logique ; flèches haut/bas pour le rail |
| Lecteur d'écran | `aria-live` pour le résultat de la roulette, `alt` de chaque modèle 3D, titres hiérarchisés |
| Mouvement | Respect de `prefers-reduced-motion` ; bouton « couper les animations » |
| Son | **Coupé par défaut**, bouton visible |
| Contrastes | AA minimum sur les panneaux, police lisible (taille ≥ 16 px) |
| Jeu facultatif | On peut visiter tout le musée **sans jamais miser** |
| Langage | Textes simples, avec la version « 3 lignes » de chaque œuvre |

Avant le gel : vérification avec Lighthouse, axe DevTools et une navigation complète au clavier.

---

## 5. API utilisée par le front (implémentée dans `apps/server`)

| Méthode | Route | Rôle |
|---|---|---|
| POST | `/api/session` | Crée une session anonyme (cookie `sid`), un pseudo et 100 Chronos |
| GET | `/api/me` | Solde, cartes, salles visitées, palier mémoire |
| GET | `/api/salles`, `/api/salles/:id`, `/api/oeuvres/:id` | Contenu |
| POST | `/api/roulette` | `{ mise, pari }` → `{ case, gain, solde }` |
| POST | `/api/oeuvres/:id/lu` | Fiche lue (+Chronos, une seule fois) |
| POST | `/api/quiz/:id` | Réponse au quiz |
| POST | `/api/machines/:salle/jouer` | Joue la machine de la salle |
| GET | `/api/collection` | Cartes |
| POST | `/api/vote/:oeuvreId` | Prix du public |
| GET/POST | `/api/livre-dor` | Livre d'or (modéré) |
| POST | `/api/fortuna` | Discussion avec le croupier IA |
| POST | `/api/eroom/mesure` | Le client envoie le poids mesuré de la page |
| GET | `/api/flux` | SSE : derniers tirages, votes, messages (écran du hub) |

Validation de toutes les entrées avec **zod**, requêtes SQL **préparées**, limitation de débit par session.

---

## 6. Direction artistique (pour que ça claque)

- **Palette** : fond bleu nuit `#0b1026` (rappel de l'affiche NDI), or `#f5c84c`, avec un néon par salle.
- **Typographies** (auto-hébergées) : une display art déco pour les titres et une sans-serif lisible pour le texte.
- **Motif récurrent** : le **glitch temporel** (aberration chromatique et lignes de scan) à chaque transition. Il s'intensifie quand la mémoire baisse, ce qui renforce le récit EROOM.
- **Écran titre** : « MUSÉE 2046 · Faites vos jeux, le futur est en jeu ».
- **Easter eggs** : code Konami, page 404 « La bille est sortie du cylindre », case 0, `/jackpot`… (détail dans le fichier All in).

## 7. Checklist « sujet principal »

- [ ] Hub 3D avec roulette fonctionnelle et 6 portes cliquables
- [ ] 6 salles avec au moins 5 œuvres chacune, plus la salle secrète
- [ ] Fiches lisibles en DOM, badge réel ou futur
- [ ] Navigation au clavier de bout en bout, mode sans WebGL
- [ ] Récit « souvenirs qui s'effacent » perceptible
- [ ] Site en ligne en HTTPS sur le VPS
- [ ] Texte de présentation pour le rendu NDI (concept, captures, URL)
