# Salle 0 · Les Archives Corrompues

> Accessible **uniquement** par la case **0 verte** de la roulette (1 chance sur 7), le code Konami ou `curl SITE/salle/zero`.
> C'est l'endroit où le voyage dans le temps **a mal tourné** : les souvenirs y sont mélangés, contradictoires, faux ou inquiétants. **Le musée y perd le contrôle.**

## 1. Le récit

Dans le reste du musée, les souvenirs **s'effacent proprement** (EROOM). Ici, ils sont **corrompus**. Quand on a tapé « n'importe quoi dans le prompt d'une obscure IA » (sujet national), une partie des données du futur est revenue abîmée. On les a stockées dans cette salle en attendant de les trier… et personne n'est jamais revenu les trier.

**Fil rouge nerd : le bug de l'an 2038.** C'est un vrai problème : le 19 janvier 2038 à 03:14:07 UTC, les horloges Unix codées sur 32 bits débordent et repartent au 13 décembre 1901. Une horloge géante de la salle fait le compte à rebours, atteint 03:14:07… et **revient en 1901**. Tout se dérègle à ce moment-là. C'est l'explication « officielle » du chaos.

Le ton : **étrange, absurde et un peu inquiétant**, façon *Black Mirror* qui croise *Les Guignols* et un vieux jeu PC buggé. **Pas gore, pas de jumpscare violent.**

## 2. Le mélange 3D, 2D et ASCII (le cœur visuel)

La salle **refuse de choisir un style**. Chaque élément peut changer de nature :

| Élément | Rendu | Implémentation |
|---|---|---|
| **Murs** | Texture d'**ASCII qui défile** (le texte des œuvres normales, mais corrompu) | `CanvasTexture` alimentée par `core/ascii` (le même moteur que curl), redessinée environ 10 fois par seconde |
| **Sol** | Damier de casino qui « pixelise » par zones | Shader : `floor(uv * resolution)`, la résolution varie dans le temps |
| **Œuvres** | Elles **changent de forme quand on les regarde** : modèle 3D, puis découpe 2D en carton (sprite), puis bloc ASCII | 3 représentations par œuvre. On bascule quand la caméra s'approche ou au hasard (`core/rng`) |
| **Personnages et objets** | Sprites 2D plats, façon papier découpé ou pixel art, qui **se tournent toujours vers la caméra** | `<Billboard>` de drei avec des textures PNG ou SVG légères |
| **Écrans CRT** | Vieux téléviseurs qui diffusent les « flashs info du futur » | Plan 3D avec shader CRT (lignes de scan, courbure, bruit) |
| **Fortuna** | Version glitchée : « F̷o̸r̵t̶u̷n̴a̸ », hologramme qui saute d'une image à l'autre | Sprite + shader de décalage RGB. Ses répliques s'écrivent puis se réécrivent |
| **Post-processing** | Aberration chromatique, `Glitch` (postprocessing), grain | Intensité pilotée par le « niveau de corruption » |

**Navigation :** il n'y a **pas de rail propre** ici, contrairement aux autres salles. Le scroll fonctionne, mais **le rail se tord** : parfois il recule, parfois il fait une boucle. On garde une sortie toujours visible (une porte EXIT qui clignote doucement), et `Échap` ramène toujours au hub.

## 3. Les « archives corrompues » (les œuvres de la salle)

Chaque archive a une plaque comme dans le reste du musée, plus un champ **« Authenticité : X % »** qui fluctue. Les archives sont aussi des **cartes TCG « Corrompues »** (bordure glitch, stat *Authenticité* à la place de *Éco*).

### Pistes (à trier en équipe)

| Année | Archive | Ton |
|---|---|---|
| 2029 | **Donald Trump reçoit le prix Nobel de la paix.** La plaque alterne entre « Paix », « Physique » et « Littérature » | Satire légère |
| 2031 | Les pigeons obtiennent le droit de vote dans trois communes de la Creuse | Absurde |
| 2033 | L'IA chargée de résoudre le climat pose ses congés. Message d'absence : « Je reviens en 2050 » | Absurde, inquiétant |
| 2034 | Le mot de passe `azerty123` est officiellement retiré de la circulation | Nerd |
| 2036 | Internet est éteint 4 minutes pour maintenance. Il faut 11 ans à l'Humanité pour s'en remettre | Inquiétant |
| **2038** | **Le Bug.** Toutes les horloges du monde affichent 1901. La salle a été créée ce jour-là | Fil rouge |
| 2039 | Premier procès d'une IA pour plagiat… d'un rêve | Étrange |
| 2042 | La Lune est vendue aux enchères. Adjugée 12 Chronos | Absurde |
| 2043 | Les publicités deviennent capables de vous rêver. On ne peut plus s'en désabonner | Inquiétant |
| 2044 | Rust remplace le latin comme langue des textes officiels | Nerd (du tableau) |
| 2045 | La Joconde demande à quitter le Louvre. Sa demande est rejetée | Absurde |
| 2046 | Téléporteur, premier essai réussi. Deuxième essai : le stagiaire est arrivé en 1987 | Absurde (du tableau) |
| 2046 | **Une équipe remporte la Nuit de l'Info 2026.** Sur la photo : vous (un visiteur anonyme, sans nom affiché) | Mise en abyme |
| 20?? | « Cette salle n'existe pas. » La plaque est vide quand on s'en approche | Inquiétant |
| ???? | « Vous êtes déjà venu ici. » Le site affiche la date de votre 1re visite (vraie donnée de session) | Inquiétant, personnel |

### Règles de contenu (important pour le jury et pour curl)

Le défi curl interdit le **contenu choquant**, et le jury reste un jury de compétition.
- **Personnalités réelles : 1 ou 2 au maximum**, dans des situations **flatteuses ou absurdes** (un prix Nobel, oui). **Jamais d'accusation, de crime, de mort, de maladie** ni de moquerie physique. Pas de militantisme : la blague porte sur l'absurdité du futur, pas sur un camp politique.
- Toutes les archives portent le bandeau **« ARCHIVE CORROMPUE · FICTION »** : pas de confusion possible avec un vrai fait.
- **Inquiétant ≠ choquant** : on joue sur le malaise (le site qui vous connaît, l'horloge qui recule, les objets qui changent), pas sur la violence ni sur l'horreur visuelle.
- L'IA ne génère **jamais** d'archive sur une personne réelle (voir §6) : celles-là sont écrites à la main et relues.

## 4. Le directeur d'incidents (les événements insolites)

Un petit moteur **pur et testable** (`packages/core/src/incidents.ts`) tire un incident toutes les **8 à 20 secondes** dans une liste pondérée. Le niveau de corruption augmente avec le temps passé dans la salle.

```ts
export interface Incident {
  id: string;
  poids: number;            // probabilité relative
  corruptionMin: number;    // 0-100 : n'apparaît qu'à partir d'un certain niveau
  dureeMs: number;
  intense: boolean;         // désactivé si prefers-reduced-motion ou effets réduits
}
export function prochainIncident(rng: Rng, corruption: number, recents: string[]): Incident
// pas deux fois le même d'affilée, testé avec un rng déterministe
```

| Incident | Effet | Niveau |
|---|---|---|
| **Coupure de courant** | Noir sauf les néons EXIT et les yeux de Fortuna, puis retour progressif | Moyen |
| **Changement de nature** | Toutes les œuvres basculent en ASCII, ou en carton 2D, en même temps | Faible |
| **Gravité inversée** | La caméra fait lentement un demi-tour, les sprites tombent vers le plafond | Élevé |
| **La bille revient** | La bille de la roulette roule seule dans la salle et s'arrête à vos pieds | Moyen |
| **Le musée vous observe** | Un écran CRT affiche vos vraies stats de visite : « Tu as passé 3 min 12 devant JWST. Pourquoi ? » | Moyen |
| **Onglet hanté** | Le titre de l'onglet change : « Ne pars pas », « 1901 », « Tu es encore là ? » | Faible |
| **Scroll inversé** | Pendant 10 s, la molette fait reculer | Moyen |
| **Curseur dédoublé** | Un 2e curseur suit le vôtre avec un retard | Faible |
| **Fausse 404** | Un écran « 404 · La bille est sortie du cylindre » couvre la salle, puis se déchire | Moyen |
| **Flash info du futur** | Les CRT annoncent une nouvelle archive absurde (générée par l'IA, voir §6) | Faible |
| **03:14:07** | Bug 2038 : l'horloge déborde vers 1901, tous les textes passent en zalgo léger, et le compteur de Chronos affiche une valeur absurde pendant 5 s (purement visuel) | Événement final |
| **La porte de 2047** | Une porte apparaît. On frappe : « Pas encore. » | Rare |

### Garde-fous d'accessibilité (non négociables)

- **Avertissement à l'entrée** : « Salle instable : effets visuels et sonores. [Entrer] [Version calme] ».
- **Pas de flash de plus de 3 par seconde** (WCAG 2.3.1, risque d'épilepsie). Les coupures de courant sont des **fondus**, pas des stroboscopes.
- `prefers-reduced-motion` ou « Version calme » : seuls les incidents **non intenses** (onglet, texte, CRT) sont joués, sans mouvement de caméra.
- La porte **EXIT** et `Échap` fonctionnent toujours, même pendant un incident.
- Le son est coupé par défaut. Avec le son : drones graves et voix de Fortuna ralentie, sans cri.
- Le contenu des archives est **toujours** lisible en DOM (le panneau de fiche n'est pas corrompu, seul le décor l'est).

## 5. Le jeu de la salle : le Jackpot Maudit

Une machine à sous dont les symboles sont des **yeux**, des **horloges 1901**, des **pigeons votants**… Elle **parle**.
- Elle garantit une carte **Corrompue légendaire** au premier passage (récompense de la salle 0).
- Ensuite, elle « triche » **visiblement** : les rouleaux s'arrêtent, repartent, et le message « Je n'aime pas ce résultat » apparaît. Les gains affichés sont honnêtes, mais la machine fait **semblant** de tricher. C'est un clin d'œil pédagogique : *dans un vrai casino, la triche est mathématique et invisible*. On peut le raconter au jury All in.
- Côté technique, c'est toujours le serveur qui fait foi avec `core/slots` : la « triche » n'est qu'une animation.

## 6. L'IA : générateur de « flashs info corrompus »

Une composante IA de plus pour **All in** : Fortuna glitchée invente des **archives absurdes à la volée**, diffusées sur les CRT.

- Prompt avec contraintes : **uniquement des personnages, lieux et organisations inventés** (aucune personne, entreprise ou parti réel) ; ton absurde ou étrange ; pas de violence, de mort, de maladie, de sexe ni de politique ; une phrase de 140 caractères maximum ; une année entre 2027 et 2046.
- Sortie JSON validée par zod, plus une **liste de mots interdits** côté serveur avant affichage. **Cache** en base : on en génère environ 30, puis on les fait tourner.
- **Repli** : une liste de 20 flashs écrits à la main (`content/flashs.json`).
- Le visiteur peut **voter** « le plus plausible » ou « le plus absurde ». Le gagnant rejoint les archives permanentes (avec modération).

## 7. Côté curl et EROOM

**curl (`/salle/zero`)** : non listée dans `/aide` (seulement un « ??? » sur `/plan`). C'est un easter egg qui compte pour le Panache.
- Cadres ASCII volontairement « cassés » (un coin manquant, une ligne décalée), mais **toujours ≤ 80 colonnes**.
- **Zalgo très léger** uniquement sur les titres (les caractères combinants ont une largeur nulle, vérifiée par le test des 80 colonnes), jamais sur le texte des archives.
- Pied de page : `Il est 03:14:07. Il est 1901. Revenez.`
- `curl SITE/salle/zero/live` : courte animation du compte à rebours de 2038 qui déborde (< 6 s).

**EROOM** : la salle respecte la règle comme les autres (une page = un budget). L'avantage, c'est que ce style « mixte » est **naturellement léger** : textures ASCII générées en canvas (0 octet téléchargé), sprites SVG, géométries procédurales. Elle peut donc rester spectaculaire même à un palier bas.
- Paliers T0 à T2 : le mélange complet avec post-processing.
- T3 et T4 : three.js seul, murs ASCII, sprites, sans post-processing.
- T5 et au-delà : version HTML/ASCII glitchée en CSS (`@keyframes` de décalage, sans JS).

## 8. Répartition et estimation

| Tâche | Qui | Temps estimé |
|---|---|---|
| Scène de base : murs ASCII en canvas, sol pixel, CRT | A (3D) | 1 h 30 |
| Bascule 3D, 2D, ASCII des œuvres | B | 1 h |
| `core/incidents.ts` + tests + 6 incidents web | E ou C | 1 h 30 |
| Écriture des 15 archives + 20 flashs | F (contenu) | 1 h |
| Jackpot Maudit (réutilise `core/slots`) | E | 45 min |
| Version curl `/salle/zero` | D | 45 min |
| Avertissement et version calme | B | 30 min |

À attaquer **après** que le hub et une salle normale fonctionnent de bout en bout (vers 23 h). C'est la cerise sur le gâteau, pas le gâteau.

## 9. Checklist

- [ ] Accès par la case 0, le code Konami et curl
- [ ] Mélange visible de 3D, 2D et ASCII
- [ ] Au moins 6 incidents, tirés par `core/incidents` (testé)
- [ ] Au moins 10 archives avec le bandeau FICTION, et 2 personnalités réelles au maximum, dans des situations non dégradantes
- [ ] Avertissement, version calme, pas de flash de plus de 3 par seconde, sortie toujours accessible
- [ ] Événement 03:14:07
- [ ] Flashs IA avec repli statique
- [ ] `/salle/zero` en curl ≤ 80 colonnes
