# Défi 5 · EROOM : « Vos souvenirs du futur s'effacent » (Numérique Essentiel)

> Règle : la 1re page peut tout charger (point haut de référence). **Chaque page suivante pèse au plus 2/3 de la précédente**, jusqu'à un **seuil minimum** fixé par l'équipe.
> À afficher sur tout le parcours : **poids total de la session** et **poids de la page courante**.
> La première page ne doit **pas être gonflée artificiellement**.

## 1. L'idée : la contrainte devient le récit

Le sujet national le dit : *« vos souvenirs du futur commencent déjà à s'effacer »*. Chez nous, **à chaque page, le musée perd en fidélité** : 3D HD, puis 3D simplifiée, puis esquisse, puis texte, puis **ASCII**. La jauge EROOM est présentée comme la **« Mémoire restante »**.

**Contrainte non négociable de l'équipe : l'information reste toujours complète et lisible.** On dégrade l'*enrobage* (modèles, textures, effets, images), **jamais le contenu**. Le palier ASCII affiche les mêmes fiches, avec le **même moteur que la version curl** (voir [02](02-defi-curl-moi-ca.md)).

Le bouton **« Restaurer mes souvenirs »** démarre une **nouvelle session** (nouveau point de référence). C'est honnête vis-à-vis de la règle, et pratique pour la démo du sujet principal.

## 2. Les paliers de fidélité

Poids **compressés** (gzip/brotli, octets réellement transférés pour la page). Ce sont des cibles à mesurer et ajuster au build.

| Palier | Nom affiché | Techno | Contenu visuel | Poids cible |
|---|---|---|---|---|
| **T0** | Souvenir intact | R3F + drei + postprocessing | Modèles GLB détaillés, environnement HDR 1k, Bloom, sons | ≈ 2,2 – 2,5 Mo |
| **T1** | Souvenir vif | Idem | Modèles LOD moyens, environnement procédural (Lightformers), textures 1k | ≤ 1,5 Mo |
| **T2** | Souvenir net | Idem, sans postprocessing | LOD bas, textures 512, pas de HDR | ≤ 1 Mo |
| **T3** | Souvenir flou | **three.js seul** (sans React) | Low-poly **procédural** (géométries primitives), couleurs unies, flat shading | ≤ 650 Ko |
| **T4** | Souvenir pâle | three.js seul | Silhouettes et wireframe néon, 0 texture | ≤ 420 Ko |
| **T5** | Esquisse | **SVG isométrique + CSS**, sans WebGL | Plan dessiné de la salle, roulette en SVG | ≤ 250 Ko |
| **T6** | Notes | HTML + CSS sémantique | Fiches complètes + 1 vignette webp par œuvre (≈ 8 Ko) | ≤ 120 Ko |
| **T7** | Trace | HTML texte, polices système | Fiches complètes sans image | ≤ 60 Ko |
| **T8** | **ASCII (seuil)** | `<pre>` généré par `core/ascii` | Fiches complètes, cartes ASCII, roulette ASCII | **≤ 20 Ko** |

**Seuil choisi : 20 Ko.** Il garantit qu'une page du musée, entièrement lisible et jouable (roulette, votes, cartes), tient sous 20 Ko. On le justifie dans `/memoire`.

Avec une 1re page à environ 2,4 Mo, le plafond suit 2,4 → 1,6 → 1,07 → 0,71 → 0,47 → 0,32 → 0,21 → 0,14 → … Le visiteur garde donc **environ 5 pages en 3D** (hub, salle, hub, salle, hub) avant que la 3D ne disparaisse. La démo du sujet reste spectaculaire.

> La règle porte sur la page **précédente réelle** et non sur le palier théorique. Le serveur choisit donc le **palier le plus riche qui tient dans le budget** : une salle légère peut rester en T1 là où une salle lourde passerait en T2.

## 3. Mesurer honnêtement le poids d'une page

### Définition (affichée dans `/memoire`)

> Poids d'une page = somme des octets **compressés** de **toutes** les ressources nécessaires à cette page (HTML, JS, CSS, polices, modèles, textures, sons chargés), **qu'elles viennent du réseau ou du cache**. Le cache ne « triche » donc pas : une page en T3 doit vraiment se contenter de three.js seul.

C'est volontairement plus strict qu'une mesure « réseau » : si on comptait seulement le réseau, la 2e page profiterait du cache et la règle n'aurait plus de sens.

### Côté client (`apps/web/src/eroom/meter.ts`)

```ts
function pageWeight(): number {
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
  const res = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
  // encodedBodySize = taille compressée, renseignée même si la ressource vient du cache (même origine)
  return nav.encodedBodySize + res.reduce((s, r) => s + (r.encodedBodySize || r.transferSize), 0);
}
new PerformanceObserver(() => updateGauge(pageWeight())).observe({ type: "resource", buffered: true });
```

- **Tout est auto-hébergé**, même origine : les ressources cross-origin renvoient 0 sans `Timing-Allow-Origin`, ce qui fausserait la mesure (et c'est plus éco-conçu).
- Les ressources chargées **plus tard** (un modèle chargé au scroll) sont comptées : la jauge se met à jour en direct.
- À la fin du chargement : `navigator.sendBeacon("/api/eroom/mesure", poids)`.
- ⚠️ À vérifier en début de nuit dans les DevTools (Chrome et Firefox) que `encodedBodySize` est bien renseigné pour les ressources en cache.

### Côté serveur : un budget déterministe

1. **Au build**, un script (`scripts/eroom-manifest.ts`) calcule pour chaque `(page, palier)` le poids compressé exact de toutes ses ressources (via le manifeste Vite et les fichiers gzip), et écrit `eroom-manifest.json`.
2. À chaque requête de page, le serveur lit la session : `dernierPoids` (mesuré par le beacon, sinon celui du manifeste).
3. `core/eroom.ts` :

```ts
export function budget(dernierPoids: number | null, seuil: number): number {
  return dernierPoids === null ? Infinity : Math.max((2 / 3) * dernierPoids, seuil);
}
export function choisirPalier(page: PageId, budgetOctets: number, manifest: Manifest): Palier {
  // palier le plus riche dont le poids ≤ budget ; T8 tient TOUJOURS sous le seuil (testé)
  return PALIERS.find((p) => manifest[page][p] <= budgetOctets) ?? "T8";
}
```

4. Le serveur renvoie le HTML du palier choisi, avec ses seuls scripts. Chaque palier est une **entrée Vite séparée** : `t0-hd`, `t3-lite3d`, `t5-svg`, `t6-html`. T7 et T8 sont rendus côté serveur, sans JS ou presque.

### Garanties par les tests (servent aussi Toyota)

- **Test de propriété** (`fast-check`) : pour toute suite aléatoire de 30 navigations dans le musée, chaque page vérifie `poids ≤ 2/3 × précédente` **ou** `poids ≤ seuil`.
- Toutes les pages en T8 pèsent ≤ 20 Ko (test sur le manifeste réel en CI).
- La 1re page ne contient que des ressources **utilisées** (voir §5).

## 4. La jauge « Mémoire » (visible partout)

Un composant **HTML/CSS pur** (≈ 1 Ko, aucune dépendance), présent sur **tous** les paliers, en haut à droite :

```
 MÉMOIRE ▓▓▓▓▓▓░░░░  Palier : Souvenir net (T2)
 Cette page : 842 Ko   ≤ budget 1 067 Ko ✔
 Session    : 4,61 Mo  · 4 pages · seuil 20 Ko
```

- Au clic : le **détail des ressources** de la page (nom, type, poids). C'est notre preuve que rien n'est gonflé.
- En T8, la jauge est elle-même en ASCII. En curl, le pied de page affiche le poids de la réponse.
- Annonce `aria-live` discrète quand on change de palier (« Vos souvenirs s'estompent… »).
- **Transition de palier** : effet glitch qui s'intensifie (CSS, sans coût de poids).

## 5. Ne pas gonfler la 1re page

La 1re page (n'importe quelle URL d'entrée, hub ou salle) charge **le palier T0 de cette page, et seulement lui** :
- Pas de préchargement des autres salles, pas d'asset inutilisé, pas de vidéo décorative.
- Modèles compressés (Draco, textures webp), HDR 1k maximum, polices limitées au sous-ensemble latin.
- Le détail des ressources (§4) montre que chaque octet sert à l'affichage.
- Argument éco-conception à mettre en avant : **même notre page la plus lourde est optimisée**. Le gain vient de la suppression progressive, pas d'une page 1 obèse.

## 6. Cohérence avec les autres défis

| Avec | Lien |
|---|---|
| **curl** | T8 = exactement les écrans curl (`core/ascii`, rendu `toHtml`) : un seul moteur |
| **Sujet** | La dégradation **est** le récit « souvenirs qui s'effacent » |
| **All in** | La roulette existe à tous les paliers (3D, SVG, HTML, ASCII). Le casino survit à l'oubli |
| **Toyota** | `core/eroom.ts` est pur, testé par propriétés, et la couverture monte |
| **MCP** | Les URL renvoyées par les tools ouvrent une nouvelle session, donc le visiteur arrive en T0 |

## 7. Checklist de rendu

- [ ] Jauge « page courante + session » visible sur **tous** les paliers et toutes les pages
- [ ] Règle des 2/3 respectée (test de propriété vert + vérification manuelle dans DevTools)
- [ ] Seuil annoncé (20 Ko) et respecté par T8
- [ ] Information complète et lisible à tous les paliers
- [ ] 1re page sans ressource superflue (détail consultable)
- [ ] Page `/memoire` qui explique la méthode et la définition du poids
- [ ] Captures de la jauge à chaque palier pour le rendu
