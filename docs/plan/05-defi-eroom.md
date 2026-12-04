# Défi 5 · EROOM : « Vos souvenirs du futur s'effacent » (Numérique Essentiel)

> Règle : la 1re page peut tout charger (point haut de référence). **Chaque page suivante pèse au plus 2/3 de la précédente**, jusqu'à un **seuil minimum** fixé par l'équipe.
> À afficher sur tout le parcours : **poids total de la session** et **poids de la page courante**.
> La première page ne doit **pas être gonflée artificiellement**.

## État de l'intégration

Le parcours EROOM est intégré au serveur de production. Le build produit un manifeste gzip pour les entrées T0/T1; le serveur choisit un palier par URL selon le dernier poids mesuré et le dernier palier servi. Les paliers T2 à T8 sont rendus côté serveur. Les mesures de page et de session sont affichées et conservées dans une session anonyme de 24 h. Le seuil est de **20 Kio (20 480 octets)**.

Lancer `npm run build`, puis `npm start` pour tester le routage progressif et `/memoire`. En développement (`npm run dev`), Vite conserve actuellement le parcours web standard; les tiers serveur EROOM sont activés en production.

## 1. L'idée : la contrainte devient le récit

Le sujet national le dit : *« vos souvenirs du futur commencent déjà à s'effacer »*. Chez nous, **à chaque page, le musée perd en fidélité** : 3D HD, puis 3D simplifiée, puis esquisse, puis texte, puis **ASCII**. La jauge EROOM est présentée comme la **« Mémoire restante »**.

**Contrainte non négociable de l'équipe : l'information reste toujours complète et lisible.** On dégrade l'*enrobage* (modèles, textures, effets, images), **jamais le contenu**. Le palier ASCII affiche les mêmes fiches, avec le **même moteur que la version curl** (voir [02](02-defi-curl-moi-ca.md)).

La session anonyme est créée automatiquement à la première page, conservée dans un cookie et expirée après 24 h. Elle ne contient aucune donnée personnelle.

## 2. Les paliers de fidélité

Les pages mesurées utilisent les octets compressés (gzip) des ressources nécessaires, même lorsqu'elles sont en cache. Les valeurs T0/T1 sont recalculées au build; le poids réel mesuré par le navigateur décide du budget de la page suivante.

| Palier | Nom affiché | Présentation intégrée |
|---|---|---|
| **T0** | Souvenir intact | Application React Three Fiber existante, scènes et ressources du hub ou de la salle |
| **T1** | Souvenir vif | Entrée séparée, Three.js seul, scène procédurale légère et fiches textuelles complètes |
| **T2** | Souvenir net | HTML serveur avec plan SVG |
| **T3** | Souvenir flou | HTML serveur avec galerie SVG simplifiée |
| **T4** | Souvenir pâle | HTML serveur avec silhouette SVG |
| **T5** | Esquisse | HTML serveur avec esquisse SVG |
| **T6** | Notes | HTML/CSS sans illustration |
| **T7** | Trace | HTML/CSS sans illustration, contenu textuel complet |
| **T8** | **ASCII · seuil** | `<pre>` produit par le même moteur ASCII que la version curl |

**Seuil choisi : 20 Kio.** Le serveur vérifie que le rendu T8 de chaque page demandée reste sous ce seuil; sinon il journalise l'erreur et répond explicitement en erreur. `/memoire` décrit la règle. Les fiches restent lisibles dans les paliers texte.

Le choix s'appuie sur le poids **réel de la page précédente** et le dernier palier servi. Pour rendre les neuf étapes visibles sans alourdir les pages, le serveur descend d'au moins un palier par navigation et choisit le palier le plus riche qui respecte `max(2/3 × poids précédent, 20 Kio)`. Une fois sous le seuil, les pages suivantes restent conformes au plancher de 20 Kio pendant que l'habillage continue de s'effacer.

## 3. Mesurer honnêtement le poids d'une page

### Définition (affichée dans `/memoire`)

> Poids d'une page = somme des octets **compressés** de **toutes** les ressources nécessaires à cette page (HTML, JS, CSS, polices, modèles, textures, sons chargés), **qu'elles viennent du réseau ou du cache**. Le cache ne « triche » donc pas : une page en T3 doit vraiment se contenter de three.js seul.

C'est volontairement plus strict qu'une mesure « réseau » : si on comptait seulement le réseau, la 2e page profiterait du cache et la règle n'aurait plus de sens.

### Côté client (`apps/web/src/eroom/measure.ts`)

`mesurerPage()` additionne le document et les ressources de même origine à partir de `encodedBodySize` (avec `transferSize`/`decodedBodySize` en repli), y compris les ressources chargées depuis le cache. Le beacon de mesure EROOM est exclu de la somme pour éviter de compter la mesure elle-même.

- **Tout est auto-hébergé**, même origine : les ressources cross-origin renvoient 0 sans `Timing-Allow-Origin`, ce qui fausserait la mesure (et c'est plus éco-conçu).
- Les ressources chargées **plus tard** (un modèle chargé au scroll) sont comptées : la jauge se met à jour en direct.
- Avant une navigation interne, le poids est envoyé à `POST /api/eroom/mesure`; `pagehide` sert de repli pour une sortie directe.
- ⚠️ À vérifier en début de nuit dans les DevTools (Chrome et Firefox) que `encodedBodySize` est bien renseigné pour les ressources en cache.

### Côté serveur : un budget déterministe

1. `scripts/eroom-manifest.mjs` parcourt les manifestes Vite séparés T0/T1, compresse leurs ressources toujours chargées (HTML, JS, CSS, scène, données API) et écrit `apps/web/dist/eroom-manifest.json`. Les polices n'y figurent pas : le navigateur ne charge que les variantes utiles, et sa mesure les compte.
2. Au build, `scripts/precompresser-dist.mjs` écrit les `.gz` du front, servis tels quels : le poids transféré est celui du manifeste.
3. À chaque page, le serveur lit le cookie de session, calcule le poids gzip des rendus HTML T2–T8 et choisit le palier qui respecte le budget, sans remonter au-dessus du palier précédent. Les réponses générées sont gzip et privées à la session.
4. **Plancher par page.** Le serveur numérote chaque page servie (`data-eroom-numero`) et retient son poids nécessaire (manifeste pour T0/T1, HTML gzip pour T2–T8). Le poids enregistré est `max(mesure du navigateur, poids nécessaire)` : un clic avant la fin d'un téléchargement (la scène de 3,8 Mo du hub) ne fait pas maigrir la page. Une page quittée sans mesure est close avec son poids nécessaire avant de servir la suivante ; une mesure tardive d'une page déjà close est ignorée.
5. `packages/core/src/eroom.ts` contient les règles pures de budget, conformité, choix de palier et le format d'affichage (1 Ko = 1 024 o). Le cookie/session ne contient que des mesures techniques anonymes; l'état est conservé en mémoire pendant 24 h.

### Garanties par les tests

- Tests unitaires de budget et de sélection de palier, y compris le seuil de 20 Kio.
- Tests du cumul de session et de validation des mesures API.
- Chaque route de page vérifie à l'exécution que son rendu T8 est ≤ 20 Kio; un dépassement ne devient pas une réponse présentée comme réussie.
- Test du calcul côté client : ressource en cache comptée et beacon EROOM exclu.

## 4. La jauge « Mémoire »

La jauge React des pages T0 indique le palier, le poids courant et le cumul de session; son panneau détaille les ressources. La page Three.js T1 et les rendus serveur T2–T8 affichent également le poids courant, le cumul, le nombre de pages et le seuil :

```
 MÉMOIRE ▓▓▓▓▓▓░░░░  Palier : Souvenir net (T2)
 Cette page : 842 Ko   ≤ budget 1 067 Ko ✔
 Session    : 4,61 Mo  · 4 pages · seuil 20 Ko
```

- Le détail des ressources est disponible dans la jauge T0.
- En T8, la page complète est présentée en ASCII; en curl, le moteur d'écran existant est réutilisé.
- Le lien `/memoire` explique la méthode, la définition du poids et le seuil.

## 5. Ne pas gonfler la 1re page

Une première arrivée au hub ou dans une salle choisit T0 : cette page charge sa propre entrée front et sa scène; le manifeste ne compte que les ressources de cette entrée, ses médias et les données API utiles. `/memoire`, qui est une page d'explication, commence en T2. Les paliers alternatifs ne sont pas préchargés. Les poids effectivement observés sont ensuite envoyés à la session avant chaque navigation interne.

## 6. Cohérence avec les autres défis

| Avec | Lien |
|---|---|
| **curl** | T8 = exactement les écrans curl (`core/ascii`, rendu `toHtml`) : un seul moteur |
| **Sujet** | La dégradation **est** le récit « souvenirs qui s'effacent » |
| **All in** | La roulette et les interactions du jeu restent dans l'application T0; les paliers HTML/ASCII gardent les fiches consultables |
| **Toyota** | `core/eroom.ts` contient une règle pure couverte par des tests de budget et de progression |
| **MCP** | Les URL renvoyées par les tools ouvrent une nouvelle session, donc le visiteur arrive en T0 |

## 7. Vérification avant la démo

- [ ] Vérifier dans Chrome et Firefox que le poids inclut correctement les ressources en cache.
- [ ] Contrôler les poids T0/T1 du manifeste après chaque changement de scène, CSS ou contenu.
- [ ] Parcourir plusieurs URLs dans une même session et contrôler la conformité avec le poids précédent.
- [ ] Contrôler que chaque rendu ASCII reste sous 20 Kio.
- [ ] Capturer la jauge et les paliers observés pour le rendu.
