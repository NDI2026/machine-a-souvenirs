# Défi 2 · curl-moi ça (Othila Academy)

> Le jury tape `curl -sL --max-time 10 https://notre-site` et lit le résultat, **sans ouvrir de navigateur**.
> Même application, mêmes données, présentées à un autre client.

## 1. Barème et réponse

| Critère | Points | Notre réponse |
|---|---|---|
| **Accueil** : nom, propos en 3 lignes, liste des commandes | **Éliminatoire** | Logo ASCII « MUSÉE 2046 », 3 lignes de pitch, tableau des commandes **copiables telles quelles** |
| **Parcours** : au moins 3 écrans par chemin, contenu réel, navigation claire | 6 | `/plan`, `/salle/:id` ×6, `/oeuvre/:id` ×30+, `/classement`, `/livre-dor`, `/collection/:pseudo`, `/memoire`, `/aide`. Chaque écran se termine par un pied de page « Et maintenant ? » avec les commandes suivantes |
| **Interaction** : au moins 1 action qui modifie l'état, visible en terminal **et** sur le web | 6 | **3 actions** : `POST /vote/:id` (prix du public), `POST /roulette` (tirage avec pseudo), `POST /livre-dor`. Les trois apparaissent **en direct sur l'écran géant du hub 3D** |
| **Panache** : mise en page, couleurs, inventivité | 6 | Cadres en box-drawing, couleurs ANSI par salle, cartes TCG en ASCII, roulette ASCII animée (`/live`), jauge EROOM dans le terminal |
| **Lien avec le sujet** | 2 | C'est le **palier ultime des « souvenirs effacés »** : en 2046, il ne reste du musée que ce terminal |
| Départage | — | Lisibilité à 80 colonnes, **vérifiée par des tests automatiques** |

> ⚠️ Le jury lit **d'abord une copie enregistrée** (seules les couleurs sont rendues). Les animations ne sont vues en direct que pour le top 10. Donc **par défaut, aucune animation ni code de déplacement du curseur** : un écran fixe, propre et coloré. L'animation est dans une route dédiée (`/roulette/live`).

## 2. Détection du client (middleware Hono)

```ts
// apps/server/src/middleware/client-detect.ts
const TERMINAL_UA = /^(curl|wget|httpie|xh)\//i;

export function isTerminalClient(ua = "", accept = "") {
  if (TERMINAL_UA.test(ua)) return true;
  // curl n'annonce pas text/html ; un navigateur, oui
  return accept !== "" && !accept.includes("text/html") && !accept.includes("application/json");
}

export const clientDetect = createMiddleware(async (c, next) => {
  c.set("terminal", isTerminalClient(c.req.header("user-agent"), c.req.header("accept")));
  c.header("Vary", "User-Agent, Accept"); // évite qu'un cache serve la mauvaise version
  await next();
});
```

- Ne s'applique **qu'aux routes de pages** (pas `/api`, `/mcp` ni aux fichiers statiques).
- Réponse : `Content-Type: text/plain; charset=utf-8`.
- `?nocolor` ou la variable `NO_COLOR` donne une sortie sans ANSI ; `?color` force les couleurs.
- Les **mêmes chemins** servent le web et le terminal : `/salle/espace` donne la salle 3D dans un navigateur et la salle ASCII dans curl.

## 3. Le moteur ASCII partagé (`packages/core/src/ascii/`)

C'est **le même moteur** que le palier ASCII d'EROOM (voir [05](05-defi-eroom.md)) : on l'écrit une fois et on gagne deux défis.

| Module | Rôle |
|---|---|
| `ansi.ts` | Couleurs **16 et 256** (le truecolor risque de ne pas passer dans la copie enregistrée), gras, `strip()` |
| `layout.ts` | `box(titre, lignes, couleur)`, `table(colonnes, lignes)`, `wrap(texte, largeur)`, `center()`, `hr()`. Largeur max **80**, contrôlée avec `string-width` |
| `screens/*.ts` | Une fonction pure par écran : `home(data)`, `room(data)`, `oeuvre(data)`… qui renvoie `Ligne[]` (segments colorés) |
| `render.ts` | `toAnsi(lignes)` pour curl, et `toHtml(lignes)` pour le palier ASCII web (`<pre>` + `<span class>`) |

Règles de lisibilité :
- **Pas d'emoji** (largeur ambiguë selon le terminal) : on utilise box-drawing `┌─┐│└┘`, blocs `█▓▒░`, flèches `→`, `•` et `◆`.
- Accents UTF-8 : OK.
- Chaque écran tient en **≤ 40 lignes** si possible (une fenêtre de terminal).
- Le test « ≤ 80 colonnes » porte sur **toutes** les routes et toutes les œuvres (voir [01](01-defi-tps-toyota.md)).

## 4. Les écrans

### `/` : accueil (éliminatoire, à soigner en premier)

Maquette indicative : le vrai logo sera généré avec `figlet` (police « Standard » ou « Small », pour tenir en 80 colonnes).

```
╔══════════════════════════════════════════════════════════════════════════════╗
║   __  __ _   _ ____  _____ _____   ____   ___  _  _    __                    ║
║  |  \/  | | | / ___|| ____| ____| |___ \ / _ \| || |  / /_                   ║
║  | |\/| | | | \___ \|  _| |  _|     __) | | | | || |_| '_ \                  ║
║  | |  | | |_| |___) | |___| |___   / __/| |_| |__   _| (_) |                 ║
║  |_|  |_|\___/|____/|_____|_____| |_____|\___/   |_|  \___/                  ║
║                                                                              ║
║  Le musée des réussites de l'Humanité, de 2006 à 2046.                       ║
║  Vous revenez du futur et vos souvenirs s'effacent : visitez vite.           ║
║  Faites tourner la roulette, gagnez des Chronos, collectionnez les cartes.   ║
╚══════════════════════════════════════════════════════════════════════════════╝

 COMMANDES                                       (remplacez SITE par l'URL)
 ─────────────────────────────────────────────────────────────────────────────
  curl SITE/plan                          Le plan du musée (6 salles + ?)
  curl SITE/salle/espace                  Visiter une salle
  curl SITE/oeuvre/jwst-2021              Lire une œuvre et sa carte
  curl -X POST SITE/roulette -d pseudo=moi -d pari=espace -d mise=10
  curl -X POST SITE/vote/jwst-2021        Voter pour le prix du public
  curl SITE/classement                    Le prix du public en direct
  curl SITE/roulette/live                 La roulette animée (≈ 6 s)
  curl SITE/aide                          Toutes les commandes
```

Le pied de chaque page contient la **jauge mémoire** (clin d'œil à EROOM) : `Mémoire ▓▓▓░░░░░░░ · cette page : 2,4 Ko`.

### Les autres écrans

| Route | Contenu | Points marqués |
|---|---|---|
| `GET /plan` | Carte ASCII de la rotonde : roulette au centre, 6 portes colorées, case 0 « ??? » | Parcours, panache |
| `GET /salle/:id` | Bandeau couleur de la salle, intro, **tableau** année / œuvre / réel ou futur / id, puis commandes suivantes | Parcours |
| `GET /oeuvre/:id` | Illustration ASCII (≤ 40 col) à côté du texte, « pourquoi c'est une réussite », **carte TCG ASCII** (cadre de couleur selon la rareté, stats en barres `████░`), nombre de votes | Panache, lien avec le sujet |
| `POST /roulette` | `pseudo`, `pari`, `mise` → dessin fixe de la roulette avec la case gagnante surlignée, gain, nouveau solde, salle à visiter | **Interaction** |
| `GET /roulette/live` | Animation **streamée** (`hono/streaming`) : la bille tourne en ASCII, ralentit et s'arrête. **Durée ≤ 6 s**, coupée côté serveur à 8 s | Panache (top 10) |
| `POST /vote/:id` | Incrémente le prix du public, renvoie le classement mis à jour | **Interaction**, visible sur l'écran du hub web |
| `GET /classement` | Top 10 des œuvres en barres horizontales colorées | Parcours |
| `GET` / `POST /livre-dor` | Lire ou signer (`-d pseudo=… -d message=…`, max 140 caractères, filtre de mots) | **Interaction** |
| `GET /collection/:pseudo` | Cartes gagnées par ce pseudo (web ou curl) | Parcours, lien avec All in |
| `GET /memoire` | Explique EROOM et affiche la jauge | Lien avec le sujet |
| `GET /aide` | Toutes les commandes | Navigation claire |
| `*` 404 | « La bille est sortie du cylindre » + rappel des commandes | Panache (et bonus All in) |

### État sans authentification

- Pas de compte : l'identité est un **pseudo** passé en paramètre (`-d pseudo=clem`), sinon « anonyme ».
- Le même pseudo saisi sur le web relie les collections : on peut jouer en curl et voir ses cartes dans le navigateur.
- Un « Chronos curl » démarre à 100 par pseudo, avec un plafond de mise. Anti-abus : limite de débit par IP (par exemple 30 requêtes POST par minute).

## 5. Animation (`/roulette/live`)

```ts
app.get("/roulette/live", (c) =>
  streamText(c, async (s) => {
    const result = spinRoulette(rng);              // résultat tiré d'abord (core)
    const frames = rouletteFrames(result, 40);     // 40 images, ralentissement
    for (const [i, f] of frames.entries()) {
      await s.write("\x1b[2J\x1b[H" + toAnsi(f)); // efface et redessine
      await s.sleep(easeOutDelay(i));              // total ≈ 5-6 s
    }
    await s.write(toAnsi(rouletteResultScreen(result)));
  })
);
```

Vérifier que `curl -sL` affiche bien un flux progressif (pas de buffering par Caddy : `flush_interval -1` dans le `reverse_proxy` si besoin).

## 6. Hébergement et tests réels (VPS)

- Caddy en reverse proxy, HTTPS automatique, **aucune protection anti-bot** devant (sinon curl prend une page de challenge).
- La racine renvoie le texte **sans redirection obligatoire**. Le jury utilise `-L`, mais autant éviter : on redirige seulement HTTP vers HTTPS.
- Tests à faire **depuis la 4G** :
  - macOS/Linux : `curl -sL --max-time 10 https://SITE`
  - Windows : `curl.exe -sL --max-time 10 https://SITE` (PowerShell transforme `curl` en `Invoke-WebRequest`)
  - Vérifier le **temps** de chaque route : `curl -o /dev/null -s -w "%{time_total}\n"` doit être < 1 s (aucun appel LLM synchrone dans les routes curl : on utilise du contenu en cache).
- Le site doit rester **en ligne jusqu'au vendredi 11 décembre** : `restart: unless-stopped` dans docker-compose, et quelqu'un surveille.

## 7. Checklist de rendu

- [ ] `curl -sL SITE` affiche le nom, le propos en 3 lignes et les commandes
- [ ] Au moins 3 écrans par chemin avec du contenu réel
- [ ] Au moins 1 POST qui modifie l'état, visible sur le web (écran du hub)
- [ ] Toutes les lignes ≤ 80 colonnes (test CI vert)
- [ ] Toutes les réponses < 10 s, l'animation < 8 s
- [ ] Un navigateur voit toujours le site 3D normal
- [ ] Testé depuis un autre réseau, et avec `curl.exe` sous Windows
- [ ] Aucune authentification, aucun contenu choquant (filtre du livre d'or)
- [ ] Site maintenu en ligne jusqu'au 11/12
