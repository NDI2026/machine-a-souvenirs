# Maquettes Blender

| Fichier            | Contenu                                                                                                                       |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `Musée3D_v1.blend` | La rotonde d'origine (v1, ne pas modifier : c'est la source de `build_v2.py`)                                                 |
| `Musée3D_v2.blend` | **La maquette de référence** : scène `Hub` (rotonde) et scène `Salle` (couloir + galerie, gabarit commun à toutes les salles) |
| `Fortuna.blend`    | Fortuna, l'hôtesse de l'intro (générée par `fortuna.py`, voir plus bas)                                                       |
| `textures/`        | Logos de la roue (`roue_pictos.png`), atlas des médaillons (`pictos_atlas.png`), ordre des cases (`roue.json`), `materiaux/`  |
| `scripts/`         | Construction (voir l'ordre plus bas), `rendus.py` (images de contrôle), `export_web.py` (export glTF)                         |

## Je modifie la maquette

1. Ouvrez `Musée3D_v2.blend`, modifiez, enregistrez.
2. `npm run scenes:export` : met à jour `apps/web/public/scenes/hub.glb` et `salle.glb`.
3. Rechargez le site.

⚠️ **Gardez les noms des objets** : le site les retrouve par leur nom.

- Rotonde : `Roulette_Rotor` (tourne), `Roulette_Bille`, `Roulette_Logos`, `Porte_<salle>`, `Porte_<salle>_halo`,
  `Medaillon_<salle>`, `Applique_<salle>`, `Signal_<salle>`, `Spot_Roulette`.
- Salle : `Socle_1` … `Socle_8` (ordre de visite) avec `Ancre_<n>` (point où l'œuvre est posée), `Spot_Socle_<n>`,
  `Galerie_Medaillon_Logo`, `Galerie_Cartouche`.
- Fortuna, l'hôtesse de l'intro : `Croupiere` (racine, devant la roue face à l'entrée) → `Fortuna_Rig` (squelette) ;
  le site anime les os `Fortuna_head`, `Fortuna_neck_01`, `Fortuna_spine_03` et `Fortuna_upperarm_r`, et la masque
  une fois l'accueil terminé.
- Ciel : `Ciel_Nocturne` (rotonde) et `Ciel_Nocturne_Salle` ; tout objet dont le nom contient `Ciel` est affiché sans
  éclairage. Les verrières (`Coupole_Verre`, `Galerie_Verre`, `Verriere_Lanterneau`) utilisent `CdH_Verre`.
- Matériaux : les lunettes des portes doivent garder un nom qui commence par `CdH_Lunette`, les halos par `CdH_Halo`.

La collection `Salle_Previsualisation` (œuvres provisoires) n'est pas exportée.

## Matières

| Matériau             | Où                                      | Source (CC0)                                          |
| -------------------- | --------------------------------------- | ----------------------------------------------------- |
| `CdH_IvoireMarbre`   | pilastres, corniches, dessus des socles | ambientCG Marble014                                   |
| `CdH_Sol_MarbreNoir` | sols, estrade de la rotonde             | ambientCG Marble016                                   |
| `CdH_Chene`          | vantaux des portes, fûts des socles     | Poly Haven oak_veneer_01 (teinte fumée)               |
| `CdH_Acajou`         | cuvette de la roulette                  | Poly Haven dark_wood                                  |
| `CdH_VertProfond`    | fonds des niches, porte du zéro         | Poly Haven velour_velvet (teint au vert de la charte) |
| `CdH_VertTapis_Mur`  | murs (velours damassé Art déco)         | généré (`textures_generees.py`), reflet « sheen »     |
| `CdH_Tapis_Losange`  | moquette de casino                      | généré (`textures_generees.py`)                       |
| `CdH_Ciel`           | ciel nocturne derrière les verrières    | généré (`textures_generees.py`)                       |
| `CdH_OrPatine`       | laiton brossé (rugosité générée)        | —                                                     |
| `CdH_Stuc`           | base de la coupole, voûte, plafonds     | aplat                                                 |

Les UV sont projetées à l'échelle réelle par `matieres.py` (même taille de grain partout). Les rugosités sont
recalées pour rester satinées (pas d'effet miroir).

## La roue

37 cases sans numéros : chaque case porte le logo d'une salle (6 par salle, 3 rouges et 3 noires, jamais deux
identiques à moins de 3 cases) et le zéro mène à la salle secrète. L'ordre est dans `textures/roue.json` et **doit
rester identique** à `ROUE` dans `packages/core/src/roulette.ts` (le test de `@mas/core` vérifie la répartition).

## Repartir de la v1 (rarement utile)

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b Musée3D_v1.blend --python scripts/build_v2.py
/Applications/Blender.app/Contents/MacOS/Blender -b Musée3D_v2.blend --python scripts/matieres.py
```

⚠️ Cela **écrase** `Musée3D_v2.blend` : ne le faites pas si vous avez retouché la v2 à la main.

## Fortuna, l'hôtesse de l'intro

Personnage réaliste généré avec [MPFB](https://extensions.blender.org/add-ons/mpfb/) (MakeHuman pour Blender) et le
pack `makehuman_system_assets` (CC0). Le résultat est enregistré dans `Fortuna.blend` (+ `textures/fortuna/`), si bien
que `croupiere.py` n'a pas besoin de MPFB. Pour la régénérer (silhouette, maquillage, tenue, pose) :

1. Installer l'extension MPFB dans Blender et décompresser le pack d'assets système dans son dossier de données.
2. `Blender -b --python scripts/fortuna.py`, puis `croupiere.py` et `npm run scenes:export`.

Puis, dans cet ordre (chaque script est relançable seul sur la v2) :

```bash
python3 scripts/textures_generees.py      # velours damassé, moquette, ciel étoilé (numpy + Pillow)
B=/Applications/Blender.app/Contents/MacOS/Blender
$B -b Musée3D_v2.blend --python scripts/matieres.py
$B -b Musée3D_v2.blend --python scripts/verriere.py    # coupole et galerie vitrées, ciel, lustre
$B -b Musée3D_v2.blend --python scripts/croupiere.py   # place Fortuna (copiée depuis Fortuna.blend)
$B -b Musée3D_v2.blend --python scripts/finitions.py   # arêtes chanfreinées (modificateur non destructif)
npm run scenes:export
```
