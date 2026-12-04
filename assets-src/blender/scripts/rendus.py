"""
Rendus de contrôle de Musée3D_v2.blend.

  Blender -b Musée3D_v2.blend --python scripts/rendus.py -- <dossier_sortie> [qualite]

<dossier_sortie> est relatif au dossier du .blend et doit y rester.
"""

import json
import math
import os
import sys

import bpy

BASE = os.path.realpath(os.path.dirname(bpy.data.filepath))


def dossier_sortie(demande):
    """Résout le dossier de sortie et refuse tout chemin qui sort de BASE."""
    chemin = os.path.realpath(os.path.join(BASE, demande))
    if not chemin.startswith(BASE + os.sep):
        sys.exit(f"Dossier de sortie hors du projet refusé : {demande}")
    return chemin


args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
SORTIE = dossier_sortie(args[0] if args else "rendus")
ECH = int(args[1]) if len(args) > 1 else 32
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


def camera_temporaire(scene, nom, lieu, cible, focale):
    """Caméra créée pour le rendu seulement (le fichier n'est pas enregistré)."""
    from mathutils import Vector
    cam = bpy.data.objects.get(nom) or bpy.data.objects.new(nom, bpy.data.cameras.new(nom))
    if cam.name not in scene.collection.objects:
        scene.collection.objects.link(cam)
    cam.location = lieu
    cam.rotation_euler = (Vector(cible) - Vector(lieu)).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = focale
    return nom


rendre(hub, camera_temporaire(hub, "Cam_Coupole", (0, -7.5, 1.6), (0, 1.5, 9.5), 16), "09_coupole_etoilee")
if "Croupiere" in bpy.data.objects:
    rendre(hub, camera_temporaire(hub, "Cam_Croupiere", (-1.2, -2.6, 1.55), (1.0, 3.0, 1.25), 38), "10_croupiere")
rendre(salle, camera_temporaire(salle, "Cam_Galerie_Ciel", (0, 14.5, 1.6), (0, 24, 7.5), 16), "11_galerie_verriere")
print("RENDUS", SORTIE)
