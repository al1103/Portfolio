# -*- coding: utf-8 -*-
"""
Generates the four stylised .glb props for the koi-pond portfolio.

Run headless:
  blender.exe --background --python tools/make_assets.py

Everything is authored directly in *glTF space* (Y up, metres) and converted to
Blender space at mesh-creation time, so the exporter's +Y-up conversion gives
back exactly the coordinates written here:
    glTF (x, y, z)  ->  Blender (x, -z, y)

koi.glb additionally carries a shape key / glTF morph target named "dragon":
the whole koi builder runs twice with a single parameter d (0 = koi, 1 = dragon),
so both shapes share topology and vertex order by construction.
"""

import bpy, math, os, random
from mathutils import Vector

OUT = "C:/Users/zilong/Portfolio/assets"

# ----------------------------------------------------------------- utilities

def G(p):
    """glTF (x,y,z) -> Blender (x,y,z)."""
    x, y, z = p
    return (x, -z, y)


def lerp(a, b, t):
    return a + (b - a) * t


def face_normal(vs, f):
    n = Vector((0.0, 0.0, 0.0))
    m = len(f)
    for i in range(m):
        a = Vector(vs[f[i]])
        b = Vector(vs[f[(i + 1) % m]])
        n.x += (a.y - b.y) * (a.z + b.z)
        n.y += (a.z - b.z) * (a.x + b.x)
        n.z += (a.x - b.x) * (a.y + b.y)
    return n


def orient_outward(vs, faces, c):
    c = Vector(c)
    out = []
    for f in faces:
        ctr = Vector((0.0, 0.0, 0.0))
        for i in f:
            ctr += Vector(vs[i])
        ctr /= len(f)
        if face_normal(vs, f).dot(ctr - c) < 0.0:
            f = list(reversed(f))
        out.append(list(f))
    return out


def orient_up(vs, faces):
    out = []
    for f in faces:
        if face_normal(vs, f).y < 0.0:
            f = list(reversed(f))
        out.append(list(f))
    return out


def merge(vs, faces, lv, lf):
    o = len(vs)
    vs.extend(lv)
    faces.extend([[i + o for i in f] for f in lf])


def _sheet_normal(grid):
    n = Vector((0.0, 0.0, 0.0))
    R, C = len(grid), len(grid[0])
    for r in range(R - 1):
        for c in range(C - 1):
            a = Vector(grid[r][c]); b = Vector(grid[r][c + 1]); d = Vector(grid[r + 1][c])
            n += (b - a).cross(d - a)
    if n.length < 1e-12:
        n = Vector((0.0, 1.0, 0.0))
    return n.normalized()


def add_sheet2(va, vb, faces, ga, gb, t=0.002):
    """A thin double-sided sheet, appended to two parallel vertex lists at once
    (base shape and morph shape), offset along each shape's own normal."""
    R, C = len(ga), len(ga[0])
    na, nb = _sheet_normal(ga), _sheet_normal(gb)
    top, bot = [], []
    for r in range(R):
        tr, br = [], []
        for c in range(C):
            pa, pb = Vector(ga[r][c]), Vector(gb[r][c])
            tr.append(len(va))
            va.append(tuple(pa + na * t)); vb.append(tuple(pb + nb * t))
            br.append(len(va))
            va.append(tuple(pa - na * t)); vb.append(tuple(pb - nb * t))
        top.append(tr); bot.append(br)
    for r in range(R - 1):
        for c in range(C - 1):
            faces.append([top[r][c], top[r][c + 1], top[r + 1][c + 1], top[r + 1][c]])
            faces.append([bot[r + 1][c], bot[r + 1][c + 1], bot[r][c + 1], bot[r][c]])


def add_sheet(vs, faces, grid, t=0.002):
    add_sheet2(vs, [], faces, grid, grid, t)


def bbox(vs):
    xs = [v[0] for v in vs]; ys = [v[1] for v in vs]; zs = [v[2] for v in vs]
    return (min(xs), min(ys), min(zs)), (max(xs), max(ys), max(zs))


def shift(vs, dx, dy, dz):
    for i, v in enumerate(vs):
        vs[i] = (v[0] + dx, v[1] + dy, v[2] + dz)


def scale_all(vs, s):
    for i, v in enumerate(vs):
        vs[i] = (v[0] * s, v[1] * s, v[2] * s)


def centre_xz(vs):
    lo, hi = bbox(vs)
    shift(vs, -(lo[0] + hi[0]) / 2.0, 0.0, -(lo[2] + hi[2]) / 2.0)


def sit_on_ground(vs):
    lo, _ = bbox(vs)
    shift(vs, 0.0, -lo[1], 0.0)


def fit_footprint(vs, target):
    lo, hi = bbox(vs)
    m = max(hi[0] - lo[0], hi[2] - lo[2])
    if m > 1e-6:
        scale_all(vs, target / m)


def _profile(u, pts):
    """Smooth piecewise interpolation through (t, value) control points."""
    if u <= pts[0][0]:
        return pts[0][1]
    for i in range(len(pts) - 1):
        t0, v0 = pts[i]
        t1, v1 = pts[i + 1]
        if u <= t1:
            k = (u - t0) / (t1 - t0)
            k = k * k * (3.0 - 2.0 * k)
            return v0 + (v1 - v0) * k
    return pts[-1][1]

# ------------------------------------------------- the koi, and its dragon

# half-width along the body, u = 0 at the tail wrist, 1 at the snout.
# broad shoulders just behind the head, a long taper to a narrow wrist.
KOI_W = [(0.00, 0.13), (0.06, 0.17), (0.16, 0.31), (0.30, 0.55), (0.44, 0.77),
         (0.56, 0.92), (0.68, 1.00), (0.78, 0.99), (0.86, 0.90), (0.93, 0.70),
         (1.00, 0.34)]
# vertical squash: the head is rounder than the tail
KOI_H = [(0.00, 0.55), (0.35, 0.60), (0.65, 0.66), (1.00, 0.74)]
# the dragon is a serpent: near-even girth over most of its length
DRG_W = [(0.00, 0.10), (0.08, 0.30), (0.25, 0.66), (0.45, 0.82), (0.62, 0.90),
         (0.78, 0.95), (0.88, 0.88), (0.95, 0.68), (1.00, 0.36)]

NR, NS = 30, 12          # rings along the body, segments around it


def _koi_caudal(d, z0):
    """Caudal fin: a wide split fan on the koi, two long streamers on the dragon."""
    NA, NB = 11, 7
    root_z = z0 + 0.03
    reach = lerp(0.200, 0.560, d)
    notch = lerp(0.085, 0.300, d)
    span = lerp(0.150, 0.088, d)
    grid = []
    for bi in range(NB):
        b = bi / (NB - 1.0)
        row = []
        for ai in range(NA):
            a = -1.0 + 2.0 * ai / (NA - 1.0)
            aa = abs(a)
            asym = 1.0 + (0.07 if a > 0 else -0.05)        # fins are never symmetric
            z_rear = root_z - reach + notch * ((1.0 - aa) ** 2.6) + 0.030 * (aa ** 3.0)
            x_rear = a * (span - 0.030 * (aa ** 4.0)) * asym
            x_root = a * lerp(0.046, 0.030, d)
            row.append((x_root + (x_rear - x_root) * (b ** 0.78),
                        lerp(0.020, 0.045, d) * math.sin(math.pi * a) * (b ** 1.3),
                        root_z + (z_rear - root_z) * b))
        grid.append(row)
    return grid


def _koi_pectoral(sgn, d, z1):
    """Pectoral fin, swept back into a trailing streamer on the dragon."""
    NA2, NB2 = 5, 5
    asym = 1.0 + (0.08 if sgn > 0 else -0.06)
    grid = []
    for bi in range(NB2):
        b = bi / (NB2 - 1.0)
        row = []
        for ai in range(NA2):
            a = ai / (NA2 - 1.0)
            zr0 = (z1 - 0.250) - 0.080 * a
            xr0 = sgn * 0.060
            zk = (z1 - 0.345) - 0.175 * a
            xk = sgn * (0.148 - 0.028 * a) * asym
            zdg = (z1 - 0.300) - 0.470 * a                  # long trailing streamer
            xdg = sgn * (0.090 + 0.080 * a) * asym          # flares clear of the body
            row.append((lerp(xr0, lerp(xk, xdg, d), b),
                        lerp(0.0, lerp(-0.010, -0.055, d), b),
                        lerp(zr0, lerp(zk, zdg, d), b)))
        grid.append(row)
    return grid


def _koi_whisker(sgn, d, z1):
    """Barbel: a nub buried inside the head at d=0, a long whisker at d=1."""
    NW_S, NW_C = 7, 3
    asym = 1.0 + (0.06 if sgn > 0 else -0.04)
    grid = []
    for si in range(NW_S):
        s = si / (NW_S - 1.0)
        z_a, x_a, y_a, w_a = z1 - 0.030 + 0.025 * s, sgn * (0.014 + 0.004 * s), -0.014, 0.004
        z_b = z1 + 0.40 * math.sin(1.30 * s)
        x_b = sgn * (0.030 + 0.270 * (s ** 1.5)) * asym
        y_b = -0.015 - 0.080 * (s ** 2)
        w_b = 0.014 * (1.0 - 0.75 * s) + 0.003
        zc, xc = lerp(z_a, z_b, d), lerp(x_a, x_b, d)
        yc, w = lerp(y_a, y_b, d), lerp(w_a, w_b, d)
        row = []
        for ci in range(NW_C):
            a = -1.0 + 2.0 * ci / (NW_C - 1.0)
            row.append((xc + a * w, yc, zc))
        grid.append(row)
    return grid


def _koi_build(d):
    """d = 0 -> koi, d = 1 -> dragon.  Identical topology and vertex order."""
    vs, faces = [], []
    zlen = lerp(1.0, 1.32, d)
    z0, z1 = -0.33 * zlen, 0.465 * zlen
    rings = []
    for k in range(NR):
        u = k / (NR - 1.0)
        zz = z0 + (z1 - z0) * u
        hx = lerp(0.095 * _profile(u, KOI_W), 0.076 * _profile(u, DRG_W), d)
        hy = hx * lerp(_profile(u, KOI_H), 0.88, d)
        crest = math.sin(math.pi * min(max((u - 0.10) / 0.80, 0.0), 1.0)) ** lerp(1.1, 0.6, d)
        crest *= 1.0 + 0.30 * d * math.sin(5.0 * math.pi * u)      # serrated crest
        ridge = lerp(0.030, 0.105, d) * crest
        row = []
        for i in range(NS):
            th = math.pi / 2.0 + 2.0 * math.pi * i / NS
            x = hx * math.cos(th)
            y = hy * math.sin(th)
            if i == 0:
                y += ridge
            elif i in (1, NS - 1):
                y += ridge * 0.38
            row.append(len(vs)); vs.append((x, y, zz))
        rings.append(row)

    for k in range(NR - 1):
        for i in range(NS):
            j = (i + 1) % NS
            faces.append([rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]])

    nose = len(vs); vs.append((0.0, 0.004, z1 + lerp(0.035, 0.055, d)))
    for i in range(NS):
        j = (i + 1) % NS
        faces.append([nose, rings[NR - 1][i], rings[NR - 1][j]])

    tail = len(vs); vs.append((0.0, 0.0, z0 - 0.02))
    for i in range(NS):
        j = (i + 1) % NS
        faces.append([tail, rings[0][j], rings[0][i]])

    return vs, faces, z0, z1


def build_koi():
    va, faces, z0a, z1a = _koi_build(0.0)
    vb, _, z0b, z1b = _koi_build(1.0)

    add_sheet2(va, vb, faces, _koi_caudal(0.0, z0a), _koi_caudal(1.0, z0b), 0.0022)
    for sgn in (-1.0, 1.0):
        add_sheet2(va, vb, faces,
                   _koi_pectoral(sgn, 0.0, z1a), _koi_pectoral(sgn, 1.0, z1b), 0.0020)
    for sgn in (-1.0, 1.0):
        add_sheet2(va, vb, faces,
                   _koi_whisker(sgn, 0.0, z1a), _koi_whisker(sgn, 1.0, z1b), 0.0018)

    # the dragon coils: one long lateral S-wave applied by depth
    for i, (x, y, z) in enumerate(vb):
        vb[i] = (x + 0.105 * math.sin(3.4 * z + 0.6), y, z)

    # centre the base shape; the morph rides along with the same offset
    lo, hi = bbox(va)
    dx, dy, dz = -(lo[0] + hi[0]) / 2.0, -(lo[1] + hi[1]) / 2.0, -(lo[2] + hi[2]) / 2.0
    shift(va, dx, dy, dz)
    shift(vb, dx, dy, dz)
    return "koi", va, faces, True, vb

# -------------------------------------------------------------- lotus pads

def build_nenuphar():
    vs, faces = [], []
    #  cx,    cz,    r,     notch, tilt_x, tilt_z, lift,  curl
    pads = [(0.17, 0.13, 0.260, 0.50, 0.055, -0.030, 0.000, 0.000),
            (-0.23, -0.05, 0.220, 2.60, -0.040, 0.060, 0.016, 0.035),
            (0.05, -0.31, 0.155, 4.30, 0.030, 0.045, 0.030, 0.030)]
    NA, NV = 22, 7                       # angular steps, radial veins
    for cx, cz, r, notch, tx, tz, lift, curl in pads:
        half = math.radians(9.0)
        a0, a1 = notch + half, notch + 2.0 * math.pi - half
        h = 0.024 * (r / 0.26)
        local = []
        ctr = len(local); local.append((0.0, h, 0.0))
        rads = (r * 0.40, r * 0.72, r)
        ringsets = [[], [], []]
        for i in range(NA + 1):
            ang = a0 + (a1 - a0) * (i / float(NA))
            vein = math.cos(NV * (ang - a0))              # the radial vein pattern
            for ri, rr in enumerate(rads):
                k = rr / r
                rr2 = rr * (1.0 + 0.030 * vein * (k ** 2))      # scalloped rim
                y = h * (1.0 - k * k) + 0.008 * vein * (k ** 1.5)
                y += curl * (k ** 3.5) * (0.6 + 0.4 * math.cos(ang - notch - math.pi))
                ringsets[ri].append(len(local))
                local.append((rr2 * math.cos(ang), y, rr2 * math.sin(ang)))
        lf = []
        for i in range(NA):
            lf.append([ctr, ringsets[0][i], ringsets[0][i + 1]])
            for ri in range(2):
                lf.append([ringsets[ri][i], ringsets[ri][i + 1],
                           ringsets[ri + 1][i + 1], ringsets[ri + 1][i]])
        lf = orient_up(local, lf)
        n = len(local)
        for i in range(n):
            x, y, z = local[i]
            local.append((x, y - 0.008, z))
        lf = lf + [[i + n for i in reversed(f)] for f in lf]
        # tilt the pad, then drop it into place at its own height
        ca, sa = math.cos(tx), math.sin(tx)
        cb, sb = math.cos(tz), math.sin(tz)
        for i, (x, y, z) in enumerate(local):
            y2, z2 = y * ca - z * sa, y * sa + z * ca
            x2, y3 = x * cb - y2 * sb, x * sb + y2 * cb
            local[i] = (x2 + cx, y3 + lift, z2 + cz)
        merge(vs, faces, local, lf)

    # a lotus bud on its stem
    bx, bz, by = -0.055, 0.345, 0.052
    lv, lf = [], []
    NSd, NRd = 6, 5
    base = []
    for i in range(NSd):
        th = 2.0 * math.pi * i / NSd
        base.append(len(lv)); lv.append((bx + 0.009 * math.cos(th), 0.0,
                                         bz + 0.009 * math.sin(th)))
    budrings = []
    for j in range(NRd):
        t = j / (NRd - 1.0)
        yy = by + 0.150 * t
        rr = 0.050 * (math.sin(math.pi * (0.10 + 0.78 * t)) ** 0.75) + 0.004
        row = []
        for i in range(NSd):
            th = 2.0 * math.pi * i / NSd
            row.append(len(lv))
            lv.append((bx + rr * math.cos(th), yy, bz + rr * math.sin(th)))
        budrings.append(row)
    stemtop = budrings[0]
    for i in range(NSd):
        j = (i + 1) % NSd
        lf.append([base[i], base[j], stemtop[j], stemtop[i]])
    for k in range(NRd - 1):
        for i in range(NSd):
            j = (i + 1) % NSd
            lf.append([budrings[k][i], budrings[k][j], budrings[k + 1][j], budrings[k + 1][i]])
    tip = len(lv); lv.append((bx, by + 0.150 + 0.045, bz))
    for i in range(NSd):
        j = (i + 1) % NSd
        lf.append([tip, budrings[-1][i], budrings[-1][j]])
    lf = orient_outward(lv, lf, (bx, by + 0.07, bz))
    merge(vs, faces, lv, lf)

    centre_xz(vs)
    fit_footprint(vs, 1.0)
    return "nenuphar", vs, faces, True, None

# ------------------------------------------------------------ rock cluster

def build_rocher():
    vs, faces = [], []
    #  cx,    cz,    sx,   sy,    sz,   seed, tiltX, tiltZ
    rocks = [(-0.05, -0.02, 0.320, 0.400, 0.270, 0, 0.04, -0.05),   # dominant stone
             (0.300, 0.070, 0.195, 0.235, 0.165, 1, 0.02, -0.26),   # leaning in
             (-0.330, -0.090, 0.165, 0.195, 0.150, 2, -0.03, 0.30),  # leaning in
             (0.110, 0.265, 0.135, 0.105, 0.120, 3, -0.18, 0.04),
             (-0.165, -0.275, 0.105, 0.085, 0.100, 4, 0.16, 0.07)]
    for cx, cz, sx, sy, sz, sd, tx, tz in rocks:
        rnd = random.Random(100 + sd)
        NLON, NLAT = 7, 4
        lon = [rnd.uniform(0.68, 1.26) for _ in range(NLON)]   # vertical facets
        off = [rnd.uniform(-0.16, 0.16) for _ in range(NLON)]
        lv, lf = [], []
        top = len(lv); lv.append((sx * rnd.uniform(-0.24, 0.24),
                                  sy * rnd.uniform(0.84, 1.0),
                                  sz * rnd.uniform(-0.24, 0.24)))
        rows = []
        for j in range(1, NLAT):
            phi = math.pi * j / NLAT
            row = []
            for i in range(NLON):
                th = 2.0 * math.pi * i / NLON + off[i]
                jit = lon[i] * rnd.uniform(0.94, 1.07)
                row.append(len(lv))
                lv.append((sx * math.sin(phi) * math.cos(th) * jit,
                           sy * math.cos(phi) * (1.0 + 0.10 * (jit - 1.0)),
                           sz * math.sin(phi) * math.sin(th) * jit))
            rows.append(row)
        bot = len(lv); lv.append((0.0, -sy, 0.0))
        for i in range(NLON):
            j = (i + 1) % NLON
            lf.append([top, rows[0][i], rows[0][j]])
            lf.append([bot, rows[-1][i], rows[-1][j]])
        for k in range(len(rows) - 1):
            for i in range(NLON):
                j = (i + 1) % NLON
                lf.append([rows[k][i], rows[k][j], rows[k + 1][j], rows[k + 1][i]])
        lf = orient_outward(lv, lf, (0.0, 0.0, 0.0))
        ca, sa = math.cos(tx), math.sin(tx)
        cb, sb = math.cos(tz), math.sin(tz)
        for i, (x, y, z) in enumerate(lv):
            y2, z2 = y * ca - z * sa, y * sa + z * ca
            x2, y3 = x * cb - y2 * sb, x * sb + y2 * cb
            # sink the boulder so it grows out of the pond floor
            lv[i] = (x2 + cx, max(y3 + sy * 0.60, 0.0), z2 + cz)
        merge(vs, faces, lv, lf)

    centre_xz(vs)
    fit_footprint(vs, 1.0)
    sit_on_ground(vs)
    return "rocher", vs, faces, False, None

# ---------------------------------------------------------------- bamboo

def _leaf(origin, yaw, rise, L, W, droop, roll):
    """A lance-shaped blade built along +Z local, rolled about its own axis so
    the blade hangs edge-up like a real bamboo leaf, then yawed into place."""
    NSs, NC = 5, 4
    grid = []
    for si in range(NSs):
        s = si / (NSs - 1.0)
        w = max(W * (max(math.sin(math.pi * (0.03 + 0.97 * s)), 0.0) ** 0.8), 0.004)
        row = []
        for ci in range(NC):
            a = -1.0 + 2.0 * ci / (NC - 1.0)
            lz = s * L
            lx = a * w * math.cos(roll)
            ly = a * w * math.sin(roll) + rise * lz - droop * lz * lz
            x = lx * math.cos(yaw) + lz * math.sin(yaw)
            z = -lx * math.sin(yaw) + lz * math.cos(yaw)
            row.append((origin[0] + x, origin[1] + ly, origin[2] + z))
        grid.append(row)
    return grid


def build_bambou():
    vs, faces = [], []
    H = 2.0
    nodes = [0.21, 0.55, 1.00, 1.38, 1.71]        # uneven internodes

    def lean(y):
        t = y / H
        return (0.115 * (t ** 1.45), 0.040 * (t ** 1.7))

    hs = {0.0, H}
    for n in nodes:
        hs.update([n - 0.048, n - 0.013, n + 0.013, n + 0.048])
    seq = sorted(hs)

    def radius(y):
        r = 0.048 - 0.018 * (y / H)
        bulge = 0.0
        for n in nodes:
            bulge = max(bulge, 0.30 * math.exp(-((y - n) / 0.030) ** 2))
        return r * (1.0 + bulge)

    NSd = 8
    rings = []
    for y in seq:
        r = radius(y)
        lx, lz = lean(y)
        row = []
        for i in range(NSd):
            th = 2.0 * math.pi * i / NSd
            row.append(len(vs))
            vs.append((lx + r * math.cos(th), y, lz + r * math.sin(th)))
        rings.append(row)
    for k in range(len(rings) - 1):
        for i in range(NSd):
            j = (i + 1) % NSd
            faces.append([rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]])
    lx0, lz0 = lean(seq[0]); lx1, lz1 = lean(seq[-1])
    cb = len(vs); vs.append((lx0, seq[0], lz0))
    ct = len(vs); vs.append((lx1, seq[-1], lz1))
    for i in range(NSd):
        j = (i + 1) % NSd
        faces.append([cb, rings[0][i], rings[0][j]])
        faces.append([ct, rings[-1][i], rings[-1][j]])
    faces = orient_outward(vs, faces, (0.05, H / 2.0, 0.02))

    # leaves in clusters at the upper nodes, not evenly spaced
    clusters = [(nodes[2], (0.35, 1.25, 3.55)),
                (nodes[3], (2.15, 4.60, 5.55)),
                (nodes[4], (0.90, 3.90))]
    i = 0
    for ny, yaws in clusters:
        lx, lz = lean(ny)
        for yaw in yaws:
            L = 0.42 - 0.040 * (i % 3)
            add_sheet(vs, faces,
                      _leaf((lx, ny + 0.025, lz), yaw, 0.60 + 0.07 * (i % 2), L, 0.058,
                            2.05, math.radians(66.0 + 15.0 * (i % 3))),
                      0.0018)
            i += 1

    sit_on_ground(vs)
    return "bambou", vs, faces, True, None

# ------------------------------------------------------------------ export

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)

    mat = bpy.data.materials.new("gris")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.78, 0.78, 0.78, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.85
        try:
            bsdf.inputs["Metallic"].default_value = 0.0
        except Exception:
            pass

    if not os.path.isdir(OUT):
        os.makedirs(OUT)

    report = []
    for builder in (build_koi, build_nenuphar, build_rocher, build_bambou):
        name, vs, faces, smooth, morph = builder()
        lo, hi = bbox(vs)

        me = bpy.data.meshes.new(name)
        me.from_pydata([G(v) for v in vs], [], [list(f) for f in faces])
        me.validate(verbose=False)
        me.update()
        for p in me.polygons:
            p.use_smooth = smooth
        ob = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(ob)
        ob.data.materials.append(mat)

        extra = ""
        if morph is not None:
            if len(me.vertices) != len(vs):
                raise RuntimeError("%s: validate() changed the vertex count (%d -> %d), "
                                   "the shape key would be misaligned"
                                   % (name, len(vs), len(me.vertices)))
            if len(morph) != len(vs):
                raise RuntimeError("%s: morph shape has %d verts, base has %d"
                                   % (name, len(morph), len(vs)))
            ob.shape_key_add(name="Basis", from_mix=False)
            sk = ob.shape_key_add(name="dragon", from_mix=False)
            sk.value = 0.0                 # rest pose is the koi, not the dragon
            for i, p in enumerate(morph):
                sk.data[i].co = G(p)
            mlo, mhi = bbox(morph)
            extra = ("  [morph 'dragon' dim=(%.3f x %.3f x %.3f)]"
                     % (mhi[0] - mlo[0], mhi[1] - mlo[1], mhi[2] - mlo[2]))

        tris = sum(max(len(p.vertices) - 2, 0) for p in me.polygons)

        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        path = OUT + "/" + name + ".glb"
        bpy.ops.export_scene.gltf(
            filepath=path,
            export_format='GLB',
            use_selection=True,
            export_yup=True,
            export_apply=False,
            export_animations=False,
            export_cameras=False,
            export_lights=False,
            export_morph=True,
            export_morph_normal=False,     # POSITION-only target, per scene.js
            export_morph_tangent=False,
            export_materials='EXPORT',
        )
        size = os.path.getsize(path) if os.path.exists(path) else 0
        report.append((name, len(me.vertices), tris, lo, hi, size, extra))

    print("\n===== ASSET REPORT (glTF space, Y up, metres) =====")
    for name, nv, tris, lo, hi, size, extra in report:
        print("%-9s verts=%4d tris=%4d  bbox min=(%.3f, %.3f, %.3f) max=(%.3f, %.3f, %.3f)  "
              "dim=(%.3f x %.3f x %.3f)  %d bytes%s"
              % (name, nv, tris, lo[0], lo[1], lo[2], hi[0], hi[1], hi[2],
                 hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], size, extra))
    print("===== END =====\n")


main()
