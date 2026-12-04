"""
Place Fortuna, l'hôtesse de l'intro, dans la rotonde (le site la masque une fois l'accueil terminé).

  Blender -b Musée3D_v2.blend --python scripts/croupiere.py

À lancer après verriere.py (relançable). Fortuna est construite à part (`fortuna.py`, MPFB) et enregistrée dans
`Fortuna.blend` : ce script la reprend telle quelle, sans dépendre de MPFB.
Objets (le site les anime par leur nom) : `Croupiere` (racine, vide) → `Fortuna_Rig` (squelette, os préfixés
`Fortuna_` : `Fortuna_head`, `Fortuna_upperarm_r`…) → maillages `Fortuna_*` déformés par le squelette.
Axes locaux : elle regarde vers −Y, sa droite est en −X.
"""

import math
import os

import bpy
from mathutils import Vector

O = bpy.data.objects
HUB = bpy.data.scenes["Hub"]
SOURCE = os.path.join(os.path.dirname(bpy.data.filepath), "Fortuna.blend")
POSITION = (0.0, -5.0)         # devant la roue, côté entrée : elle n'apparaît que dans l'intro du site
REGARD = (0.0, -12.0)          # elle fait face au visiteur qui arrive
ECHELLE = 1.08                 # à l'échelle monumentale de la rotonde (portes de 6 m)

# on retire l'ancienne croupière (automate) et toute version précédente
for o in [o for o in O if o.name.startswith(("Croupiere", "Fortuna"))]:
    bpy.data.objects.remove(o, do_unlink=True)
for c in [c for c in bpy.data.collections if c.name.startswith("Fortuna")]:
    bpy.data.collections.remove(c)
bpy.ops.outliner.orphans_purge(do_recursive=True)

with bpy.data.libraries.load(SOURCE, link=False, relative=True) as (src, dst):
    dst.collections = ["Fortuna"]
col = dst.collections[0]
HUB.collection.children.link(col)
racine = O["Croupiere"]

dg = HUB.view_layers[0].depsgraph
dg.update()
touche, point, *_ = HUB.ray_cast(dg, Vector((POSITION[0], POSITION[1], 6.0)), Vector((0, 0, -1)))
sol = point.z if touche else 0.0
racine.location = (POSITION[0], POSITION[1], sol)
dx, dy = REGARD[0] - POSITION[0], REGARD[1] - POSITION[1]
racine.rotation_euler = (0, 0, math.atan2(dx, -dy))
racine.scale = (ECHELLE,) * 3
print(f"CROUPIÈRE OK ({len(col.objects)} objets, sol à {sol:.2f} m)")
bpy.ops.wm.save_mainfile(compress=True)
