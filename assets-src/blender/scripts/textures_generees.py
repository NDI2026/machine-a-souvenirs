"""
Textures générées (Python 3 + numpy + Pillow, hors Blender) :

  python3 assets-src/blender/scripts/textures_generees.py

  - velours_damasse_* : velours noir damassé, éventails Art déco ton sur ton (murs) ;
  - moquette_*        : moquette de casino bordeaux et or (tapis, chemins) ;
  - ciel_nuit.png     : ciel nocturne étoilé « vu d'en dessous » (projection azimutale : centre = zénith).

Tout est répétable (graine fixe) et raccordable (motifs périodiques).
"""

import os

import numpy as np
from PIL import Image

ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.join(ICI, "..", "textures", "materiaux")
rng = np.random.default_rng(2046)


def bruit(taille, octaves=5, depart=4, persistance=0.55, graine=0):
    """Bruit fractal périodique (somme d'octaves de bruit de valeur, interpolé bicubique)."""
    g = np.random.default_rng(graine)
    total = np.zeros((taille, taille), np.float32)
    amp, somme = 1.0, 0.0
    for o in range(octaves):
        n = depart * 2**o
        grille = g.random((n, n)).astype(np.float32)
        # interpolation périodique : on duplique le bord avant l'agrandissement
        grille = np.pad(grille, 2, mode="wrap")
        img = Image.fromarray(grille).resize(((n + 4) * taille // n,) * 2, Image.BICUBIC)
        arr = np.asarray(img, np.float32)
        d = 2 * taille // n
        total += amp * arr[d : d + taille, d : d + taille]
        somme += amp
        amp *= persistance
    total /= somme
    return (total - total.min()) / (total.max() - total.min())


def eventails(taille, cellule, epaisseur, ss=2):
    """
    Motif d'éventails Art déco en écailles (rangées décalées, les rangées basses recouvrent les hautes).
    Renvoie (traits, numero_de_rangée) ; périodique sur `taille`.
    """
    T = taille * ss
    w = cellule * ss
    h = w // 2
    R = w / 2
    e = epaisseur * ss
    ys, xs = np.mgrid[0:T, 0:T].astype(np.float32)
    traits = np.zeros((T, T), np.float32)
    rangee = np.zeros((T, T), np.int32)
    lignes = T // h
    for j in range(-2, lignes + 3):
        cy = (j + 1) * h
        decal = (w / 2) * (j % 2)
        for i in range(-2, T // w + 3):
            cx = i * w + w / 2 + decal
            dx, dy = xs - cx, cy - ys
            # chaque éventail est un demi-disque ouvert vers le haut
            d = np.hypot(dx, dy)
            dedans = (d < R) & (dy >= 0)
            if not dedans.any():
                continue
            a = np.degrees(np.arctan2(dy, dx))
            t = np.zeros_like(d)
            for r in (R - e / 2, 0.72 * R, 0.44 * R):
                t = np.maximum(t, np.clip(1 - np.abs(d - r) / (e / 2), 0, 1))
            for ang in (30, 60, 90, 120, 150):
                dist_rayon = np.abs(d * np.sin(np.radians(a - ang)))
                rayon = (np.clip(1 - dist_rayon / (e / 2), 0, 1)) * (d > 0.44 * R) * (np.abs(a - ang) < 60)
                t = np.maximum(t, rayon)
            traits = np.where(dedans, t, traits)
            rangee = np.where(dedans, (i + j) % 2, rangee)
    traits = traits.reshape(taille, ss, taille, ss).mean(axis=(1, 3))
    rangee = rangee[::ss, ::ss]
    return traits, rangee


def normale_depuis_hauteur(h, force):
    gx = np.roll(h, -1, 1) - np.roll(h, 1, 1)
    gy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
    n = np.stack([-gx * force, gy * force, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def melanger_normales(a, b):
    n = np.stack([a[..., 0] + b[..., 0], a[..., 1] + b[..., 1], a[..., 2] * b[..., 2]], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def lire_normale(fichier, taille):
    arr = np.asarray(Image.open(fichier).convert("RGB").resize((taille, taille), Image.BICUBIC), np.float32) / 255
    n = arr * 2 - 1
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def ecrire(nom, arr, normale=False):
    if normale:
        arr = (arr * 0.5 + 0.5) * 255
    elif arr.max() <= 1.0 + 1e-6:
        arr = arr * 255
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    chemin = os.path.join(SORTIE, nom)
    img.save(chemin, quality=90) if nom.endswith(".jpg") else img.save(chemin, optimize=True)
    print("écrit", nom, img.size)


TAILLE = 1024
grain = bruit(TAILLE, octaves=6, depart=16, persistance=0.6, graine=1)
velours_n = lire_normale(os.path.join(SORTIE, "velours_normal.jpg"), TAILLE)

# ------------------------------------------------ velours noir damassé (murs)
traits, _ = eventails(TAILLE, cellule=128, epaisseur=3.2)
fond = np.array([17, 19, 18], np.float32)            # noir velours, pointe de vert
fil = np.array([92, 74, 42], np.float32)             # fil bronze, discret
nuance = (0.85 + 0.3 * grain)[..., None]
couleur = fond * nuance * (1 - traits[..., None]) + fil * (0.8 + 0.2 * grain[..., None]) * traits[..., None]
ecrire("velours_damasse_couleur.jpg", couleur)
ecrire("velours_damasse_rugosite.jpg", (0.9 - 0.42 * traits - 0.05 * grain) * 255)
ecrire("velours_damasse_normal.jpg", melanger_normales(velours_n, normale_depuis_hauteur(traits, 2.5)), normale=True)

# ------------------------------------------------ moquette de casino (tapis)
traits_m, rang = eventails(TAILLE, cellule=170, epaisseur=5.0)
bordeaux = np.array([78, 14, 22], np.float32)
bordeaux_fonce = np.array([52, 9, 15], np.float32)
or_ = np.array([196, 150, 66], np.float32)
fond_m = np.where(rang[..., None] == 0, bordeaux, bordeaux_fonce) * (0.85 + 0.3 * grain[..., None])
couleur_m = fond_m * (1 - traits_m[..., None]) + or_ * (0.75 + 0.25 * grain[..., None]) * traits_m[..., None]
ecrire("moquette_couleur.jpg", couleur_m)
ecrire("moquette_rugosite.jpg", (0.95 - 0.2 * traits_m) * 255)
ecrire("moquette_normal.jpg", melanger_normales(velours_n, normale_depuis_hauteur(traits_m, 1.5)), normale=True)

# ------------------------------------------------ ciel de nuit (centre = zénith, bord = horizon)
C = 2048
yy, xx = (np.mgrid[0:C, 0:C].astype(np.float32) + 0.5) / C * 2 - 1
rho = np.hypot(xx, yy)                   # 0 au zénith, 1 à l'horizon
ciel = np.zeros((C, C, 3), np.float32)
zenith = np.array([3, 5, 14], np.float32) / 255
horizon = np.array([22, 30, 52], np.float32) / 255
lueur = np.array([60, 42, 40], np.float32) / 255      # lueur chaude au ras de l'horizon
t = np.clip(rho, 0, 1)[..., None]
ciel += zenith * (1 - t**1.6) + horizon * t**1.6 + lueur * np.clip((t - 0.82) / 0.18, 0, 1) ** 2

# voie lactée : bande diagonale, nuages + bandes de poussière
ang = np.radians(32)
dist_bande = np.abs(xx * np.sin(ang) - yy * np.cos(ang))
nuages = bruit(C, octaves=7, depart=6, persistance=0.58, graine=7)
poussiere = bruit(C, octaves=6, depart=10, persistance=0.6, graine=9)
bande = np.exp(-((dist_bande / 0.2) ** 2)) * (0.35 + 0.65 * nuages) * np.clip(1.25 - poussiere * 1.1, 0, 1)
ciel += bande[..., None] * np.array([0.22, 0.21, 0.3], np.float32)

# étoiles : plus denses dans la voie lactée, couleurs de température, quelques étoiles brillantes
n = 26000
px = rng.random(n) * 2 - 1
py = rng.random(n) * 2 - 1
garde = np.hypot(px, py) < 1
gb = np.exp(-(((px * np.sin(ang) - py * np.cos(ang)) / 0.22) ** 2))
garde &= rng.random(n) < (0.35 + 0.65 * gb)
px, py = px[garde], py[garde]
eclat = rng.pareto(2.4, len(px)) * 0.14 + 0.05
teintes = np.array([[1.0, 0.82, 0.66], [1.0, 0.95, 0.88], [0.86, 0.92, 1.0], [0.75, 0.84, 1.0]], np.float32)
couleurs = teintes[rng.integers(0, 4, len(px))]
for x, y, e, c in zip(px, py, eclat, couleurs):
    cx, cy = (x + 1) / 2 * C, (y + 1) / 2 * C
    s = 0.7 + min(e, 3) * 0.9
    r = int(np.ceil(s * 3))
    x0, x1 = max(int(cx) - r, 0), min(int(cx) + r + 1, C)
    y0, y1 = max(int(cy) - r, 0), min(int(cy) + r + 1, C)
    gy, gx = np.mgrid[y0:y1, x0:x1].astype(np.float32) + 0.5
    halo = np.exp(-((gx - cx) ** 2 + (gy - cy) ** 2) / (2 * s * s)) * min(e, 4)
    ciel[y0:y1, x0:x1] += halo[..., None] * c
ciel = np.where((rho > 1)[..., None], horizon + lueur, ciel)
ecrire("ciel_nuit.png", np.clip(ciel, 0, 1))
