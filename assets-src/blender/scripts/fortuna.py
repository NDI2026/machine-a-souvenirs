"""
Fortuna, la croupière : personnage réaliste généré avec MPFB (MakeHuman pour Blender, ressources CC0).

  Blender -b --python scripts/fortuna.py

Prérequis (une seule fois) : l'extension MPFB et le pack « makehuman_system_assets » (CC0) installés dans
Blender. Produit `Fortuna.blend` (textures embarquées), que `croupiere.py` place dans la rotonde : les autres
membres de l'équipe n'ont donc pas besoin de MPFB.

Croupière glamour : robe de soirée en satin pailleté rouge, ceinture et bijoux dorés, longs cheveux bruns.
Rig « game engine » (os préfixés « Fortuna_ ») posé en contrapposto, bras droit qui présente la roue.
"""

import gzip
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.locationservice import LocationService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

ICI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SORTIE = os.path.join(ICI, "Fortuna.blend")
TEX = os.path.join(ICI, "textures", "fortuna")
os.makedirs(TEX, exist_ok=True)
DATA = LocationService.get_user_data()
SYS_TARGETS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(
    __import__("bl_ext.user_default.mpfb", fromlist=["x"]).__file__))), "mpfb", "data", "targets")

bpy.ops.wm.read_factory_settings(use_empty=True)

# ------------------------------------------------------------------ 1. corps
macro = TargetService.get_default_macro_info_dict()
macro.update(gender=0.0, age=0.5, muscle=0.56, weight=0.47, proportions=1.0, height=0.58, cupsize=0.74,
             firmness=0.85)
macro["race"] = {"asian": 0.12, "caucasian": 0.6, "african": 0.28}
corps = HumanService.create_human(macro_detail_dict=macro, scale=0.1)

RETOUCHES = {   # silhouette et visage : sablier, jambes longues, pommettes hautes, lèvres pleines
    "torso/measure-waist-circ-decr": 0.65, "torso/measure-hips-circ-incr": 0.3, "buttocks/buttocks-volume-incr": 0.45,
    "stomach/stomach-pregnant-decr": 0.5, "torso/measure-underbust-circ-decr": 0.3,
    "legs/measure-upperleg-height-incr": 0.35, "legs/measure-lowerleg-height-incr": 0.3,
    "neck/measure-neck-height-incr": 0.35, "neck/neck-scale-horiz-decr": 0.25,
    "mouth/mouth-upperlip-volume-incr": 0.42, "mouth/mouth-lowerlip-volume-incr": 0.4,
    "mouth/mouth-scale-horiz-incr": 0.15, "mouth/mouth-cupidsbow-incr": 0.5,
    "cheek/l-cheek-bones-incr": 0.5, "cheek/r-cheek-bones-incr": 0.5,
    "cheek/l-cheek-inner-decr": 0.35, "cheek/r-cheek-inner-decr": 0.35,
    "nose/nose-scale-horiz-decr": 0.25, "nose/nose-point-width-decr": 0.4, "nose/nose-point-up": 0.25,
    "chin/chin-width-decr": 0.45, "chin/chin-prominent-incr": 0.2,
    "eyes/l-eye-scale-incr": 0.2, "eyes/r-eye-scale-incr": 0.2,
    "eyes/l-eye-corner2-up": 0.45, "eyes/r-eye-corner2-up": 0.45,
    "head/head-oval": 0.55, "head/head-fat-decr": 0.45, "eyebrows/eyebrows-angle-up": 0.4,
    # expression : demi-sourire, regard de velours, sourcils arqués
    "expression/units/caucasian/mouth-corner-puller": 0.42, "expression/units/caucasian/mouth-elevation": 0.1,
    "expression/units/caucasian/eye-left-slit": 0.22, "expression/units/caucasian/eye-right-slit": 0.22,
    "expression/units/caucasian/eyebrows-left-extern-up": 0.3, "expression/units/caucasian/eyebrows-right-extern-up": 0.3,
}
for cle, poids in RETOUCHES.items():
    TargetService.load_target(corps, os.path.join(SYS_TARGETS, cle + ".target.gz"), weight=poids)


def indices_cible(cle, seuil=0.0):
    """Sommets (indices du maillage de base) déplacés par une cible MakeHuman."""
    res = {}
    with gzip.open(os.path.join(SYS_TARGETS, cle + ".target.gz"), "rt") as f:
        for ligne in f:
            p = ligne.split()
            if len(p) == 4 and not ligne.startswith("#"):
                d = math.dist((0, 0, 0), map(float, p[1:]))
                if d > seuil:
                    res[int(p[0])] = d
    return res


# ------------------------------------------------------------------ 2. peau hâlée et maquillage (peints dans la texture)
def uv_de(obj, indices):
    """UV des coins de faces dont tous les sommets sont dans `indices` (triangles en espace UV)."""
    uv = obj.data.uv_layers.active.data
    tris = []
    for p in obj.data.polygons:
        if all(v in indices for v in p.vertices):
            pts = [tuple(uv[li].uv) for li in p.loop_indices]
            tris.append(pts)
    return tris


def lire(chemin):
    """Image → tableau numpy (lignes de bas en haut, comme les UV)."""
    img = bpy.data.images.load(chemin, check_existing=False)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)


def ecrire(tableau, chemin):
    h, w = tableau.shape[:2]
    img = bpy.data.images.new(os.path.basename(chemin), w, h, alpha=True)
    img.pixels.foreach_set(np.ascontiguousarray(tableau, dtype=np.float32).ravel())
    img.filepath_raw = chemin
    img.file_format = "PNG" if chemin.endswith(".png") else "JPEG"
    img.save()
    bpy.data.images.remove(img)


def flou_boite(m, r):
    for axe in (0, 1):
        c = np.cumsum(np.pad(m, [(r + 1, r) if i == axe else (0, 0) for i in range(2)], mode="edge"), axis=axe)
        n = c.shape[axe]
        m = (np.take(c, range(2 * r + 1, n), axis=axe) - np.take(c, range(0, n - 2 * r - 1), axis=axe)) / (2 * r + 1)
    return m


def masque(tris, taille, flou):
    """Rastérise des polygones UV en masque (0 → 1), adouci par un flou."""
    m = np.zeros((taille, taille), dtype=np.float32)
    for pts in tris:
        for k in range(1, len(pts) - 1):
            (x0, y0), (x1, y1), (x2, y2) = [(u * taille, v * taille) for u, v in (pts[0], pts[k], pts[k + 1])]
            xa, xb = int(max(min(x0, x1, x2), 0)), int(min(max(x0, x1, x2) + 1, taille))
            ya, yb = int(max(min(y0, y1, y2), 0)), int(min(max(y0, y1, y2) + 1, taille))
            d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
            if xa >= xb or ya >= yb or abs(d) < 1e-9:
                continue
            X, Y = np.meshgrid(np.arange(xa, xb) + 0.5, np.arange(ya, yb) + 0.5)
            l0 = ((y1 - y2) * (X - x2) + (x2 - x1) * (Y - y2)) / d
            l1 = ((y2 - y0) * (X - x2) + (x0 - x2) * (Y - y2)) / d
            m[ya:yb, xa:xb][(l0 >= 0) & (l1 >= 0) & (1 - l0 - l1 >= 0)] = 1.0
    for _ in range(3):
        m = flou_boite(m, max(1, int(flou)))
    return m


peau = lire(os.path.join(DATA, "skins", "young_caucasian_female", "young_lightskinned_female_diffuse.png"))[..., :3]
N = peau.shape[0]
# hâle doré : on assombrit et réchauffe la carnation claire
peau = np.clip(peau ** 1.18 * np.array([0.93, 0.74, 0.58]) * 1.02, 0, 1)

levres = {**indices_cible("mouth/mouth-upperlip-volume-incr", 0.002), **indices_cible("mouth/mouth-lowerlip-volume-incr", 0.002)}
m_levres = masque(uv_de(corps, levres), N, 3)
rouge = np.array([0.42, 0.015, 0.04])
peau = peau * (1 - 0.88 * m_levres[..., None]) + rouge * 0.88 * m_levres[..., None] * (0.55 + 0.45 * peau.mean(-1, keepdims=True) / peau.mean())

paupieres = {}
for c in ("l-eye-eyefold-down", "r-eye-eyefold-down"):
    paupieres.update(indices_cible("eyes/" + c, 0.002))
m_yeux = masque(uv_de(corps, paupieres), N, 4)
fard = np.array([0.2, 0.1, 0.07])   # fard bronze sur la paupière mobile
peau = peau * (1 - 0.5 * m_yeux[..., None]) + fard * 0.5 * m_yeux[..., None]

pommettes = {**indices_cible("cheek/l-cheek-bones-incr", 0.004), **indices_cible("cheek/r-cheek-bones-incr", 0.004)}
m_joues = masque(uv_de(corps, pommettes), N, 14)
peau = peau * (1 - 0.18 * m_joues[..., None]) + np.array([0.75, 0.3, 0.28]) * 0.18 * m_joues[..., None]

chemin_peau = os.path.join(TEX, "fortuna_peau.jpg")
ecrire(np.concatenate([np.clip(peau, 0, 1), np.ones((N, N, 1))], -1), chemin_peau)

# cheveux : atlas de mèches (4 variantes côte à côte), fins brins bruns à reflets chauds, pointes effilées
rng = np.random.default_rng(2046)
H_, W_ = 1024, 512
meches = np.zeros((H_, W_, 4), dtype=np.float32)
v = np.linspace(0, 1, H_)[:, None]   # 0 = racine (les lignes sont stockées de bas en haut, comme les UV)
for variante in range(4):
    x0 = variante * W_ // 4
    for _ in range(150):
        cx = rng.uniform(4, W_ // 4 - 4)
        larg = rng.uniform(0.8, 2.2)
        onde = rng.uniform(0, 2.5) * np.sin(v * rng.uniform(4, 9) + rng.uniform(0, 6))
        fin = rng.uniform(0.75, 1.0)   # longueur du brin
        xs = np.arange(W_ // 4)[None, :]
        brin = np.exp(-((xs - cx - onde) / larg) ** 2) * (v < fin) * (1 - np.clip((v - fin + 0.15) / 0.15, 0, 1))
        teinte = np.array([0.17, 0.095, 0.058]) * rng.uniform(0.55, 1.5)   # brun chocolat, reflets cuivrés
        zone = meches[:, x0:x0 + W_ // 4]
        a_ = np.clip(brin, 0, 1)[..., None]
        zone[..., :3] = zone[..., :3] * (1 - a_) + teinte * a_
        zone[..., 3:] = np.maximum(zone[..., 3:], a_)
meches[..., :3] = np.where(meches[..., 3:] > 0.01, meches[..., :3], np.array([0.1, 0.055, 0.034]))
# masse de cheveux sous les brins : la mèche reste dense vue de loin (le site détoure par seuil d'opacité)
fond = 0.5 * (1 - np.clip((v - 0.7) / 0.3, 0, 1))
meches[..., 3] = np.clip(np.maximum(meches[..., 3] * 1.6, fond), 0, 1)
chemin_cheveux = os.path.join(TEX, "fortuna_cheveux.png")
ecrire(meches, chemin_cheveux)

# iris noisette (la texture brune d'origine tire sur l'orange)
y = lire(os.path.join(DATA, "eyes", "materials", "brown_eye.png"))
rgb = y[..., :3]
sat = rgb.max(-1) - rgb.min(-1)
iris = np.clip((sat - 0.12) * 4, 0, 1)[..., None]
y[..., :3] = rgb * (1 - iris) + rgb.mean(-1, keepdims=True) ** 1.25 * np.array([0.62, 0.42, 0.26]) * 1.1 * iris
chemin_yeux = os.path.join(TEX, "fortuna_yeux.png")
ecrire(y, chemin_yeux)

# ------------------------------------------------------------------ 3. rig, yeux, cils, sourcils, cheveux
rig = HumanService.add_builtin_rig(corps, "game_engine")
for t, f in [("Eyes", "eyes/high-poly/high-poly.mhclo"), ("Eyebrows", "eyebrows/eyebrow012/eyebrow012.mhclo"),
             ("Eyelashes", "eyelashes/eyelashes04/eyelashes04.mhclo")]:
    HumanService.add_mhclo_asset(os.path.join(DATA, f), corps, asset_type=t, subdiv_levels=0, material_type="MAKESKIN")


def principled(nom, image=None, couleur=(0.8, 0.8, 0.8), rugosite=0.5, metal=0.0, alpha=False, normal=None):
    mat = bpy.data.materials.new(nom)
    mat.use_nodes = True
    nt = mat.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*couleur, 1)
    b.inputs["Roughness"].default_value = rugosite
    b.inputs["Metallic"].default_value = metal
    if image:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(image, check_existing=True)
        nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
        if alpha:
            nt.links.new(tex.outputs["Alpha"], b.inputs["Alpha"])
            mat.surface_render_method = "DITHERED"
    if normal:
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = bpy.data.images.load(normal, check_existing=True)
        tn.image.colorspace_settings.name = "Non-Color"
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    return mat, b


def image_de(obj):
    for m in obj.data.materials:
        if m and m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type == "TEX_IMAGE" and n.image and "normal" not in n.image.name.lower():
                    return bpy.path.abspath(n.image.filepath)
    return None


peau_mat, b = principled("Fortuna_Peau", chemin_peau, rugosite=0.48)
b.inputs["Subsurface Weight"].default_value = 0.12
b.inputs["Subsurface Radius"].default_value = (1.0, 0.35, 0.2)
b.inputs["Coat Weight"].default_value = 0.08   # peau légèrement satinée (huile)
for o in list(rig.children):
    if o.type != "MESH":
        continue
    if o == corps:
        nouveau = peau_mat
    elif "high-poly" in o.name:
        nouveau, _ = principled("Fortuna_Yeux", chemin_yeux, rugosite=0.08,
                                alpha=True)
    else:   # cils, sourcils
        nouveau, _ = principled(f"Fortuna_{o.name.split('.')[-1]}", image_de(o), couleur=(0.02, 0.015, 0.01),
                                rugosite=0.6, alpha=True)
    o.data.materials.clear()
    o.data.materials.append(nouveau)


# ------------------------------------------------------------------ 4. figer les formes (cibles, aides masquées)
def figer(o, garder_armature=True):
    """Remplace le maillage par sa version évaluée (cibles, masques, pose) en gardant groupes et UV."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    ancien = o.data
    o.modifiers.clear()
    o.shape_key_clear() if o.data.shape_keys else None
    o.data = me
    bpy.data.meshes.remove(ancien)
    if garder_armature:
        mod = o.modifiers.new("Armature", "ARMATURE")
        mod.object = rig


for o in rig.children:
    if o.type == "MESH":
        figer(o)
corps.name = "Fortuna_Corps"
for o in rig.children:
    if o.type == "MESH" and o != corps:
        o.name = "Fortuna_" + o.name.split(".")[-1].replace("high-poly", "Yeux").replace("long01", "Cheveux")
        o.data.name = o.name
for p in corps.data.polygons:
    p.use_smooth = True

# ------------------------------------------------------------------ 5. tenue : projetée sur la peau
from mathutils.bvhtree import BVHTree  # noqa: E402
from mathutils.kdtree import KDTree  # noqa: E402

MW = corps.matrix_world
VG = [g.name for g in corps.vertex_groups]
POS = [MW @ v.co for v in corps.data.vertices]


OS = set(rig.data.bones.keys())


def os_dominant(v):
    meilleur = max((g for g in v.groups if VG[g.group] in OS), key=lambda g: g.weight, default=None)
    return VG[meilleur.group] if meilleur else ""


DOMINANT = [os_dominant(v) for v in corps.data.vertices]


def bvh(os_gardes):
    """Arbre de recherche sur les faces de la peau dont tous les sommets suivent ces os."""
    polys = [list(p.vertices) for p in corps.data.polygons
             if all(any(DOMINANT[i].startswith(o) for o in os_gardes) for i in p.vertices)]
    return BVHTree.FromPolygons(POS, polys)


TRONC = bvh(("spine", "pelvis", "clavicle", "neck"))
BASSIN = bvh(("pelvis", "thigh", "spine_01"))
COU = bvh(("neck", "head"))
TETE = BVHTree.FromObject(corps, bpy.context.evaluated_depsgraph_get())


def hauteur_os(nom, bout="head"):
    b = rig.data.bones[nom]
    return (rig.matrix_world @ getattr(b, bout + "_local")).z


# tétons : points les plus avancés (−Y) du buste, de part et d'autre
buste = [p for p, d in zip(POS, DOMINANT) if d.startswith("spine_03") or d.startswith("spine_02")]
TETONS = [min((p for p in buste if p.x * cote > 0.03), key=lambda p: p.y) for cote in (-1, 1)]
Z_SEIN = sum(t.z for t in TETONS) / 2
Z_HANCHE = hauteur_os("pelvis") + 0.035
Z_ENTREJAMBE = min(p.z for p, d in zip(POS, DOMINANT) if d == "pelvis")
print("REPÈRES", [tuple(round(c, 3) for c in t) for t in TETONS], round(Z_HANCHE, 3), round(Z_ENTREJAMBE, 3))


def dans_polygone(x, y, poly):
    dedans = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            dedans = not dedans
    return dedans


def patch(nom, poly, arbre, sens, pas=0.0045, ecart=0.0035, epaisseur=0.0025):
    """Pièce de tissu : le polygone (x, z) est projeté sur la peau, vue de face (sens=+1) ou de dos (−1)."""
    xs, zs = [p[0] for p in poly], [p[1] for p in poly]
    nx, nz = int((max(xs) - min(xs)) / pas) + 2, int((max(zs) - min(zs)) / pas) + 2
    bm = bmesh.new()
    grille = {}
    uv_l = bm.loops.layers.uv.new("UVMap")
    for i in range(nx):
        for k in range(nz):
            x, z = min(xs) + i * pas, min(zs) + k * pas
            if not dans_polygone(x, z, poly):
                continue
            hit, n, *_ = arbre.ray_cast(Vector((x, -sens * 1.0, z)), Vector((0, sens, 0)))
            if hit is not None:
                grille[i, k] = bm.verts.new(hit + n * ecart)
    for (i, k), v in grille.items():
        q = [grille.get(c) for c in ((i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1))]
        if all(q):
            f = bm.faces.new(q if sens > 0 else q[::-1])
            for l in f.loops:
                l[uv_l].uv = ((l.vert.co.x + 0.5) * 6, l.vert.co.z * 6)
    return tissu(nom, bm, epaisseur)


def anneau_sur(nom, arbre, z, centre, rayon_tube, ecart=0.003, n=64, inclinaison=0.0):
    """Lien ou bandeau autour du corps à la hauteur z (projection radiale depuis l'extérieur)."""
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        d = Vector((math.cos(t), math.sin(t), 0))
        zz = z + inclinaison * -math.sin(t)
        hit, nn, *_ = arbre.ray_cast(Vector((centre.x, centre.y, zz)) + d * 0.6, -d)
        if hit is not None:
            pts.append(hit + nn * (ecart + rayon_tube))
    return tube(nom, pts, rayon_tube, ferme=True)


def tube(nom, pts, rayon, ferme=False):
    cu = bpy.data.curves.new(nom, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = rayon
    cu.bevel_resolution = 1
    sp = cu.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts):
        p.co = (*c, 1)
    sp.use_cyclic_u = ferme
    o = bpy.data.objects.new(nom, cu)
    bpy.context.scene.collection.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bpy.data.objects.remove(o)
    bpy.data.curves.remove(cu)
    ob = bpy.data.objects.new(nom, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def tissu(nom, bm, epaisseur):
    me = bpy.data.meshes.new(nom)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(nom, me)
    bpy.context.scene.collection.objects.link(o)
    mod = o.modifiers.new("Epaisseur", "SOLIDIFY")
    mod.thickness = epaisseur
    mod.offset = -1
    mod.use_rim = True
    dg = bpy.context.evaluated_depsgraph_get()
    me2 = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear()
    o.data = me2
    bpy.data.meshes.remove(me)
    for p in me2.polygons:
        p.use_smooth = True
    return o


pieces_sequins, pieces_or = [], []
# robe de soirée à sequins : bustier au décolleté en cœur, bretelles dorées nouées à la nuque,
# ceinture d'or, jupe évasée jusqu'au genou fendue sur la jambe gauche


def enveloppe(points):
    """Enveloppe convexe 2D (chaîne monotone) : le tissu passe par-dessus les creux (décolleté, entre les jambes)."""
    pts = sorted(set(points))
    if len(pts) < 3:
        return pts
    def croix(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    bas, haut = [], []
    for p in pts:
        while len(bas) >= 2 and croix(bas[-2], bas[-1], p) <= 0:
            bas.pop()
        bas.append(p)
    for p in reversed(pts):
        while len(haut) >= 2 and croix(haut[-2], haut[-1], p) <= 0:
            haut.pop()
        haut.append(p)
    return bas[:-1] + haut[:-1]


def rayon_enveloppe(env, centre, theta):
    """Distance du centre au bord de l'enveloppe dans la direction theta."""
    d = (math.cos(theta), math.sin(theta))
    meilleur = 0.0
    for (x1, y1), (x2, y2) in zip(env, env[1:] + env[:1]):
        ex, ey = x2 - x1, y2 - y1
        den = d[0] * ey - d[1] * ex
        if abs(den) < 1e-12:
            continue
        ox, oy = x1 - centre[0], y1 - centre[1]
        t = (ox * ey - oy * ex) / den
        u = (ox * d[1] - oy * d[0]) / den
        if t > 0 and -1e-6 <= u <= 1 + 1e-6:
            meilleur = max(meilleur, t)
    return meilleur


def coupe(z, os_gardes, epaisseur=0.012):
    """Coupe horizontale du corps (os choisis) : enveloppe convexe et centre."""
    pts = [(p.x, p.y) for p, d in zip(POS, DOMINANT)
           if abs(p.z - z) < epaisseur and any(d.startswith(o) for o in os_gardes)]
    env = enveloppe(pts)
    xs, ys = [p[0] for p in env], [p[1] for p in env]
    return env, ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2)


def anneaux_vers_maillage(nom, anneaux, ouverture=None):
    """Assemble des anneaux de même nombre de points (du haut vers le bas) en un tube de tissu."""
    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")
    vs = [[bm.verts.new(p) for p in anneau] for anneau in anneaux]
    n = len(anneaux[0])
    for k in range(len(vs) - 1):
        for i in range(n):
            j = (i + 1) % n
            if ouverture and ouverture(k, i):
                continue
            f = bm.faces.new((vs[k][i], vs[k][j], vs[k + 1][j], vs[k + 1][i]))
            for l, (uu, vv) in zip(f.loops, ((i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1))):
                l[uv_l].uv = (uu / n * 8, vv / 6)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return tissu(nom, bm, 0.003)


NA = 96   # points par anneau ; theta = −π/2 : face avant (−Y)
THETAS = [-math.pi / 2 + 2 * math.pi * i / NA for i in range(NA)]
Z_TAILLE = min((Z_SEIN - 0.25 + 0.01 * k for k in range(18)),
               key=lambda z: rayon_enveloppe(*coupe(z, ("spine", "pelvis")), -math.pi / 2)
               + rayon_enveloppe(*coupe(z, ("spine", "pelvis")), 0.0))


def haut_bustier(theta):
    """Bord supérieur : décolleté en cœur devant (pointe entre les seins), dos plus bas."""
    x, y = math.cos(theta), math.sin(theta)
    devant = max(0.0, -y)
    coeur = 0.05 * devant * math.exp(-(x / 0.13) ** 2)
    return Z_SEIN - 0.045 + 0.1 * devant ** 0.6 - coeur


# bustier : projeté sur le torse (enveloppe convexe : il couvre le décolleté sans s'y creuser)
anneaux = []
NZ = 16
for k in range(NZ + 1):
    anneau = []
    for theta in THETAS:
        z = haut_bustier(theta) + (Z_TAILLE - 0.01 - haut_bustier(theta)) * k / NZ
        env, centre = coupe(z, ("spine", "pelvis"))
        r = rayon_enveloppe(env, centre, theta) + 0.006
        anneau.append(Vector((centre[0] + r * math.cos(theta), centre[1] + r * math.sin(theta), z)))
    anneaux.append(anneau)
pieces_sequins.append(anneaux_vers_maillage("Fortuna_Robe_Bustier", anneaux))
pieces_or.append(anneau_sur("Fortuna_Robe_Ceinture", TRONC, Z_TAILLE, Vector((0, 0.0, 0)), 0.006, ecart=0.008))

# jupe : de la hanche au-dessus du genou, évasée, fendue devant sur la jambe gauche
Z_GENOU = hauteur_os("calf_l") + 0.07
Z_JUPE = Z_TAILLE + 0.012   # la jupe part de la taille (sous la ceinture), sans marche aux hanches
NJ = 18
anneaux, rayons_prec = [], None
for k in range(NJ + 1):
    u = k / NJ
    z = Z_JUPE + (Z_GENOU - Z_JUPE) * u
    env, centre = coupe(z, ("pelvis", "thigh", "spine", "calf"))
    rayons = [rayon_enveloppe(env, centre, t) + 0.007 + 0.035 * u ** 1.6 for t in THETAS]
    if rayons_prec:   # une jupe ne rentre jamais vers le bas
        rayons = [max(r, rp) for r, rp in zip(rayons, rayons_prec)]
    rayons_prec = rayons
    anneaux.append([Vector((centre[0] + r * math.cos(t), centre[1] + r * math.sin(t), z))
                    for r, t in zip(rayons, THETAS)])
fente = math.atan2(-0.95, 0.32)   # devant, côté jambe gauche (+X)


def dans_fente(k, i):
    ecart_angle = abs((THETAS[i] - fente + math.pi) % (2 * math.pi) - math.pi)
    return k >= NJ * 0.45 and ecart_angle < 0.05 + 0.12 * (k / NJ - 0.45)


jupe = anneaux_vers_maillage("Fortuna_Robe_Jupe", anneaux, dans_fente)
pieces_sequins.append(jupe)

cou_z = hauteur_os("neck_01") + 0.045
for t in TETONS:
    c = 1 if t.x > 0 else -1
    a = Vector((t.x + c * 0.01, 0, haut_bustier(math.atan2(t.y, t.x)) - 0.005))
    b_ = Vector((c * 0.045, 0, cou_z))
    pts = []
    for i in range(13):
        u = i / 12
        x, z = a.x + (b_.x - a.x) * u, a.z + (b_.z - a.z) * u
        hit, n, *_ = TETE.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))
        if hit is not None:
            pts.append(hit + n * 0.006)
    pieces_or.append(tube(f"Fortuna_Bretelle_{'G' if c > 0 else 'D'}", pts, 0.0028))
centre_cou = sum((p for p, d in zip(POS, DOMINANT) if d == "neck_01"), Vector()) / max(1, DOMINANT.count("neck_01"))
pieces_or.append(anneau_sur("Fortuna_RasDeCou", bvh(("neck_01", "head", "spine_03")), hauteur_os("neck_01") + 0.045,
                            centre_cou, 0.0045,
                            ecart=0.0015))

# bracelets manchettes et sandales dorées
for c, cote in ((1, "l"), (-1, "r")):
    poignet = rig.matrix_world @ rig.data.bones[f"hand_{cote}"].head_local
    avb = bvh((f"lowerarm_{cote}", f"hand_{cote}"))
    pts = []
    axe = (poignet - rig.matrix_world @ rig.data.bones[f"lowerarm_{cote}"].head_local).normalized()
    base1 = axe.orthogonal().normalized()
    base2 = axe.cross(base1)
    for i in range(48):
        t = 2 * math.pi * i / 48
        d = base1 * math.cos(t) + base2 * math.sin(t)
        hit, n, *_ = avb.ray_cast(poignet - axe * 0.035 + d * 0.2, -d)
        if hit is not None:
            pts.append(hit + n * 0.007)
    pieces_or.append(tube(f"Fortuna_Manchette_{cote}", pts, 0.008, ferme=True))
    cheville = rig.matrix_world @ rig.data.bones[f"foot_{cote}"].head_local
    pied = bvh((f"foot_{cote}", f"ball_{cote}", f"calf_{cote}"))
    pieces_or.append(anneau_sur(f"Fortuna_Sandale_Cheville_{cote}", pied, cheville.z - 0.005, cheville, 0.004, n=48))
    orteils = rig.matrix_world @ rig.data.bones[f"ball_{cote}"].head_local
    pieces_or.append(anneau_sur(f"Fortuna_Sandale_Orteils_{cote}", pied, orteils.z + 0.012,
                                Vector((orteils.x, orteils.y - 0.01, 0)), 0.005, n=48))
    bm = bmesh.new()   # semelle
    grille = {}
    for i in range(12):
        for k in range(36):
            x, y = cheville.x - 0.05 + i * 0.0085, cheville.y + 0.06 - k * 0.0085
            hit, n, *_ = pied.ray_cast(Vector((x, y, -0.2)), Vector((0, 0, 1)))
            if hit is not None and hit.z < 0.03:
                grille[i, k] = bm.verts.new(Vector((hit.x, hit.y, -0.004)))
    for (i, k) in list(grille):
        q = [grille.get(c2) for c2 in ((i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1))]
        if all(q):
            bm.faces.new(q[::-1])
    pieces_or.append(tissu(f"Fortuna_Sandale_Semelle_{cote}", bm, -0.012))

# chevelure : ~1100 mèches plantées sur le cuir chevelu (raie sur le côté), qui retombent avec la gravité
# et glissent sur la tête, les épaules et le dos (collision avec la peau) ; chaque mèche est un ruban texturé
tete_os = rig.data.bones["head"]
C_TETE = rig.matrix_world @ (tete_os.head_local + (tete_os.tail_local - tete_os.head_local) * 0.5)
CORPS_BVH = BVHTree.FromPolygons(POS, [list(p.vertices) for p in corps.data.polygons])
RAIE_X = 0.025   # raie sur son côté gauche


def cuir_chevelu(p):
    d = (p - C_TETE).normalized()
    h = math.hypot(d.x, d.y) + 1e-6
    devant, derriere = max(0.0, -d.y) / h, max(0.0, d.y) / h
    return math.asin(max(-1.0, min(1.0, d.z))) > -0.3 + 0.66 * devant ** 1.1 - 0.3 * derriere ** 1.5


faces_cuir = [p for p in corps.data.polygons
              if all(DOMINANT[i] == "head" for i in p.vertices) and cuir_chevelu(MW @ p.center)]
# le cuir chevelu est teinté sous les cheveux (aucune peau claire entre les mèches)
m_cuir = masque(uv_de(corps, {i for p in faces_cuir for i in p.vertices}), N, 6)
peau_img = lire(chemin_peau)
peau_img[..., :3] = peau_img[..., :3] * (1 - m_cuir[..., None]) + np.array([0.1, 0.055, 0.034]) * m_cuir[..., None]
ecrire(peau_img, chemin_peau)
bpy.data.images[os.path.basename(chemin_peau)].reload()

aires = np.array([p.area for p in faces_cuir])
choix = rng.choice(len(faces_cuir), size=1300, p=aires / aires.sum())
bm = bmesh.new()
uv_l = bm.loops.layers.uv.new("UVMap")
SEGMENTS = 12
for n_, fi in enumerate(choix):
    f = faces_cuir[fi]
    vs = [POS[i] for i in f.vertices]
    w = rng.dirichlet(np.ones(len(vs)))
    racine = sum((v_ * float(wi) for v_, wi in zip(vs, w)), Vector())
    normale = (MW.to_3x3() @ f.normal).normalized()
    d = (racine - C_TETE).normalized()
    devant = max(0.0, -d.y) / (math.hypot(d.x, d.y) + 1e-6)
    cote = 1.0 if racine.x > RAIE_X else -1.0
    direction = (normale * 0.35 + Vector((cote * 0.3, 0.45 * devant + 0.15, 0.2))).normalized()
    longueur = rng.uniform(0.5, 0.62) * (1 - 0.15 * devant)
    pas = longueur / SEGMENTS
    volume = rng.uniform(0.004, 0.014)
    points = [racine + normale * 0.002]
    for k in range(SEGMENTS):
        direction = (direction + Vector((0, 0, -0.8)) + Vector(rng.normal(0, 0.04, 3))).normalized()
        p = points[-1] + direction * pas
        loc, nrm, _, dist = CORPS_BVH.find_nearest(p)
        if loc is not None and (p - loc).dot(nrm) < volume:   # glisse sur la peau, sans la traverser
            p = loc + nrm * volume
        direction = (p - points[-1]).normalized()
        points.append(p)
    variante = int(rng.integers(4))
    largeur = rng.uniform(0.024, 0.034)
    paires = []
    for k, p in enumerate(points):
        t = k / SEGMENTS
        tangente = (points[min(k + 1, SEGMENTS)] - points[max(k - 1, 0)]).normalized()
        dehors = Vector((p.x - C_TETE.x, p.y - C_TETE.y, 0 if p.z < C_TETE.z - 0.1 else p.z - C_TETE.z)).normalized()
        travers = tangente.cross(dehors).normalized() * largeur * (1 - 0.45 * t) / 2
        paires.append((bm.verts.new(p - travers), bm.verts.new(p + travers)))
    for k in range(SEGMENTS):
        a1, b1 = paires[k]
        a2, b2 = paires[k + 1]
        face = bm.faces.new((a1, b1, b2, a2))
        u0, u1 = variante / 4, (variante + 1) / 4
        for l, uv in zip(face.loops, ((u0, k / SEGMENTS), (u1, k / SEGMENTS), (u1, (k + 1) / SEGMENTS),
                                      (u0, (k + 1) / SEGMENTS))):
            l[uv_l].uv = uv
me = bpy.data.meshes.new("Fortuna_Cheveux")
bm.to_mesh(me)
bm.free()
cheveux = bpy.data.objects.new("Fortuna_Cheveux", me)
bpy.context.scene.collection.objects.link(cheveux)
for p in me.polygons:
    p.use_smooth = True
cheveux_mat, bc = principled("Fortuna_Cheveux", chemin_cheveux, rugosite=0.42, alpha=True)
bc.inputs["Specular IOR Level"].default_value = 0.2
bc.inputs["Roughness"].default_value = 0.5
me.materials.append(cheveux_mat)

# matières
sequins, b = principled("Fortuna_Sequins", couleur=(0.3, 0.006, 0.02), rugosite=0.4, metal=0.45)   # satin pailleté
bijoux, _ = principled("Fortuna_Or", couleur=(0.95, 0.72, 0.36), rugosite=0.22, metal=1.0)
for liste, mat in ((pieces_sequins, sequins), (pieces_or, bijoux)):
    for o in liste:
        o.data.materials.clear()
        o.data.materials.append(mat)

# poids de peau : chaque pièce suit les os du sommet de peau le plus proche
kd = KDTree(len(POS))
for i, p in enumerate(POS):
    kd.insert(p, i)
kd.balance()
for o in pieces_sequins + pieces_or + [cheveux]:
    for nom in VG:
        o.vertex_groups.new(name=nom)
    for v in o.data.vertices:
        if o == jupe:
            # la jupe suit le bassin en haut, puis chaque cuisse de son côté vers l'ourlet
            co = o.matrix_world @ v.co
            jambes = 0.85 * min(1.0, max(0.0, (Z_JUPE - co.z) / (Z_JUPE - Z_GENOU)))
            gauche = min(1.0, max(0.0, (co.x + 0.07) / 0.14))
            poids = {"thigh_l": jambes * gauche, "thigh_r": jambes * (1 - gauche)}
            for g in corps.data.vertices[kd.find(co)[1]].groups:   # en haut : comme la peau dessous
                if VG[g.group] in OS:
                    poids[VG[g.group]] = poids.get(VG[g.group], 0.0) + g.weight * (1 - jambes)
            for nom, w in poids.items():
                if w > 0:
                    o.vertex_groups[nom].add([v.index], w, "REPLACE")
            continue
        if o == cheveux:
            # racines sur la tête ; les longueurs suivent le haut du dos (elles ne fouettent pas quand elle tourne la tête)
            t = (v.index // 2 % (SEGMENTS + 1)) / SEGMENTS
            dos = min(1.0, max(0.0, (t - 0.3) / 0.4))
            for nom, w in (("head", 1 - dos), ("spine_03", dos)):
                if w > 0:
                    o.vertex_groups[nom].add([v.index], w, "REPLACE")
            continue
        source = corps.data.vertices[kd.find(o.matrix_world @ v.co)[1]]
        for g in source.groups:
            if VG[g.group] in OS:
                o.vertex_groups[g.group].add([v.index], g.weight, "REPLACE")
    o.parent = rig
    mod = o.modifiers.new("Armature", "ARMATURE")
    mod.object = rig

# ------------------------------------------------------------------ 6. pose : contrapposto, elle présente la roue
def orienter(nom, direction, roulis=0.0):
    """Oriente l'os (son axe Y) vers une direction du monde (elle regarde vers −Y, sa droite est en −X)."""
    bpy.context.view_layer.update()
    pb = rig.pose.bones[nom]
    m = pb.matrix.copy()
    q = m.to_3x3().col[1].normalized().rotation_difference(Vector(direction).normalized())
    r = q.to_matrix() @ m.to_3x3()
    if roulis:
        r = Matrix.Rotation(roulis, 3, r.col[1]) @ r
    nouveau = r.to_4x4()
    nouveau.translation = m.translation
    pb.matrix = nouveau


for nom, d, roulis in [
    ("thigh_r", (0.035, 0.0, -1), 0), ("thigh_l", (-0.07, -0.2, -1), 0), ("calf_l", (0.0, 0.08, -1), 0),
    ("upperarm_r", (-0.42, -0.28, -0.86), 0), ("lowerarm_r", (-0.42, -0.86, -0.1), 0),
    ("hand_r", (-0.38, -0.9, 0.0), -1.3),
    ("upperarm_l", (0.5, 0.22, -0.84), 0), ("lowerarm_l", (-0.62, -0.25, -0.75), 0), ("hand_l", (-0.45, -0.3, -0.84), 0),
]:
    orienter(nom, d, roulis)
for nom, r in {"pelvis": (0, 0.06, 0), "spine_02": (0, -0.04, 0), "head": (0.02, 0.0, 0.1)}.items():
    rig.pose.bones[nom].rotation_mode = "XYZ"
    rig.pose.bones[nom].rotation_euler = Euler(r)

# ------------------------------------------------------------------ 7. la pose devient la pose de repos (glTF)
for o in rig.children:
    if o.type == "MESH":
        figer(o)
bpy.context.view_layer.update()
poses = {pb.name: pb.matrix.copy() for pb in rig.pose.bones}
bpy.context.view_layer.objects.active = rig
with bpy.context.temp_override(active_object=rig, object=rig, selected_objects=[rig], selected_editable_objects=[rig]):
    bpy.ops.object.mode_set(mode="EDIT")
    for eb in rig.data.edit_bones:   # la pose devient le repos (équivalent de « Apply Pose as Rest Pose »)
        eb.matrix = poses[eb.name]
    bpy.ops.object.mode_set(mode="OBJECT")
for pb in rig.pose.bones:
    pb.matrix_basis = Matrix.Identity(4)
for b in rig.data.bones:   # les groupes de sommets suivent le renommage
    b.name = "Fortuna_" + b.name
rig.name = rig.data.name = "Fortuna_Rig"
racine = bpy.data.objects.new("Croupiere", None)
bpy.context.scene.collection.objects.link(racine)
rig.parent = racine
col = bpy.data.collections.new("Fortuna")
bpy.context.scene.collection.children.link(col)
for o in [racine, rig, *rig.children]:
    for c in o.users_collection:
        c.objects.unlink(o)
    col.objects.link(o)
for o in list(bpy.context.scene.objects):
    if o.users_collection and o.users_collection[0] != col:
        bpy.data.objects.remove(o)
racine["role"] = "Fortuna, la croupière (MPFB, CC0)"
bpy.ops.file.make_paths_relative()
bpy.ops.wm.save_as_mainfile(filepath=SORTIE, compress=True, relative_remap=True)
tris = sum(len(o.data.loop_triangles) if (o.data.calc_loop_triangles() or True) else 0
           for o in col.objects if o.type == "MESH")
print(f"FORTUNA OK : {len(col.objects)} objets, {tris} triangles")
