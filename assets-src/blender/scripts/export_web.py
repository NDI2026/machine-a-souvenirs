"""
Exporte une scène de Musée3D_v2.blend en .glb pour le site.

  Blender -b Musée3D_v2.blend -S Hub   --python scripts/export_web.py -- <sortie.glb>
  Blender -b Musée3D_v2.blend -S Salle --python scripts/export_web.py -- <sortie.glb>

Les caméras et la collection « Salle_Previsualisation » (œuvres provisoires) ne sont pas exportées.
Les lumières sont exportées (KHR_lights_punctual) : le site les retrouve par leur nom.
"""
import sys

import bpy

sortie = sys.argv[sys.argv.index("--") + 1]
scene = bpy.context.scene
print("SCÈNE", scene.name)
demo = bpy.data.collections.get("Salle_Previsualisation")
if demo and demo.name in scene.collection.children:
    scene.collection.children.unlink(demo)
for o in scene.objects:
    o.select_set(o.type in {"MESH", "LIGHT", "EMPTY", "ARMATURE"})
bpy.ops.export_scene.gltf(
    filepath=sortie,
    export_format="GLB",
    use_selection=True,
    use_active_scene=True,
    export_apply=True,
    export_lights=True,
    export_cameras=False,
    export_yup=True,
    export_extras=True,
    export_image_format="AUTO",
)
print("EXPORTÉ", sortie)
