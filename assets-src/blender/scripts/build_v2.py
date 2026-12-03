"""
Machine à Souvenirs · construit Musée3D_v2.blend à partir de Musée3D_v1.blend.

  /Applications/Blender.app/Contents/MacOS/Blender -b Musée3D_v1.blend \
      --python scripts/build_v2.py

Le script est rejouable : il repart toujours de la v1 et ne la modifie jamais.

Scène « Hub »
  · numéros de la roue remplacés par les logos des salles (textures/roue_pictos.png) ;
  · un médaillon-logo au cœur de la lunette de chaque porte ;
  · matériaux de lunette et de halo propres à chaque porte, pour pouvoir n'en allumer qu'une ;
  · une lumière « Signal_<salle> » au-dessus de chaque porte (désignation par la bille) ;
  · éclairage tamisé.
Scène « Salle »
  · gabarit unique pour toutes les salles : couloir voûté (frise 2006 → 2046), arche d'entrée,
    galerie à pilastres, 8 socles (Socle_1..8, ancre Ancre_i au sommet), médaillon de salle.
"""

import json
import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(ICI)
TEXTURES = os.path.join(RACINE, "textures")
SORTIE = os.path.join(RACINE, "Musée3D_v2.blend")

ROUE = json.load(open(os.path.join(TEXTURES, "roue.json")))
ATLAS_ORDRE = ["planete", "espace", "mobilite", "numerique", "societe", "loisirs", "zero"]
# angle de chaque porte dans le hub (degrés, depuis +X, sens trigonométrique)
PORTES = {
    "mobilite": 0,
    "espace": 45,
    "zero": 90,
    "planete": 135,
    "loisirs": 180,
    "societe": 225,
    "numerique": 315,
}

M = bpy.data.materials


# ---------------------------------------------------------------- utilitaires
def lien(obj, coll):
    coll.objects.link(obj)
    return obj


def objet_bmesh(nom, bm, mat, coll, uv_densite=None):
    me = bpy.data.meshes.new(nom)
    if uv_densite:
        uv_boite(bm, uv_densite)
    bm.to_mesh(me)
    bm.free()
    for m in mat if isinstance(mat, (list, tuple)) else [mat]:
        me.materials.append(m)
    ob = bpy.data.objects.new(nom, me)
    return lien(ob, coll)


def uv_boite(bm, densite):
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            co = l.vert.co
            if ax == 0:
                l[uv].uv = (co.y * densite, co.z * densite)
            elif ax == 1:
                l[uv].uv = (co.x * densite, co.z * densite)
            else:
                l[uv].uv = (co.x * densite, co.y * densite)


def boite(nom, taille, centre, mat, coll, rot_z=0.0, uv=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(taille), verts=bm.verts)
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(rot_z, 3, "Z"), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(centre), verts=bm.verts)
    return objet_bmesh(nom, bm, mat, coll, uv)


def ajouter_boite(bm, taille, centre, rot=None):
    tmp = bmesh.ops.create_cube(bm, size=1.0)["verts"]
    bmesh.ops.scale(bm, vec=Vector(taille), verts=tmp)
    if rot is not None:
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=rot, verts=tmp)
    bmesh.ops.translate(bm, vec=Vector(centre), verts=tmp)


def cylindre(nom, rayon, hauteur, centre, mat, coll, seg=32, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=rayon, radius2=rayon, depth=hauteur)
    if rot is not None:
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=rot, verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(centre), verts=bm.verts)
    return objet_bmesh(nom, bm, mat, coll)


def arche(bm, largeur, h_pied, epaisseur, profondeur, seg=20):
    """Cadre d'arche en plein cintre dans le plan XZ (centré en x=0, posé sur z=0)."""
    r = largeur / 2
    for sx in (-1, 1):
        ajouter_boite(bm, (epaisseur, profondeur, h_pied), (sx * (r + epaisseur / 2), 0, h_pied / 2))
    rm = r + epaisseur / 2
    corde = 2 * rm * math.sin(math.pi / seg / 2) * 1.08
    for i in range(seg):
        a = math.pi * (i + 0.5) / seg
        x, z = rm * math.cos(a), h_pied + rm * math.sin(a)
        ajouter_boite(bm, (corde, profondeur, epaisseur), (x, 0, z), Matrix.Rotation(-(a - math.pi / 2), 3, "Y"))


def panneau_arche(bm, largeur, h_pied, seg=24):
    """Panneau plein en forme d'arche dans le plan XZ (fond de niche)."""
    r = largeur / 2
    pts = [(-r, 0.0), (r, 0.0)]
    pts += [(r * math.cos(math.pi * i / seg), h_pied + r * math.sin(math.pi * i / seg)) for i in range(seg + 1)]
    pts.append((-r, 0.0))
    vs = [bm.verts.new((x, 0.0, z)) for x, z in pts[1:-1]]
    vs.insert(0, bm.verts.new((-r, 0.0, 0.0)))
    bm.faces.new(vs)


def texte(nom, contenu, taille, centre, mat, coll, police=None, prof=0.01, rot=(math.pi / 2, 0, 0)):
    cu = bpy.data.curves.new(nom, "FONT")
    cu.body = contenu
    cu.size = taille
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    cu.extrude = prof
    if police:
        cu.font = police
    tmp = bpy.data.objects.new(nom + "_tmp", cu)
    coll.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    coll.objects.unlink(tmp)
    bpy.data.objects.remove(tmp)
    me.materials.clear()
    me.materials.append(mat)
    ob = bpy.data.objects.new(nom, me)
    ob.location = centre
    ob.rotation_euler = rot
    return lien(ob, coll)


def lumiere(nom, type_, energie, lieu, coll, couleur=(1.0, 0.88, 0.7), **kw):
    data = bpy.data.lights.new(nom, type_)
    data.energy = energie
    data.color = couleur
    for k, v in kw.items():
        setattr(data, k, v)
    ob = bpy.data.objects.new(nom, data)
    ob.location = lieu
    return lien(ob, coll)


def viser(ob, cible):
    d = Vector(cible) - ob.location
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def materiau_image(nom, chemin, couleur_fond=None, emission=0.0):
    img = bpy.data.images.load(chemin, check_existing=True)
    img.pack()
    m = bpy.data.materials.new(nom)
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.interpolation = "Linear"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    bsdf.inputs["Roughness"].default_value = 0.4
    if emission:
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission
    m.surface_render_method = "DITHERED"
    return m


def dupliquer_materiau(nom_src, nom):
    m = M[nom_src].copy()
    m.name = nom
    return m


def regler_emission(m, force, couleur=None):
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Emission Strength"].default_value = force
    if couleur:
        b.inputs["Emission Color"].default_value = (*couleur, 1.0)


# --------------------------------------------------------------- 0. textures
for img in bpy.data.images:
    if img.source == "GENERATED":
        chemin = os.path.join(TEXTURES, img.name + ".png")
        img.filepath_raw = chemin
        img.file_format = "PNG"
        img.save()
        img.source = "FILE"
        img.pack()

hub = bpy.data.scenes["Scene"]
hub.name = "Hub"
col_roulette = bpy.data.collections["Hub_Roulette"]
col_portes = bpy.data.collections["Hub_Portes"]
col_lum = bpy.data.collections["Hub_Eclairage"]

# --------------------------------------------------- 1. la roue : des logos
rotor = bpy.data.objects["Roulette_Rotor"]
bm = bmesh.new()
bm.from_mesh(rotor.data)
idx_ivoire = [i for i, m in enumerate(rotor.data.materials) if m and m.name == "CdH_IvoireMarbre"][0]
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == idx_ivoire], context="FACES")
bm.to_mesh(rotor.data)
bm.free()

mat_roue = materiau_image("CdH_Pictos_Roue", os.path.join(TEXTURES, "roue_pictos.png"))
bm = bmesh.new()
uv = bm.loops.layers.uv.new()
seg, r0, r1, z = 148, 1.955, 2.19, -0.095
anneau_int = [bm.verts.new((r0 * math.cos(2 * math.pi * i / seg), r0 * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)]
anneau_ext = [bm.verts.new((r1 * math.cos(2 * math.pi * i / seg), r1 * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)]
for i in range(seg):
    j = (i + 1) % seg
    f = bm.faces.new((anneau_int[i], anneau_ext[i], anneau_ext[j], anneau_int[j]))
    for l in f.loops:
        l[uv].uv = (l.vert.co.x / 4.4 + 0.5, l.vert.co.y / 4.4 + 0.5)
decal = objet_bmesh("Roulette_Logos", bm, mat_roue, col_roulette)
decal.parent = rotor

# bille posée dans une case « espace » pour la vue de désignation
PAS = 2 * math.pi / 37
case_demo = ROUE.index("espace")
bille = bpy.data.objects["Roulette_Bille"]

# ------------------------------------------- 2. portes : médaillon + signal
mat_atlas = materiau_image("CdH_Pictos_Medaillon", os.path.join(TEXTURES, "pictos_atlas.png"), emission=0.6)
col_signaux = bpy.data.collections.new("Hub_Signaux")
hub.collection.children.link(col_signaux)

for salle, angle in PORTES.items():
    a = math.radians(angle)
    porte = bpy.data.objects[f"Porte_{salle}"]
    halo = bpy.data.objects[f"Porte_{salle}_halo"]
    # matériaux propres à la porte
    lun = dupliquer_materiau("CdH_LunetteLumineuse", f"CdH_Lunette_{salle}")
    hal = dupliquer_materiau("CdH_Halo_Porte", f"CdH_Halo_{salle}")
    for slot in porte.material_slots:
        if slot.material and slot.material.name == "CdH_LunetteLumineuse":
            slot.material = lun
    halo.material_slots[0].material = hal
    lun.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.03, 0.024, 0.014, 1.0)
    regler_emission(lun, 0.06)
    regler_emission(hal, 0.0)

    petite = salle == "zero"
    rayon = 0.2 if petite else 0.3
    zc = 1.62 if petite else 3.72
    rr = 10.24
    pos = Vector((rr * math.cos(a), rr * math.sin(a), zc))
    rot = Matrix.Rotation(a - math.pi / 2, 3, "Z") @ Matrix.Rotation(math.pi / 2, 3, "X")
    # disque laqué + jonc or
    disque = cylindre(f"Medaillon_{salle}", rayon, 0.04, pos, M["CdH_NoirLaque"], col_portes, seg=40, rot=rot)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=40, radius1=rayon + 0.035, radius2=rayon + 0.035, depth=0.07)
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=rot, verts=bm.verts)
    bmesh.ops.translate(bm, vec=pos, verts=bm.verts)
    objet_bmesh(f"Medaillon_{salle}_jonc", bm, M["CdH_OrPatine"], col_portes)
    # face avec le logo (UV dans l'atlas)
    i_atlas = ATLAS_ORDRE.index(salle)
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new()
    bmesh.ops.create_circle(bm, cap_ends=True, segments=40, radius=rayon * 0.92)
    for f in bm.faces:
        for l in f.loops:
            x, y = l.vert.co.x, l.vert.co.y
            l[uvl].uv = ((i_atlas + 0.5 + x / (2 * rayon * 0.92)) / 7, 0.5 + y / (2 * rayon * 0.92))
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=rot, verts=bm.verts)
    normale = Vector((-math.cos(a), -math.sin(a), 0))
    bmesh.ops.translate(bm, vec=pos + normale * 0.025, verts=bm.verts)
    face = objet_bmesh(f"Medaillon_{salle}_logo", bm, mat_atlas, col_portes)
    if face.data.polygons[0].normal.dot(normale) < 0:
        face.data.flip_normals()

    # lumière de désignation au-dessus de la porte
    haut = 3.5 if petite else 6.45
    sig = lumiere(f"Signal_{salle}", "SPOT", 0.0, (7.4 * math.cos(a), 7.4 * math.sin(a), haut + 0.3), col_signaux,
                  spot_size=math.radians(38), spot_blend=0.5, shadow_soft_size=0.15)
    viser(sig, (10.2 * math.cos(a), 10.2 * math.sin(a), 1.4 if petite else 2.6))

# --------------------------------------------------------- 3. tamisé
bpy.data.objects["Lumiere_Oculus"].data.energy = 1700
for o in col_lum.objects:
    if o.name.startswith("Applique_"):
        o.data.energy = 150
    elif o.name.startswith("Pilastre_"):
        o.data.energy = 120
bpy.data.objects["Spot_Roulette"].data.energy = 2000
bpy.data.objects["Spot_Roulette"].data.spot_blend = 0.5
hub.world.node_tree.nodes["Background"].inputs[1].default_value = 0.18


# matières plus mates (retour équipe : trop de reflets) — partagées par la rotonde et la salle
for nom, rugosite in {
    "CdH_OrPatine": 0.46,
    "CdH_NoirLaque": 0.42,
    "CdH_Sol_MarbreNoir": 0.36,
    "CdH_Ecran": 0.45,
    "CdH_IvoireMarbre": 0.5,
    "CdH_RougeRoulette": 0.45,
}.items():
    if nom in M:
        M[nom].node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = rugosite
if "CdH_OrPatine" in M:
    M["CdH_OrPatine"].node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 0.8


def designer(salle, actif=True):
    """Allume la porte désignée (utilisé pour la vue de rendu « désignation »)."""
    regler_emission(M[f"CdH_Lunette_{salle}"], 6.0 if actif else 0.06)
    regler_emission(M[f"CdH_Halo_{salle}"], 3.0 if actif else 0.0)
    bpy.data.objects[f"Signal_{salle}"].data.energy = 3000 if actif else 0.0
    bpy.data.objects[f"Applique_{salle}"].data.energy = 520 if actif else 150


hub["designer"] = "Voir scripts/rendus.py : designer(salle)"

# ======================================================= 4. SCÈNE « Salle »
salle = bpy.data.scenes.new("Salle")
salle.render.engine = hub.render.engine
salle.view_settings.view_transform = hub.view_settings.view_transform
salle.world = hub.world.copy()
salle.world.name = "Monde_Salle"
salle.world.node_tree.nodes["Background"].inputs[1].default_value = 0.2
try:
    salle.eevee.use_raytracing = hub.eevee.use_raytracing
except AttributeError:
    pass

C_COULOIR = bpy.data.collections.new("Salle_Couloir")
C_GALERIE = bpy.data.collections.new("Salle_Galerie")
C_SOCLES = bpy.data.collections.new("Salle_Socles")
C_LUM = bpy.data.collections.new("Salle_Eclairage")
C_DEMO = bpy.data.collections.new("Salle_Previsualisation")
for c in (C_COULOIR, C_GALERIE, C_SOCLES, C_LUM, C_DEMO):
    salle.collection.children.link(c)

OR, NOIR, IVOIRE = M["CdH_OrPatine"], M["CdH_NoirLaque"], M["CdH_IvoireMarbre"]
MUR, SOL, TAPIS = M["CdH_VertTapis_Mur"], M["CdH_Sol_MarbreNoir"], M["CdH_Tapis_Losange"]
ECRAN, VERT = M["CdH_Ecran"], M["CdH_VertProfond"]
OCULUS = dupliquer_materiau("CdH_Oculus", "CdH_Verriere")
regler_emission(OCULUS, 2.2)
LAMPE = M["CdH_LunetteLumineuse"]

try:
    POLICE = bpy.data.fonts.load("/System/Library/Fonts/Supplemental/Bodoni 72.ttc")
except Exception:  # noqa: BLE001 - police facultative
    POLICE = None

# --- couloir : x ∈ [-1.6, 1.6], y ∈ [0, 12]
L_C, Y_C, H_C = 1.6, 12.0, 3.2
boite("Couloir_Sol", (2 * L_C, Y_C, 0.2), (0, Y_C / 2, -0.1), SOL, C_COULOIR)
boite("Couloir_Tapis", (1.5, Y_C, 0.02), (0, Y_C / 2, 0.01), TAPIS, C_COULOIR, uv=1.0)
bm = bmesh.new()
for sx in (-1, 1):
    ajouter_boite(bm, (0.04, Y_C, 0.025), (sx * 0.83, Y_C / 2, 0.012))
objet_bmesh("Couloir_Filets", bm, OR, C_COULOIR)
for sx, nom in ((-1, "G"), (1, "D")):
    boite(f"Couloir_Mur_{nom}", (0.2, Y_C, H_C), (sx * (L_C + 0.1), Y_C / 2, H_C / 2), MUR, C_COULOIR, uv=0.72)
    boite(f"Couloir_Plinthe_{nom}", (0.06, Y_C, 0.28), (sx * (L_C - 0.03), Y_C / 2, 0.14), NOIR, C_COULOIR)
bm = bmesh.new()
for sx in (-1, 1):
    ajouter_boite(bm, (0.05, Y_C, 0.04), (sx * (L_C - 0.025), Y_C / 2, 1.05))
    ajouter_boite(bm, (0.12, Y_C, 0.1), (sx * (L_C - 0.06), Y_C / 2, H_C - 0.05))
objet_bmesh("Couloir_Moulures", bm, OR, C_COULOIR)

# voûte en berceau, côté intérieur
bm = bmesh.new()
seg = 24
rangs = []
for j, y in enumerate((0.0, Y_C)):
    rangs.append([bm.verts.new((L_C * math.cos(math.pi * i / seg), y, H_C + L_C * math.sin(math.pi * i / seg))) for i in range(seg + 1)])
for i in range(seg):
    bm.faces.new((rangs[0][i], rangs[0][i + 1], rangs[1][i + 1], rangs[1][i]))
objet_bmesh("Couloir_Voute", bm, IVOIRE, C_COULOIR)
bm = bmesh.new()
for y in [1.0 + 2.0 * k for k in range(6)]:
    for i in range(seg):
        a = math.pi * (i + 0.5) / seg
        rr = L_C - 0.04
        ajouter_boite(bm, (rr * math.pi / seg * 1.1, 0.12, 0.08), (rr * math.cos(a), y, H_C + rr * math.sin(a)),
                      Matrix.Rotation(-(a - math.pi / 2), 3, "Y"))
objet_bmesh("Couloir_Nervures_Or", bm, OR, C_COULOIR)
boite("Couloir_Fond", (2 * L_C + 0.4, 0.2, H_C + L_C + 0.2), (0, -0.1, (H_C + L_C) / 2), MUR, C_COULOIR, uv=0.72)

# frise des souvenirs : cadres dorés + années
ANNEES = [("2006", -1, 2.0), ("2016", 1, 4.0), ("2026", -1, 6.0), ("2036", 1, 8.0), ("2046", -1, 10.0)]
for annee, sx, y in ANNEES:
    x = sx * (L_C - 0.02)
    rot = Matrix.Rotation(math.pi / 2, 3, "Z")
    bm = bmesh.new()
    for dz, h in ((2.55, 0.06), (1.05, 0.06)):
        ajouter_boite(bm, (1.16, 0.05, h), (0, 0, dz), None)
    for dx in (-0.55, 0.55):
        ajouter_boite(bm, (0.06, 0.05, 1.56), (dx, 0, 1.8), None)
    bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=rot, verts=bm.verts)
    bmesh.ops.translate(bm, vec=(x - sx * 0.02, y, 0), verts=bm.verts)
    objet_bmesh(f"Couloir_Cadre_{annee}", bm, OR, C_COULOIR)
    boite(f"Couloir_Souvenir_{annee}", (0.02, 1.04, 1.44), (x - sx * 0.01, y, 1.8), ECRAN, C_COULOIR)
    boite(f"Couloir_Cartel_{annee}", (0.03, 0.5, 0.2), (x - sx * 0.03, y, 0.8), NOIR, C_COULOIR)
    t = texte(f"Couloir_Annee_{annee}", annee, 0.14, (x - sx * 0.05, y, 0.8), OR, C_COULOIR, POLICE, prof=0.004,
              rot=(math.pi / 2, 0, -sx * math.pi / 2))
# appliques
for k, y in enumerate((1.0, 3.0, 5.0, 7.0, 9.0, 11.0)):
    for sx in (-1, 1):
        if (sx == -1 and y in (3.0, 7.0, 11.0)) or (sx == 1 and y in (1.0, 5.0, 9.0)):
            x = sx * (L_C - 0.12)
            boite(f"Couloir_Applique_{k}_{sx}", (0.1, 0.16, 0.42), (x, y, 2.35), OR, C_COULOIR)
            cylindre(f"Couloir_Globe_{k}_{sx}", 0.07, 0.22, (x - sx * 0.05, y, 2.62), LAMPE, C_COULOIR, seg=16)
            lumiere(f"Couloir_Lumiere_{k}", "POINT", 110, (x - sx * 0.3, y, 2.6), C_LUM, shadow_soft_size=0.2)

# arche d'entrée de la galerie
Y_G0, Y_G1, L_G, H_G = 12.0, 32.0, 6.0, 6.0
bm = bmesh.new()
arche(bm, 2 * L_C - 0.1, H_C, 0.22, 0.5)
bmesh.ops.translate(bm, vec=(0, Y_G0, 0), verts=bm.verts)
objet_bmesh("Galerie_Arche_Entree", bm, OR, C_GALERIE)

# --- galerie : x ∈ [-6, 6], y ∈ [12, 32]
LONG = Y_G1 - Y_G0
boite("Galerie_Sol", (2 * L_G, LONG, 0.2), (0, (Y_G0 + Y_G1) / 2, -0.1), SOL, C_GALERIE)
boite("Galerie_Tapis", (2.2, LONG - 1.0, 0.02), (0, (Y_G0 + Y_G1) / 2 - 0.5, 0.01), TAPIS, C_GALERIE, uv=1.0)
bm = bmesh.new()
for sx in (-1, 1):
    ajouter_boite(bm, (0.05, LONG - 1.0, 0.025), (sx * 1.2, (Y_G0 + Y_G1) / 2 - 0.5, 0.012))
    ajouter_boite(bm, (0.04, LONG - 1.0, 0.02), (sx * (L_G - 0.5), (Y_G0 + Y_G1) / 2, 0.01))
for yy in (Y_G0 + 0.5, Y_G1 - 0.5):
    ajouter_boite(bm, (2 * L_G - 1.0, 0.04, 0.02), (0, yy, 0.01))
objet_bmesh("Galerie_Filets_Sol", bm, OR, C_GALERIE)

# murs (le mur d'entrée a une ouverture à la taille du couloir)
for sx, nom in ((-1, "G"), (1, "D")):
    boite(f"Galerie_Mur_{nom}", (0.3, LONG, H_G), (sx * (L_G + 0.15), (Y_G0 + Y_G1) / 2, H_G / 2), MUR, C_GALERIE, uv=0.72)
boite("Galerie_Mur_Fond", (2 * L_G, 0.3, H_G), (0, Y_G1 + 0.15, H_G / 2), MUR, C_GALERIE, uv=0.72)
for sx in (-1, 1):
    largeur = L_G - L_C
    boite(f"Galerie_Mur_Entree_{sx}", (largeur, 0.3, H_G), (sx * (L_C + largeur / 2), Y_G0 - 0.15, H_G / 2), MUR, C_GALERIE, uv=0.72)
boite("Galerie_Linteau", (2 * L_C, 0.3, H_G - H_C - L_C), (0, Y_G0 - 0.15, (H_G + H_C + L_C) / 2), MUR, C_GALERIE, uv=0.72)

# plinthes + cimaise + corniche
bm = bmesh.new()
for sx in (-1, 1):
    ajouter_boite(bm, (0.08, LONG, 0.4), (sx * (L_G - 0.04), (Y_G0 + Y_G1) / 2, 0.2))
ajouter_boite(bm, (2 * L_G, 0.08, 0.4), (0, Y_G1 - 0.04, 0.2))
objet_bmesh("Galerie_Plinthes", bm, NOIR, C_GALERIE)
bm = bmesh.new()
for sx in (-1, 1):
    ajouter_boite(bm, (0.05, LONG, 0.05), (sx * (L_G - 0.03), (Y_G0 + Y_G1) / 2, 1.2))
    ajouter_boite(bm, (0.2, LONG, 0.12), (sx * (L_G - 0.1), (Y_G0 + Y_G1) / 2, H_G - 0.5))
ajouter_boite(bm, (2 * L_G, 0.05, 0.05), (0, Y_G1 - 0.03, 1.2))
ajouter_boite(bm, (2 * L_G, 0.2, 0.12), (0, Y_G1 - 0.1, H_G - 0.5))
objet_bmesh("Galerie_Moulures_Or", bm, OR, C_GALERIE)
bm = bmesh.new()
for sx in (-1, 1):
    ajouter_boite(bm, (0.45, LONG, 0.44), (sx * (L_G - 0.22), (Y_G0 + Y_G1) / 2, H_G - 0.22))
ajouter_boite(bm, (2 * L_G, 0.45, 0.44), (0, Y_G1 - 0.22, H_G - 0.22))
ajouter_boite(bm, (2 * L_G, 0.45, 0.44), (0, Y_G0 + 0.22, H_G - 0.22))
objet_bmesh("Galerie_Corniche", bm, IVOIRE, C_GALERIE)

# plafond à caissons + verrière
boite("Galerie_Plafond", (2 * L_G, LONG, 0.2), (0, (Y_G0 + Y_G1) / 2, H_G + 0.1), IVOIRE, C_GALERIE)
boite("Galerie_Verriere", (2.0, LONG - 3.0, 0.02), (0, (Y_G0 + Y_G1) / 2, H_G - 0.005), OCULUS, C_GALERIE)
bm = bmesh.new()
for y in (Y_G0 + 2 + 4 * k for k in range(5)):
    ajouter_boite(bm, (2 * L_G - 0.9, 0.22, 0.26), (0, y, H_G - 0.13))
for sx in (-1, 1):
    ajouter_boite(bm, (0.12, LONG - 3.0, 0.12), (sx * 1.06, (Y_G0 + Y_G1) / 2, H_G - 0.06))
objet_bmesh("Galerie_Caissons_Or", bm, OR, C_GALERIE)

# pilastres ivoire + chapiteaux or, et niches en arche entre eux
bm_p, bm_c, bm_n = bmesh.new(), bmesh.new(), bmesh.new()
for y in (Y_G0 + 2 + 4 * k for k in range(5)):
    for sx in (-1, 1):
        ajouter_boite(bm_p, (0.3, 0.55, H_G - 0.9), (sx * (L_G - 0.15), y, (H_G - 0.9) / 2 + 0.4))
        ajouter_boite(bm_c, (0.4, 0.7, 0.22), (sx * (L_G - 0.2), y, H_G - 0.6))
        ajouter_boite(bm_c, (0.36, 0.62, 0.1), (sx * (L_G - 0.18), y, 0.45))
SLOTS = []
for k in range(4):
    y = Y_G0 + 4 + 4 * k
    for sx in (-1, 1):
        tmp = bmesh.new()
        arche(tmp, 2.2, 2.8, 0.12, 0.12, seg=18)
        bmesh.ops.rotate(tmp, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Z"), verts=tmp.verts)
        bmesh.ops.translate(tmp, vec=(sx * (L_G - 0.06), y, 0.4), verts=tmp.verts)
        me_tmp = bpy.data.meshes.new("tmp")
        tmp.to_mesh(me_tmp)
        tmp.free()
        bm_n.from_mesh(me_tmp)
        bpy.data.meshes.remove(me_tmp)
        SLOTS.append((sx, y))
objet_bmesh("Galerie_Pilastres", bm_p, IVOIRE, C_GALERIE)
objet_bmesh("Galerie_Chapiteaux_Or", bm_c, OR, C_GALERIE)
objet_bmesh("Galerie_Niches_Or", bm_n, OR, C_GALERIE)
bm = bmesh.new()
for i, (sx, y) in enumerate(SLOTS):
    tmp = bmesh.new()
    panneau_arche(tmp, 2.2, 2.8)
    bmesh.ops.rotate(tmp, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Z"), verts=tmp.verts)
    bmesh.ops.translate(tmp, vec=(sx * (L_G - 0.01), y, 0.4), verts=tmp.verts)
    if sx > 0:
        bmesh.ops.reverse_faces(tmp, faces=tmp.faces[:])
    me_tmp = bpy.data.meshes.new("tmp")
    tmp.to_mesh(me_tmp)
    tmp.free()
    bm.from_mesh(me_tmp)
    bpy.data.meshes.remove(me_tmp)
objet_bmesh("Galerie_Niches_Fond", bm, VERT, C_GALERIE)

# mur du fond : grande arche, cartouche et médaillon de salle
bm = bmesh.new()
arche(bm, 3.4, 3.2, 0.24, 0.3)
bmesh.ops.translate(bm, vec=(0, Y_G1 - 0.15, 0.4), verts=bm.verts)
objet_bmesh("Galerie_Arche_Fond", bm, OR, C_GALERIE)
bm = bmesh.new()
panneau_arche(bm, 3.4, 3.2)
bmesh.ops.translate(bm, vec=(0, Y_G1 - 0.02, 0.4), verts=bm.verts)
objet_bmesh("Galerie_Arche_Fond_Interieur", bm, VERT, C_GALERIE)
boite("Galerie_Cartouche", (2.6, 0.06, 0.5), (0, Y_G1 - 0.06, 1.35), NOIR, C_GALERIE)
bm = bmesh.new()
for dz in (-0.25, 0.25):
    ajouter_boite(bm, (2.66, 0.04, 0.03), (0, 0, dz))
for dx in (-1.32, 1.32):
    ajouter_boite(bm, (0.03, 0.04, 0.53), (dx, 0, 0))
bmesh.ops.translate(bm, vec=(0, Y_G1 - 0.1, 1.35), verts=bm.verts)
objet_bmesh("Galerie_Cartouche_Jonc", bm, OR, C_GALERIE)
pos_med = Vector((0, Y_G1 - 0.12, 3.6))
rot_med = Matrix.Rotation(math.pi / 2, 3, "X")
cylindre("Galerie_Medaillon", 0.62, 0.06, pos_med, NOIR, C_GALERIE, seg=48, rot=rot_med)
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=False, segments=48, radius1=0.68, radius2=0.68, depth=0.1)
bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=rot_med, verts=bm.verts)
bmesh.ops.translate(bm, vec=pos_med, verts=bm.verts)
objet_bmesh("Galerie_Medaillon_Jonc", bm, OR, C_GALERIE)
bm = bmesh.new()
uvl = bm.loops.layers.uv.new()
bmesh.ops.create_circle(bm, cap_ends=True, segments=48, radius=0.56)
i_atlas = ATLAS_ORDRE.index("espace")
for f in bm.faces:
    for l in f.loops:
        l[uvl].uv = ((i_atlas + 0.5 + l.vert.co.x / 1.12) / 7, 0.5 + l.vert.co.y / 1.12)
bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=rot_med, verts=bm.verts)
bmesh.ops.translate(bm, vec=pos_med + Vector((0, -0.04, 0)), verts=bm.verts)
logo = objet_bmesh("Galerie_Medaillon_Logo", bm, mat_atlas, C_GALERIE)
if logo.data.polygons[0].normal.y > 0:
    logo.data.flip_normals()

# socles : 8 emplacements, dans l'ordre de visite (zigzag)
ordre = sorted(range(len(SLOTS)), key=lambda i: (SLOTS[i][1], SLOTS[i][0]))
for n, i in enumerate(ordre, start=1):
    sx, y = SLOTS[i]
    x = sx * (L_G - 1.55)
    bm = bmesh.new()
    ajouter_boite(bm, (0.8, 0.8, 0.95), (0, 0, 0.475))
    ajouter_boite(bm, (0.9, 0.9, 0.08), (0, 0, 0.04))
    socle = objet_bmesh(f"Socle_{n}", bm, NOIR, C_SOCLES)
    socle.location = (x, y, 0)
    bm = bmesh.new()
    ajouter_boite(bm, (0.86, 0.86, 0.05), (0, 0, 0.97))
    ajouter_boite(bm, (0.84, 0.84, 0.03), (0, 0, 0.12))
    o = objet_bmesh(f"Socle_{n}_Or", bm, OR, C_SOCLES)
    o.parent = socle
    bm = bmesh.new()
    ajouter_boite(bm, (0.92, 0.92, 0.06), (0, 0, 1.025))
    o = objet_bmesh(f"Socle_{n}_Marbre", bm, IVOIRE, C_SOCLES)
    o.parent = socle
    ancre = bpy.data.objects.new(f"Ancre_{n}", None)
    ancre.empty_display_type = "ARROWS"
    ancre.empty_display_size = 0.3
    ancre.location = (0, 0, 1.06)
    ancre.parent = socle
    C_SOCLES.objects.link(ancre)
    spot = lumiere(f"Spot_Socle_{n}", "SPOT", 1600, (x * 0.55, y, H_G - 0.4), C_LUM,
                   spot_size=math.radians(28), spot_blend=0.45, shadow_soft_size=0.1)
    viser(spot, (x, y, 1.2))

# lumières d'ambiance (tamisé)
for k, y in enumerate((Y_G0 + 3, Y_G0 + 10, Y_G0 + 17)):
    lumiere(f"Galerie_Ambiance_{k}", "POINT", 1150, (0, y, H_G - 1.0), C_LUM, shadow_soft_size=1.0)
lumiere("Galerie_Fond", "SPOT", 700, (0, Y_G1 - 5, H_G - 0.3), C_LUM, spot_size=math.radians(45), spot_blend=0.6)
viser(bpy.data.objects["Galerie_Fond"], (0, Y_G1, 2.6))

# œuvres provisoires pour les rendus (non exportées)
demo = [
    ("hex", 1), ("tore", 2), ("ico", 3), ("cube", 4),
]
for forme, n in demo:
    socle = bpy.data.objects[f"Socle_{n}"]
    p = socle.location + Vector((0, 0, 1.4))
    bm = bmesh.new()
    if forme == "hex":
        for i in range(7):
            a = math.pi / 3 * i
            cx, cz = (0, 0) if i == 6 else (0.24 * math.cos(a), 0.24 * math.sin(a))
            bmesh.ops.create_circle(bm, cap_ends=True, segments=6, radius=0.12,
                                    matrix=Matrix.Translation((cx, 0, cz)) @ Matrix.Rotation(math.pi / 2, 4, "X"))
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.02)
    elif forme == "tore":
        bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=0.25, radius2=0.0, depth=0.55)
    elif forme == "ico":
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.28)
    else:
        bmesh.ops.create_cube(bm, size=0.36)
    bmesh.ops.translate(bm, vec=p, verts=bm.verts)
    objet_bmesh(f"Demo_{forme}", bm, OR if forme != "cube" else IVOIRE, C_DEMO)

# caméras de la salle
def camera(nom, lieu, cible, focale, scene):
    cam = bpy.data.objects.new(nom, bpy.data.cameras.new(nom))
    cam.location = lieu
    viser(cam, cible)
    cam.data.lens = focale
    scene.collection.objects.link(cam)
    return cam


salle.camera = camera("Cam_Couloir", (0, 0.4, 1.65), (0, 12, 1.75), 20, salle)
camera("Cam_Galerie", (0, 13.2, 1.7), (0, 30, 2.2), 18, salle)
camera("Cam_Socle", (0.4, Y_G0 + 2.2, 1.7), (-4.45, Y_G0 + 4, 1.25), 24, salle)
camera("Cam_Fond", (0, Y_G1 - 9, 1.7), (0, Y_G1, 2.7), 22, salle)
camera("Cam_Hub_Signal", (0, -8.6, 2.0), (3.5, 6.5, 2.6), 20, hub)
camera("Cam_Hub_Roue", (0, -4.2, 4.6), (0, 0, -0.2), 30, hub)
camera("Cam_Hub_Plongee", (0, -7.2, 6.8), (0, 1.5, 0.5), 18, hub)

# métadonnées utiles au site
hub["roue"] = json.dumps(ROUE)
hub["case_demo"] = case_demo
bpy.context.window_manager  # noqa: B018 - force l'init en mode -b
bpy.ops.wm.save_as_mainfile(filepath=SORTIE, compress=True)
print("ÉCRIT", SORTIE)
