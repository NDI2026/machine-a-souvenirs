"""
Finitions de Musée3D_v2.blend : arêtes arrondies (chanfreins) pour un rendu moins « coupant ».

  Blender -b Musée3D_v2.blend --python scripts/finitions.py

À lancer en dernier (relançable). Ajoute un modificateur « Chanfrein » (non destructif : il reste
modifiable dans Blender et il est appliqué à l'export) sur les pièces anguleuses.
"""

import math

import bpy

# déjà lisses, purement décoratives ou trop fines : on n'y touche pas
EXCLUS = ("Ciel", "Coupole", "Croupiere", "Fortuna", "Lustre", "Verriere_Anneau", "Verriere_Couronne", "Roulette_Logos",
          "Roulette_Bille", "Roulette_Rotor", "Tapis", "Couloir_Annee", "Couloir_Globe", "Galerie_Verre",
          "Demo_", "Sol", "Murs", "Oculus")

total = 0
for o in bpy.data.objects:
    if o.type != "MESH" or o.name.startswith(EXCLUS) or o.name.endswith("_logo"):
        continue
    dims = sorted(d for d in o.dimensions if d > 0.005)
    if not dims or dims[0] < 0.03:
        continue
    largeur = min(0.02, 0.1 * dims[0])
    mod = o.modifiers.get("Chanfrein") or o.modifiers.new("Chanfrein", "BEVEL")
    mod.width = largeur
    mod.segments = 3
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(35)
    mod.harden_normals = True
    mod.use_clamp_overlap = True
    for p in o.data.polygons:
        p.use_smooth = True
    total += 1

print(f"FINITIONS OK : {total} objets chanfreinés")
bpy.ops.wm.save_mainfile(compress=True)
