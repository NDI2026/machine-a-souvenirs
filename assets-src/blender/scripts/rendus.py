"""
Rendus de contrôle de Musée3D_v2.blend.

  Blender -b Musée3D_v2.blend --python scripts/rendus.py -- [qualite]

Les images sont toujours écrites dans « rendus/ », à côté du .blend : le chemin de
sortie ne vient jamais de la ligne de commande (pas de traversée de répertoire possible).
[qualite] : nombre d'échantillons EEVEE, entier de 1 à 256 (32 par défaut).
"""

import json
import math
import os
import sys

import bpy

BASE = os.path.realpath(os.path.dirname(bpy.data.filepath))
# Dossier fixe : aucune donnée de la ligne de commande n'entre dans un chemin.
SORTIE = os.path.join(BASE, "rendus")


def qualite(args):
    """Seul argument accepté : un entier borné (32 par défaut)."""
    if not args:
        return 32
    try:
        ech = int(args[0])
    except ValueError:
        sys.exit(f"Qualité invalide : {args[0]!r} (entier de 1 à 256 attendu)")
    if not 1 <= ech <= 256:
        sys.exit(f"Qualité hors bornes : {ech} (entier de 1 à 256 attendu)")
    return ech


ECH = qualite(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
os.makedirs(SORTIE, exist_ok=True)
M = bpy.data.materials


def regler(m, force):
    M[m].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = force


def designer(salle, actif=True):
    regler(f"CdH_Lunette_{salle}", 6.0 if actif else 0.06)
    regler(f"CdH_Halo_{salle}", 3.0 if actif else 0.0)
    bpy.data.objects[f"Signal_{salle}"].data.energy = 3000 if actif else 0.0
    bpy.data.objects[f"Applique_{salle}"].data.energy = 520 if actif else 150


def poser_bille(index):
    """Bille au repos dans la case `index` (roue à l'arrêt, case 0 vers +Y, sens horaire)."""
    t = index * 2 * math.pi / 37
    bpy.data.objects["Roulette_Bille"].location = (1.70 * math.sin(t), 1.70 * math.cos(t), -0.13)


def rendre(scene, camera, nom, largeur=1600, hauteur=900):
    scene.render.resolution_x, scene.render.resolution_y = largeur, hauteur
    scene.render.resolution_percentage = 100
    try:
        scene.eevee.taa_render_samples = ECH
    except AttributeError:
        pass
    scene.camera = bpy.data.objects[camera]
    scene.render.filepath = os.path.join(SORTIE, nom + ".png")
    bpy.context.window_manager  # noqa: B018
    bpy.ops.render.render(write_still=True, scene=scene.name)


hub = bpy.data.scenes["Hub"]
salle = bpy.data.scenes["Salle"]
roue = json.loads(hub["roue"])

rendre(hub, "Cam_Entree", "01_hub_tamise")
rendre(hub, "Cam_Hub_Roue", "02_roue_logos")
case = roue.index("espace")
poser_bille(case)
designer("espace")
rendre(hub, "Cam_Hub_Plongee", "03_hub_designation_espace")
rendre(hub, "Cam_Hub_Signal", "04_porte_designee")
rendre(salle, "Cam_Couloir", "05_couloir")
rendre(salle, "Cam_Galerie", "06_salle")
rendre(salle, "Cam_Socle", "07_socle")
rendre(salle, "Cam_Fond", "08_fond_de_salle")
print("RENDUS", SORTIE)
