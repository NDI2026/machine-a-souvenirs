"""
Matières « premium » de Musée3D_v2.blend : marbres, chêne, acajou, velours, laiton brossé.

  Blender -b Musée3D_v2.blend --python scripts/matieres.py

À lancer après build_v2.py (le script peut être relancé sans dommage). Il :
  - remplace les aplats par de vraies textures (textures/materiaux/, CC0 : ambientCG et Poly Haven) ;
  - garde les noms des matériaux existants (le site les reconnaît) et en ajoute quelques-uns ;
  - projette des UV « à l'échelle du monde » (projection cubique) pour que le grain ait partout la même taille.
"""

import math
import os

import bmesh
import bpy

DOSSIER = os.path.join(os.path.dirname(bpy.data.filepath), "textures", "materiaux")
M = bpy.data.materials
O = bpy.data.objects


def image(fichier, donnee):
    chemin = os.path.join(DOSSIER, fichier)
    img = bpy.data.images.load(chemin, check_existing=True)
    img.filepath = bpy.path.relpath(chemin)
    img.colorspace_settings.name = "Non-Color" if donnee else "sRGB"
    return img


def principled(nom):
    """Matériau vidé, prêt à câbler (le nom est conservé s'il existe déjà)."""
    m = M.get(nom) or M.new(nom)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    sortie = nt.nodes.new("ShaderNodeOutputMaterial")
    b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(b.outputs["BSDF"], sortie.inputs["Surface"])
    return m, b


def texture(m, b, prefixe, couleur=True, relief=1.0, metal=0.0):
    nt = m.node_tree
    b.inputs["Metallic"].default_value = metal
    if couleur:
        c = nt.nodes.new("ShaderNodeTexImage")
        c.image = image(f"{prefixe}_couleur.jpg", False)
        nt.links.new(c.outputs["Color"], b.inputs["Base Color"])
    r = nt.nodes.new("ShaderNodeTexImage")
    r.image = image(f"{prefixe}_rugosite.jpg", True)
    nt.links.new(r.outputs["Color"], b.inputs["Roughness"])
    if relief:
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = image(f"{prefixe}_normal.jpg", True)
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = relief
        nt.links.new(n.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    return m


def uni(nom, couleur, rugosite, metal=0.0):
    m, b = principled(nom)
    b.inputs["Base Color"].default_value = (*couleur, 1.0)
    b.inputs["Roughness"].default_value = rugosite
    b.inputs["Metallic"].default_value = metal
    return m


# Matériaux dont les UV sont dessinées à la main (logos de la roue et des médaillons) : on n'y touche pas.
INTOUCHABLES = {"CdH_Pictos_Medaillon", "CdH_Pictos_Roue"}


def velours(b, teinte, rugosite=0.5, poids=1.0):
    """Reflet de velours (exporté en KHR_materials_sheen, rendu par three.js)."""
    b.inputs["Sheen Weight"].default_value = poids
    b.inputs["Sheen Roughness"].default_value = rugosite
    b.inputs["Sheen Tint"].default_value = (*teinte, 1.0)

# ------------------------------------------------------------------ matériaux
# 1. aplats conservés là où une texture serait déplacée : voûtes et plafonds (stuc), bille de la roulette
uni("CdH_Stuc", (0.84, 0.8, 0.72), 0.7)
uni("CdH_Bille", (0.92, 0.9, 0.86), 0.18)

# 2. textures (noms existants : le site s'y fie)
texture(*principled("CdH_IvoireMarbre"), "marbre_ivoire", relief=0.35)
texture(*principled("CdH_Sol_MarbreNoir"), "marbre_noir", relief=0.3)
m, b = principled("CdH_VertProfond")  # velours teint au vert de la charte
texture(m, b, "velours", couleur=False, relief=0.8)
nt = m.node_tree
c = nt.nodes.new("ShaderNodeTexImage")
c.image = image("velours_vert_couleur.jpg", False)
nt.links.new(c.outputs["Color"], b.inputs["Base Color"])
velours(b, (0.3, 0.55, 0.42))
texture(*principled("CdH_Chene"), "chene", relief=0.5)
texture(*principled("CdH_Acajou"), "acajou", relief=0.4)

# 2 bis. les grands aplats noirs : murs en velours noir damassé, tapis en moquette de casino
m, b = principled("CdH_VertTapis_Mur")
texture(m, b, "velours_damasse", relief=0.6)
velours(b, (0.16, 0.14, 0.1), 0.45, poids=0.8)
m, b = principled("CdH_Tapis_Losange")
texture(m, b, "moquette", relief=0.5)
velours(b, (0.28, 0.06, 0.06), 0.6, poids=0.6)

# 3. laiton : on garde sa teinte, on lui donne un brossé (rugosité striée)
laiton = M["CdH_OrPatine"]
bl = laiton.node_tree.nodes["Principled BSDF"]
for lien in list(bl.inputs["Roughness"].links):
    laiton.node_tree.links.remove(lien)
if not any(n.type == "TEX_IMAGE" for n in laiton.node_tree.nodes):
    r = laiton.node_tree.nodes.new("ShaderNodeTexImage")
    r.image = image("laiton_rugosite.jpg", True)
    laiton.node_tree.links.new(r.outputs["Color"], bl.inputs["Roughness"])


# ------------------------------------------------------------------ attributions
def remplacer(objet, ancien, nouveau):
    o = O.get(objet)
    if not o:
        return
    for slot in o.material_slots:
        if slot.material and slot.material.name == ancien:
            slot.material = M[nouveau]


def vantaux_en_chene(o):
    """Les vantaux passent en chêne ; le cartouche du nom, au-dessus de l'arche, reste laqué noir."""
    mats = [s.material.name if s.material else "" for s in o.material_slots]
    if "CdH_NoirLaque" not in mats:
        return
    if "CdH_Chene" not in mats:
        o.data.materials.append(M["CdH_Chene"])
        mats.append("CdH_Chene")
    laque, chene = mats.index("CdH_NoirLaque"), mats.index("CdH_Chene")
    mw = o.matrix_world
    centres = {f.index: (mw @ f.center).z for f in o.data.polygons}
    lunettes = [centres[f.index] for f in o.data.polygons if mats[f.material_index].startswith("CdH_Lunette")]
    plafond = min(lunettes) if lunettes else float("inf")
    for f in o.data.polygons:
        if f.material_index == laque and centres[f.index] < plafond:
            f.material_index = chene


for o in list(O):
    if o.type != "MESH":
        continue
    if o.name.startswith("Porte_") and not o.name.endswith("_halo"):
        vantaux_en_chene(o)
    if o.name.startswith("Socle_") and o.name[6:].isdigit():
        remplacer(o.name, "CdH_NoirLaque", "CdH_Chene")            # fûts des socles de la galerie
    if o.name in ("Coupole", "Galerie_Plafond", "Couloir_Voute"):
        remplacer(o.name, "CdH_IvoireMarbre", "CdH_Stuc")
remplacer("Roulette_Cuvette", "CdH_NoirLaque", "CdH_Acajou")       # cuvette de roulette en acajou verni
remplacer("Socle", "CdH_NoirLaque", "CdH_Sol_MarbreNoir")          # estrade de la rotonde
remplacer("Roulette_Bille", "CdH_IvoireMarbre", "CdH_Bille")

# ------------------------------------------------------------------ UV à l'échelle du monde
# mètres couverts par une répétition de la texture
ECHELLE = {"CdH_IvoireMarbre": 1.6, "CdH_Sol_MarbreNoir": 2.6, "CdH_Chene": 1.1, "CdH_Acajou": 0.9,
           "CdH_VertProfond": 0.7, "CdH_OrPatine": 0.6, "CdH_VertTapis_Mur": 1.5, "CdH_Tapis_Losange": 1.4}
# murs courbes de la rotonde : projection cylindrique (le damassé ne doit pas casser)
CYLINDRIQUES = {"Murs"}


def projeter(o):
    mats = [s.material.name for s in o.material_slots if s.material]
    if not mats or any(m in INTOUCHABLES for m in mats):
        return False
    if not any(m in ECHELLE for m in mats):
        return False
    me = o.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv = bm.loops.layers.uv.verify()
    mw = o.matrix_world
    rot = mw.to_3x3()
    if o.name in CYLINDRIQUES:
        rayon = sum((mw @ v.co).xy.length for v in bm.verts) / len(bm.verts)
        tour = 2 * math.pi * rayon
        for f in bm.faces:
            nom = mats[f.material_index] if f.material_index < len(mats) else mats[0]
            e = tour / round(tour / ECHELLE.get(nom, 1.0))   # nombre entier de motifs sur le tour
            angles = [math.atan2((mw @ b.vert.co).y, (mw @ b.vert.co).x) for b in f.loops]
            ref = angles[0]
            for boucle, a in zip(f.loops, angles):
                a = ref + (a - ref + math.pi) % (2 * math.pi) - math.pi   # pas de saut à ±π
                boucle[uv].uv = (a * rayon / e, (mw @ boucle.vert.co).z / e)
        bm.to_mesh(me)
        bm.free()
        return True
    for f in bm.faces:
        nom = mats[f.material_index] if f.material_index < len(mats) else mats[0]
        e = ECHELLE.get(nom, 1.0)
        n = (rot @ f.normal).normalized()
        ax = max(range(3), key=lambda i: abs(n[i]))
        for boucle in f.loops:
            p = mw @ boucle.vert.co
            if ax == 2:      # dessus / dessous
                boucle[uv].uv = (p.x / e, p.y / e)
            elif ax == 0:    # faces orientées X : le fil du bois reste vertical
                boucle[uv].uv = (p.y / e, p.z / e)
            else:
                boucle[uv].uv = (p.x / e, p.z / e)
    bm.to_mesh(me)
    bm.free()
    return True


faits = set()
for o in O:
    if o.type == "MESH" and o.data.name not in faits and projeter(o):
        faits.add(o.data.name)
print(f"UV projetées sur {len(faits)} maillages ; intouchables : {sorted(INTOUCHABLES)}")

bpy.ops.wm.save_mainfile(compress=True)
print("MATIÈRES OK", bpy.data.filepath)
