"""
Fortuna, la croupière de la rotonde (style automate Art déco).

  Blender -b Musée3D_v2.blend --python scripts/croupiere.py

À lancer après verriere.py (relançable). Elle se tient près de la roulette, face au centre.
Objets (le site les anime par leur nom) :
  Croupiere (racine, vide)  → Croupiere_Corps, Croupiere_Tete (pivot : le cou),
                               Croupiere_BrasD (pivot : l'épaule droite, bras qui présente la roue),
                               Croupiere_BrasG (pivot : l'épaule gauche, main à la taille).
Axes locaux : elle regarde vers −Y, sa droite est en −X.
"""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

M, O = bpy.data.materials, bpy.data.objects
HUB = bpy.data.scenes["Hub"]
POSITION = (1.95, 3.05)        # près de la roulette, côté salle 0, légèrement décalée
REGARD = (0.0, -1.5)           # elle fait face à l'entrée (et à la roue)


def materiau(nom, couleur, rugosite, metal=0.0, velours=None):
    m = M.get(nom) or M.new(nom)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*couleur, 1)
    b.inputs["Roughness"].default_value = rugosite
    b.inputs["Metallic"].default_value = metal
    if velours:
        b.inputs["Sheen Weight"].default_value = 1.0
        b.inputs["Sheen Roughness"].default_value = 0.4
        b.inputs["Sheen Tint"].default_value = (*velours, 1)
    return m


ROBE = materiau("CdH_Robe", (0.2, 0.012, 0.025), 0.62, velours=(0.75, 0.22, 0.25))
PORCELAINE = materiau("CdH_Porcelaine", (0.9, 0.84, 0.76), 0.3)
CHEVEUX = materiau("CdH_Cheveux", (0.012, 0.01, 0.01), 0.22)
GANTS = materiau("CdH_Gants", (0.86, 0.83, 0.78), 0.38, velours=(0.6, 0.6, 0.6))
NOEUD = materiau("CdH_Noeud", (0.45, 0.02, 0.04), 0.4)
OR = M["CdH_OrPatine"]

# ------------------------------------------------------------------ nettoyage
for o in [o for o in O if o.name.startswith("Croupiere")]:
    bpy.data.objects.remove(o, do_unlink=True)


def lier(nom, bm, mats, parent=None, pivot=(0, 0, 0), lisse=True):
    me = bpy.data.meshes.new(nom)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    if lisse:
        for p in me.polygons:
            p.use_smooth = True
    o = O.new(nom, me)
    HUB.collection.objects.link(o)
    o.parent = parent
    o.location = pivot
    return o


def appliquer(o):
    """Applique les modificateurs (sans opérateur : fonctionne en arrière-plan)."""
    dg = HUB.view_layers[0].depsgraph
    dg.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    o.modifiers.clear()
    ancien = o.data
    o.data = me
    bpy.data.meshes.remove(ancien)


def ellipsoide(bm, centre, rayons, u=24, v=16, rotation=None):
    r = bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1)
    for vert in r["verts"]:
        vert.co = Vector((vert.co.x * rayons[0], vert.co.y * rayons[1], vert.co.z * rayons[2]))
        if rotation:
            vert.co = rotation @ vert.co
        vert.co += Vector(centre)
    return r["verts"]


racine = O.new("Croupiere", None)
HUB.collection.objects.link(racine)

# ------------------------------------------------------------------ corps (tour : buste + robe longue)
PROFIL = [(0.0, 0.36), (0.05, 0.345), (0.3, 0.29), (0.6, 0.225), (0.88, 0.19), (0.98, 0.17),
          (1.08, 0.128), (1.17, 0.145), (1.25, 0.162), (1.33, 0.165), (1.39, 0.15), (1.43, 0.1),
          (1.455, 0.052)]
bm = bmesh.new()
prof = [bm.verts.new((r, 0, z)) for z, r in PROFIL]
aretes = [bm.edges.new((prof[i], prof[i + 1])) for i in range(len(prof) - 1)]
bmesh.ops.spin(bm, geom=prof + aretes, angle=2 * math.pi, steps=40, axis=(0, 0, 1), cent=(0, 0, 0))
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
for v in bm.verts:
    # buste aplati, épaules plus larges que la taille
    largeur = 1.0 + 0.16 * max(0.0, min(1.0, (v.co.z - 1.15) / 0.25))
    v.co.x *= largeur
    v.co.y *= 0.7
corps = lier("Croupiere_Corps", bm, [ROBE, OR, PORCELAINE, NOEUD], racine)
corps.modifiers.new("lisse", "SUBSURF").levels = 2
appliquer(corps)

# ceinture d'or, col de porcelaine, cou, nœud papillon : ajoutés au corps
bm = bmesh.new()
bm.from_mesh(corps.data)
n_avant = len(bm.faces)


def tore_ellipse(bm, rx, ry, z, ep, seg=48, n2=8):
    anneaux = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        c = Vector((rx * math.cos(a), ry * math.sin(a), z))
        radial = Vector((math.cos(a), math.sin(a), 0))
        anneaux.append([bm.verts.new(c + ep * (math.cos(2 * math.pi * j / n2) * radial
                                               + math.sin(2 * math.pi * j / n2) * Vector((0, 0, 1))))
                        for j in range(n2)])
    faces = []
    for i in range(seg):
        for j in range(n2):
            a, b = anneaux[i], anneaux[(i + 1) % seg]
            faces.append(bm.faces.new((a[j], b[j], b[(j + 1) % n2], a[(j + 1) % n2])))
    return faces


for f in tore_ellipse(bm, 0.128 * 1.0, 0.128 * 0.7, 1.08, 0.018):
    f.material_index = 1
cou = bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.05, radius2=0.042, depth=0.13)
bmesh.ops.translate(bm, vec=(0, 0, 1.5), verts=cou["verts"])
for f in {f for v in cou["verts"] for f in v.link_faces}:
    f.material_index = 2
for f in tore_ellipse(bm, 0.056, 0.05, 1.455, 0.016, seg=32):
    f.material_index = 2   # col blanc
for cote in (-1, 1):       # nœud papillon : deux ailes
    ailes = ellipsoide(bm, (cote * 0.032, -0.052, 1.452), (0.032, 0.012, 0.02), u=12, v=8)
    for f in {f for v in ailes for f in v.link_faces}:
        f.material_index = 3
centre_noeud = ellipsoide(bm, (0, -0.058, 1.452), (0.012, 0.012, 0.014), u=10, v=6)
for f in {f for v in centre_noeud for f in v.link_faces}:
    f.material_index = 3
for f in bm.faces:
    f.smooth = True
bm.to_mesh(corps.data)
bm.free()

# ------------------------------------------------------------------ tête (pivot au cou)
COU = Vector((0, 0, 1.505))
bm = bmesh.new()
tete = ellipsoide(bm, (0, -0.005, 0.11), (0.083, 0.094, 0.115), u=32, v=24)
cheveux_vs = ellipsoide(bm, (0, 0.012, 0.128), (0.097, 0.106, 0.118), u=36, v=26)
# carré plongeant : on dégage le visage sous la frange et la nuque sous la mâchoire
bmesh.ops.delete(bm, geom=[v for v in cheveux_vs
                           if (v.co.y < -0.02 and v.co.z < 0.165) or v.co.z < 0.04 + 0.05 * (v.co.y < 0)],
                 context="VERTS")
ids_cheveux = {v for v in cheveux_vs if v.is_valid}
for f in bm.faces:
    f.smooth = True
    f.material_index = 2 if set(f.verts) & ids_cheveux else 0

# loup doré « œil de chat » : une coque devant les yeux, détourée par une texture (bords nets)
LOUP_X, LOUP_Z0, LOUP_Z1 = 0.092, 0.085, 0.2


def image_du_loup(chemin, w=512, h=320, ss=3):
    import numpy as np
    xs = (np.arange(w * ss) + 0.5) / (w * ss) * 2 * LOUP_X - LOUP_X
    zs = LOUP_Z1 - (np.arange(h * ss) + 0.5) / (h * ss) * (LOUP_Z1 - LOUP_Z0)
    X, Z = np.meshgrid(xs, zs)
    ax = np.minimum(np.abs(X) / 0.082, 1.0)
    bas = 0.098 + 0.02 * ax**2
    haut = 0.141 + 0.04 * ax**2.4 - 0.012 * (1 - ax) ** 4
    oeil = ((np.abs(X) - 0.033) / 0.0185) ** 2 + ((Z - 0.121) / 0.0098) ** 2 < 1
    dedans = (Z > bas) & (Z < haut) & ~oeil & (np.abs(X) < 0.082)
    alpha = dedans.reshape(h, ss, w, ss).mean(axis=(1, 3))
    # liseré plus sombre sur le bord (filet de laiton)
    bord = np.clip(1 - np.abs(alpha - 0.5) * 2, 0, 1)
    rgb = np.stack([0.86 - 0.3 * bord, 0.66 - 0.25 * bord, 0.3 - 0.12 * bord], -1)
    rgba = np.concatenate([rgb, alpha[..., None]], -1)[::-1]   # Blender lit les pixels de bas en haut
    img = bpy.data.images.get("fortuna_loup") or bpy.data.images.new("fortuna_loup", w, h, alpha=True)
    img.scale(w, h)
    img.pixels.foreach_set(rgba.astype("float32").ravel())
    img.filepath_raw = chemin
    img.file_format = "PNG"
    img.save()
    img.filepath = bpy.path.relpath(chemin)
    return img


import os  # noqa: E402

LOUP = M.get("CdH_Masque_Loup") or M.new("CdH_Masque_Loup")
LOUP.use_nodes = True
nt = LOUP.node_tree
bl = nt.nodes["Principled BSDF"]
tx = next((n for n in nt.nodes if n.type == "TEX_IMAGE"), None) or nt.nodes.new("ShaderNodeTexImage")
tx.image = image_du_loup(os.path.join(os.path.dirname(bpy.data.filepath), "textures", "materiaux", "fortuna_loup.png"))
nt.links.new(tx.outputs["Color"], bl.inputs["Base Color"])
nt.links.new(tx.outputs["Alpha"], bl.inputs["Alpha"])
bl.inputs["Metallic"].default_value = 0.9
bl.inputs["Roughness"].default_value = 0.28
LOUP.surface_render_method = "DITHERED"

coque = ellipsoide(bm, (0, -0.005, 0.11), (0.0868, 0.0978, 0.1182), u=64, v=48)
bmesh.ops.delete(bm, geom=[v for v in coque if not (v.co.y < -0.012 and LOUP_Z0 - 0.01 < v.co.z < LOUP_Z1 + 0.01)],
                 context="VERTS")
uv = bm.loops.layers.uv.verify()
coque_ok = {v for v in coque if v.is_valid}
for f in bm.faces:
    if set(f.verts) & coque_ok:
        f.material_index = 4
        f.smooth = True
        for boucle in f.loops:
            co = boucle.vert.co
            boucle[uv].uv = ((co.x + LOUP_X) / (2 * LOUP_X), (co.z - LOUP_Z0) / (LOUP_Z1 - LOUP_Z0))
# yeux (sous le loup) et sourcils fins
for cote in (-1, 1):
    oeil = ellipsoide(bm, (cote * 0.033, -0.083, 0.121), (0.014, 0.006, 0.006), u=12, v=6)
    sourcil = ellipsoide(bm, (cote * 0.036, -0.08, 0.161 + 0.004), (0.022, 0.004, 0.0028), u=12, v=6,
                         rotation=Matrix.Rotation(cote * -0.18, 3, "Y"))
    for f in {f for v in oeil + sourcil for f in v.link_faces}:
        f.material_index = 2
        f.smooth = True
# lèvres : petite touche rouge
levres = ellipsoide(bm, (0, -0.088, 0.058), (0.018, 0.008, 0.007), u=12, v=6)
for f in {f for v in levres for f in v.link_faces}:
    f.material_index = 3
    f.smooth = True
o_tete = lier("Croupiere_Tete", bm, [PORCELAINE, OR, CHEVEUX, NOEUD, LOUP], racine, COU)
o_tete.modifiers.new("solide", "SOLIDIFY").thickness = 0.0
appliquer(o_tete)


# ------------------------------------------------------------------ bras (peau de squelette)
def bras(nom, points, rayons, coude):
    """`points` en coordonnées du corps ; le pivot de l'objet est l'épaule (premier point)."""
    epaule = Vector(points[0])
    me = bpy.data.meshes.new(nom)
    me.from_pydata([Vector(p) - epaule for p in points], [(i, i + 1) for i in range(len(points) - 1)], [])
    o = O.new(nom, me)
    HUB.collection.objects.link(o)
    o.parent = racine
    o.location = epaule
    o.modifiers.new("peau", "SKIN")
    for i, r in enumerate(rayons):
        me.skin_vertices[0].data[i].radius = (r, r)
    me.skin_vertices[0].data[0].use_root = True
    o.modifiers.new("lisse", "SUBSURF").levels = 2
    appliquer(o)
    # main : ellipsoïde dans l'axe de l'avant-bras
    bm = bmesh.new()
    bm.from_mesh(o.data)
    poignet, bout = Vector(points[-2]) - epaule, Vector(points[-1]) - epaule
    axe = (bout - poignet).normalized()
    rot = axe.to_track_quat("Z", "Y").to_matrix()
    main = ellipsoide(bm, bout + axe * 0.04, (0.034, 0.016, 0.06), u=14, v=10, rotation=rot)
    # gants d'opéra : tout ce qui est au-delà du coude est ganté
    longueur_bras = (Vector(points[coude]) - epaule).length
    for f in bm.faces:
        f.smooth = True
        f.material_index = 1 if (f.calc_center_median().length > longueur_bras * 0.92 or
                                 set(f.verts) & set(main)) else 0
    bm.to_mesh(o.data)
    bm.free()
    o.data.materials.append(ROBE)
    o.data.materials.append(GANTS)
    return o


# droite (−X) : bras tendu vers la roue, paume vers le haut, en geste de présentation
bras("Croupiere_BrasD",
     [(-0.19, 0.0, 1.39), (-0.235, -0.03, 1.27), (-0.27, -0.1, 1.16), (-0.3, -0.24, 1.1), (-0.32, -0.38, 1.1),
      (-0.33, -0.43, 1.11)],
     [0.052, 0.046, 0.04, 0.034, 0.028, 0.026], coude=2)
# gauche (+X) : main posée à la taille
bras("Croupiere_BrasG",
     [(0.19, 0.0, 1.39), (0.225, 0.02, 1.26), (0.245, 0.03, 1.13), (0.19, -0.06, 1.06), (0.13, -0.1, 1.04),
      (0.1, -0.11, 1.04)],
     [0.052, 0.046, 0.04, 0.033, 0.028, 0.026], coude=2)

# ------------------------------------------------------------------ mise en place
dg = HUB.view_layers[0].depsgraph
dg.update()
touche, point, *_ = HUB.ray_cast(dg, Vector((POSITION[0], POSITION[1], 6.0)), Vector((0, 0, -1)))
sol = point.z if touche else 0.0
racine.location = (POSITION[0], POSITION[1], sol)
dx, dy = REGARD[0] - POSITION[0], REGARD[1] - POSITION[1]
racine.rotation_euler = (0, 0, math.atan2(dx, -dy))
racine.scale = (1.12, 1.12, 1.12)   # à l'échelle monumentale de la rotonde (portes de 6 m)
racine["role"] = "Fortuna, la croupière"
print(f"CROUPIÈRE OK (sol à {sol:.2f} m)")
bpy.ops.wm.save_mainfile(compress=True)
