"""
Verrières et ciel de nuit de Musée3D_v2.blend.

  Blender -b Musée3D_v2.blend --python scripts/verriere.py

À lancer après matieres.py (relançable). Il :
  - Rotonde : remplace le haut de la coupole par une verrière (verre + anneaux de laiton), retire l'oculus
    lumineux et suspend un lustre Art déco au centre ;
  - Salle : ouvre le plafond de la galerie sur une verrière ;
  - Les deux : ajoute un ciel nocturne étoilé (« Ciel_Nocturne », texture textures/materiaux/ciel_nuit.png).
"""

import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

DOSSIER = os.path.join(os.path.dirname(bpy.data.filepath), "textures", "materiaux")
M, O = bpy.data.materials, bpy.data.objects
HUB, SALLE = bpy.data.scenes["Hub"], bpy.data.scenes["Salle"]
R_VERRE = 10.2  # rayon horizontal de la verrière de la coupole (m) ; la coupole va jusqu'à 10,9 m


def supprimer(nom):
    o = O.get(nom)
    if o:
        bpy.data.objects.remove(o, do_unlink=True)


def objet(nom, bm, mat, scene, parent=None):
    supprimer(nom)
    me = bpy.data.meshes.new(nom)
    bm.to_mesh(me)
    bm.free()
    o = O.new(nom, me)
    me.materials.append(mat)
    scene.collection.objects.link(o)
    if parent:
        o.parent = parent
    return o


def principled(nom):
    m = M.get(nom) or M.new(nom)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(b.outputs["BSDF"], out.inputs["Surface"])
    return m, b


# ------------------------------------------------------------------ matériaux
verre, b = principled("CdH_Verre")
b.inputs["Base Color"].default_value = (0.75, 0.82, 0.9, 1)
b.inputs["Roughness"].default_value = 0.04
b.inputs["Alpha"].default_value = 0.12
b.inputs["IOR"].default_value = 1.5
verre.surface_render_method = "BLENDED"
verre.use_backface_culling = False

ciel, b = principled("CdH_Ciel")
img = bpy.data.images.load(os.path.join(DOSSIER, "ciel_nuit.png"), check_existing=True)
img.filepath = bpy.path.relpath(os.path.join(DOSSIER, "ciel_nuit.png"))
t = ciel.node_tree.nodes.new("ShaderNodeTexImage")
t.image = img
b.inputs["Base Color"].default_value = (0, 0, 0, 1)
b.inputs["Roughness"].default_value = 1
b.inputs["Emission Strength"].default_value = 1.0
ciel.node_tree.links.new(t.outputs["Color"], b.inputs["Emission Color"])

ampoule, b = principled("CdH_Lustre_Ampoule")
b.inputs["Base Color"].default_value = (1.0, 0.86, 0.62, 1)
b.inputs["Emission Color"].default_value = (1.0, 0.8, 0.55, 1)
b.inputs["Emission Strength"].default_value = 6.0
cristal, b = principled("CdH_Lustre_Cristal")
b.inputs["Base Color"].default_value = (1.0, 0.95, 0.85, 1)
b.inputs["Roughness"].default_value = 0.05
b.inputs["Emission Color"].default_value = (1.0, 0.85, 0.6, 1)
b.inputs["Emission Strength"].default_value = 1.2
OR = M["CdH_OrPatine"]


# ------------------------------------------------------------------ ciel
def ciel_nocturne(nom, centre, rayon, scene):
    """Demi-sphère retournée ; UV en projection azimutale (centre de l'image = zénith, bord = horizon)."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=96, v_segments=48, radius=rayon)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.12 * rayon], context="VERTS")
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for boucle in f.loops:
            d = boucle.vert.co.normalized()
            theta = math.acos(max(-1.0, min(1.0, d.z)))
            rho = min(theta / (math.pi / 2), 0.995)
            phi = math.atan2(d.y, d.x)
            boucle[uv].uv = (0.5 + 0.5 * rho * math.cos(phi), 0.5 + 0.5 * rho * math.sin(phi))
    o = objet(nom, bm, ciel, scene)
    o.location = centre
    o.visible_shadow = False
    return o


ciel_nocturne("Ciel_Nocturne", (0, 0, -2), 70, HUB)
ciel_nocturne("Ciel_Nocturne_Salle", (0, 20, -2), 45, SALLE)

# ------------------------------------------------------------------ rotonde : verrière de la coupole
coupole = O["Coupole"]
if coupole.get("verriere_r") != R_VERRE:
    mw = coupole.matrix_world
    bm = bmesh.new()
    bm.from_mesh(coupole.data)
    ancien = O.get("Coupole_Verre")
    if ancien and coupole.get("verriere"):
        # relancé avec un autre rayon : on recolle l'ancienne calotte avant de redécouper
        tmp = ancien.data.copy()
        tmp.transform(mw.inverted() @ ancien.matrix_world)
        bm.from_mesh(tmp)   # ajoute au bmesh existant
        bpy.data.meshes.remove(tmp)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    haut = [f for f in bm.faces if (mw @ f.calc_center_median()).xy.length < R_VERRE]
    # la calotte de verre reprend exactement la forme de la coupole
    bm_verre = bmesh.new()
    correspondance = {}
    for f in haut:
        vs = []
        for v in f.verts:
            if v.index not in correspondance:
                correspondance[v.index] = bm_verre.verts.new(mw @ v.co)
            vs.append(correspondance[v.index])
        bm_verre.faces.new(vs)
    bmesh.ops.delete(bm, geom=haut, context="FACES")
    bm.to_mesh(coupole.data)
    bm.free()
    coupole["verriere"] = True
    coupole["verriere_r"] = R_VERRE
    objet("Coupole_Verre", bm_verre, verre, HUB)
supprimer("Oculus_Lumiere")


def hauteur_coupole(r):
    """Hauteur de l'intrados de la coupole à un rayon donné (interpolée sur ses sommets)."""
    pts = [((o.matrix_world @ v.co).xy.length, (o.matrix_world @ v.co).z)
           for o in (coupole, O["Coupole_Verre"]) for v in o.data.vertices]
    proches = sorted(pts, key=lambda p: abs(p[0] - r))[:6]
    return sum(z for _, z in proches) / len(proches)


def anneau(nom, rayon, z, epaisseur, mat, scene, parent=None, segments=96):
    # tore paramétrique (contrôle exact des segments)
    bm = bmesh.new()
    n2 = 8
    anneaux = []
    for i in range(segments):
        a = 2 * math.pi * i / segments
        centre = Vector((rayon * math.cos(a), rayon * math.sin(a), 0))
        radial = Vector((math.cos(a), math.sin(a), 0))
        anneaux.append([bm.verts.new(centre + epaisseur * (math.cos(2 * math.pi * j / n2) * radial
                                                         + math.sin(2 * math.pi * j / n2) * Vector((0, 0, 1))))
                        for j in range(n2)])
    for i in range(segments):
        for j in range(n2):
            a, b = anneaux[i], anneaux[(i + 1) % segments]
            bm.faces.new((a[j], b[j], b[(j + 1) % n2], a[(j + 1) % n2]))
    for f in bm.faces:
        f.smooth = True
    o = objet(nom, bm, mat, scene, parent)
    o.location.z = z
    return o


# anneaux de laiton de la verrière (le bord et un anneau intermédiaire) + couronne centrale
for o in [o for o in O if o.name.startswith("Verriere_Anneau")]:
    bpy.data.objects.remove(o, do_unlink=True)
anneau("Verriere_Anneau_Bord", R_VERRE, hauteur_coupole(R_VERRE) - 0.02, 0.09, OR, HUB)
anneau("Verriere_Anneau_Bas", 8.6, hauteur_coupole(8.6) - 0.03, 0.06, OR, HUB)
anneau("Verriere_Anneau_Milieu", 6.4, hauteur_coupole(6.4) - 0.03, 0.06, OR, HUB)
anneau("Verriere_Anneau_Haut", 4.0, hauteur_coupole(4.0) - 0.03, 0.06, OR, HUB)
# oculus : la calotte est ouverte sous ~2,08 m de rayon, avec un col vertical.
# Couronne de laiton sous le col, lanterneau de verre au sommet et croisillon où pend le lustre.
col = [(O["Coupole_Verre"].matrix_world @ v.co) for v in O["Coupole_Verre"].data.vertices]
r_oculus = min(p.xy.length for p in col)
z_col = [p.z for p in col if p.xy.length < r_oculus + 0.05]
Z_OCULUS_BAS, Z_OCULUS_HAUT = min(z_col), max(z_col)
anneau("Verriere_Couronne", r_oculus, Z_OCULUS_BAS - 0.02, 0.08, OR, HUB)
anneau("Verriere_Couronne_Haut", r_oculus, Z_OCULUS_HAUT, 0.05, OR, HUB)
bm = bmesh.new()
bmesh.ops.create_circle(bm, cap_ends=True, segments=64, radius=r_oculus)
bmesh.ops.translate(bm, vec=(0, 0, Z_OCULUS_HAUT), verts=bm.verts)
objet("Verriere_Lanterneau", bm, verre, HUB)
bm = bmesh.new()
for angle in (0, math.pi / 2):
    tmp = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(2 * r_oculus, 0.06, 0.08), verts=tmp["verts"])
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(angle, 3, "Z"), verts=tmp["verts"])
    bmesh.ops.translate(bm, vec=(0, 0, Z_OCULUS_HAUT - 0.04), verts=tmp["verts"])
objet("Verriere_Croisillon", bm, OR, HUB)

# ------------------------------------------------------------------ rotonde : lustre Art déco
for o in [o for o in O if o.name.startswith("Lustre")]:
    bpy.data.objects.remove(o, do_unlink=True)
z_haut = Z_OCULUS_HAUT - 0.06   # le lustre pend au croisillon de l'oculus
Z_LUSTRE = 8.3
racine = O.new("Lustre", None)
HUB.collection.objects.link(racine)
racine.location = (0, 0, Z_LUSTRE)

bm = bmesh.new()   # tige de suspension
bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.035, radius2=0.035, depth=z_haut - Z_LUSTRE)
bmesh.ops.translate(bm, vec=(0, 0, (z_haut - Z_LUSTRE) / 2), verts=bm.verts)
objet("Lustre_Tige", bm, OR, HUB, racine)
for k, (r, dz, ep) in enumerate([(1.6, 0.0, 0.05), (1.1, 0.45, 0.045), (0.6, 0.85, 0.04)]):
    anneau(f"Lustre_Anneau_{k}", r, dz, ep, OR, HUB, racine, segments=72)
    # pampilles : prismes de cristal suspendus à chaque anneau
    bm = bmesh.new()
    n = int(28 * r)
    for i in range(n):
        a = 2 * math.pi * (i + 0.5 * k) / n
        long = 0.42 if i % 2 == 0 else 0.28
        tmp = bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.0, radius2=0.035, depth=long)
        bmesh.ops.translate(bm, vec=(r * math.cos(a), r * math.sin(a), dz - long / 2 - ep), verts=tmp["verts"])
    objet(f"Lustre_Pampilles_{k}", bm, cristal, HUB, racine)
    # bougies : ampoules en flamme sur l'anneau
    bm = bmesh.new()
    nb = int(10 * r)
    for i in range(nb):
        a = 2 * math.pi * (i + 0.5) / nb
        tmp = bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=0.06)
        for v in tmp["verts"]:
            v.co.z *= 1.6
        bmesh.ops.translate(bm, vec=(r * math.cos(a), r * math.sin(a), dz + 0.12), verts=tmp["verts"])
    for f in bm.faces:
        f.smooth = True
    objet(f"Lustre_Ampoules_{k}", bm, ampoule, HUB, racine)
    # rayons qui relient l'anneau à la tige (motif d'éventail)
    bm = bmesh.new()
    for i in range(8):
        a = 2 * math.pi * i / 8
        tmp = bmesh.ops.create_cube(bm, size=1)
        for v in tmp["verts"]:
            v.co = Vector((v.co.x * r, v.co.y * 0.03, v.co.z * 0.03))
        bmesh.ops.rotate(bm, verts=tmp["verts"], cent=(0, 0, 0), matrix=Matrix.Rotation(a, 3, "Z"))
        bmesh.ops.translate(bm, vec=(r / 2 * math.cos(a), r / 2 * math.sin(a), dz), verts=tmp["verts"])
    objet(f"Lustre_Rayons_{k}", bm, OR, HUB, racine)

# la lumière de l'oculus devient celle du lustre
lum = O.get("Lumiere_Oculus")
if lum:
    lum.location.z = Z_LUSTRE - 0.2
    lum.data.color = (1.0, 0.85, 0.65)

# ------------------------------------------------------------------ salle : verrière de la galerie
plafond = O["Galerie_Plafond"]
if "verriere" not in plafond:
    bb = [plafond.matrix_world @ Vector(c) for c in plafond.bound_box]
    x0, x1 = min(p.x for p in bb), max(p.x for p in bb)
    y0, y1 = min(p.y for p in bb), max(p.y for p in bb)
    z0, z1 = min(p.z for p in bb), max(p.z for p in bb)
    ox, oy0, oy1 = 2.4, y0 + 2.0, y1 - 2.0          # ouverture : 4,8 m de large sur toute la longueur
    bm = bmesh.new()
    for (ax0, ax1, ay0, ay1) in [(x0, -ox, y0, y1), (ox, x1, y0, y1), (-ox, ox, y0, oy0), (-ox, ox, oy1, y1)]:
        tmp = bmesh.ops.create_cube(bm, size=1)
        for v in tmp["verts"]:
            v.co = Vector(((ax0 + ax1) / 2 + v.co.x * (ax1 - ax0), (ay0 + ay1) / 2 + v.co.y * (ay1 - ay0),
                           (z0 + z1) / 2 + v.co.z * (z1 - z0)))
    plafond.data = bpy.data.meshes.new("Galerie_Plafond")
    bm.to_mesh(plafond.data)
    bm.free()
    plafond.matrix_world.identity()
    plafond.data.materials.append(M["CdH_Stuc"])
    plafond["verriere"] = True
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
    for v in bm.verts:
        v.co = Vector((v.co.x * 2 * ox, (oy0 + oy1) / 2 + v.co.y * 2 * (oy1 - oy0), z1 + 0.25))
    objet("Galerie_Verre", bm, verre, SALLE)
    # petits bois de laiton de la verrière, tous les 2 m
    bm = bmesh.new()
    y = oy0
    while y <= oy1 + 1e-6:
        tmp = bmesh.ops.create_cube(bm, size=1)
        for v in tmp["verts"]:
            v.co = Vector((v.co.x * 2 * ox, y + v.co.y * 0.08, z1 + 0.12 + v.co.z * 0.26))
        y += 2.0
    for x in (-ox, 0.0, ox):
        tmp = bmesh.ops.create_cube(bm, size=1)
        for v in tmp["verts"]:
            v.co = Vector((x + v.co.x * 0.08, (oy0 + oy1) / 2 + v.co.y * (oy1 - oy0), z1 + 0.12 + v.co.z * 0.26))
    objet("Galerie_Verriere_Bois", bm, OR, SALLE)
supprimer("Galerie_Verriere")   # l'ancien panneau lumineux

bpy.ops.wm.save_mainfile(compress=True)
print("VERRIÈRE OK")
