"""
Imágenes perturbadoras para las teles, los cuadros y las fotos: se componen con geometría sencilla,
se renderizan en Blender (Cycles, sin ventana) y se degradan como una cinta vieja (gris, grano,
líneas, desgarros). Deterministas: cada imagen tiene su propia semilla.

    npm run art:pictures            # todas, a public/assets/textures/pictures/
    npm run art:pictures -- smile   # solo las nombradas
"""

import math
import os
import random
import sys

import bpy
from mathutils import Vector, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'assets', 'textures', 'pictures')
WIDTH, HEIGHT = 160, 120
SUPER = 2  # se renderiza al doble y se promedia: bordes sin dientes antes del grano


# ---------------------------------------------------------------- escena y materiales

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.cycles.seed = 1
    scene.render.resolution_x = WIDTH * SUPER
    scene.render.resolution_y = HEIGHT * SUPER
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'Standard'
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1)
    scene.world = world
    return scene


def material(name, value, rough=0.85, glow=0.0):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (value, value, value, 1)
    bsdf.inputs['Roughness'].default_value = rough
    if glow > 0:
        bsdf.inputs['Emission Color'].default_value = (1, 1, 1, 1)
        bsdf.inputs['Emission Strength'].default_value = glow
    return mat


def add_mesh(name, verts, faces, mat, smooth=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


# Ejes de las escenas: x a la derecha, y hacia el fondo, z arriba (la cámara mira hacia +y)

def box(center, size, mat):
    cx, cy, cz = center
    hx, hy, hz = size[0] / 2, size[1] / 2, size[2] / 2
    v = [(cx + sx * hx, cy + sy * hy, cz + sz * hz) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    return add_mesh('box', v, f, mat, smooth=False)


def tube(path, radii, mat, sides=10):
    """Tubo por los puntos de `path` con un radio en cada uno."""
    pts = [Vector(p) for p in path]
    verts, faces = [], []
    for i, c in enumerate(pts):
        d = (pts[min(len(pts) - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
        ref = Vector((1, 0, 0)) if abs(d.z) > 0.9 else Vector((0, 0, 1))
        u = d.cross(ref).normalized()
        v = d.cross(u)
        for n in range(sides):
            a = 2 * math.pi * n / sides
            verts.append(c + u * (radii[i] * math.cos(a)) + v * (radii[i] * math.sin(a)))
    for i in range(len(pts) - 1):
        for n in range(sides):
            m = (n + 1) % sides
            a, b = i * sides, (i + 1) * sides
            faces.append((a + n, a + m, b + m, b + n))
    faces.append(tuple(reversed(range(sides))))
    faces.append(tuple(range((len(pts) - 1) * sides, len(pts) * sides)))
    return add_mesh('tube', verts, faces, mat)


def camera(at, look, lens=50):
    data = bpy.data.cameras.new('cam')
    data.lens = lens
    obj = bpy.data.objects.new('cam', data)
    obj.location = at
    obj.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(obj)
    bpy.context.scene.camera = obj


def light(kind, at, power, size=0.2, look=None, angle=None):
    data = bpy.data.lights.new('light', kind)
    data.energy = power
    if kind == 'AREA':
        data.size = size
    else:
        data.shadow_soft_size = size
    if angle is not None:
        data.spot_size = angle
        data.spot_blend = 0.6
    obj = bpy.data.objects.new('light', data)
    obj.location = at
    if look is not None:
        obj.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(obj)
    return obj


# ---------------------------------------------------------------- la cara

def bump(x, z, cx, cz, rx, rz):
    return math.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2))


def head(at=(0, 0, 0), scale=1.0, seed=0, eyes=1.0, grin=0.0, scream=0.0, tilt=0.0, skin=0.55):
    """
    Cabeza que mira a la cámara (hacia -y). `eyes`: cuencas vacías (tamaño); `grin`: sonrisa que
    no cabe en la cara; `scream`: boca desencajada hasta el pecho.
    """
    rows, cols = 110, 130
    verts, faces = [], []
    off = Vector((seed * 3.1, seed * 1.7, seed * 0.9))
    for r in range(rows + 1):
        phi = math.pi * r / rows
        for c in range(cols):
            th = 2 * math.pi * c / cols
            x = math.sin(phi) * math.sin(th)
            y = -math.sin(phi) * math.cos(th)
            z = math.cos(phi)
            front = max(0.0, -y)
            # Cráneo alargado que se estrecha en la barbilla
            narrow = 1.0 - 0.32 * max(0.0, -z) ** 1.6
            px, py, pz = x * 0.82 * narrow, y * 0.9 * narrow, z * 1.12
            # La boca abierta tira de la mandíbula hacia abajo
            if scream > 0 and z < -0.15:
                pz -= scream * 0.75 * min(1.0, (-z - 0.15) / 0.5) * (0.35 + 0.65 * front)
            sink = 0.0
            if front > 0.2:
                for side in (-1, 1) if eyes > 0 else ():
                    sink += 0.34 * eyes * bump(x, z, side * 0.34, 0.1, 0.17 * eyes, 0.13 * eyes)
                sink -= 0.09 * bump(x, z, 0, 0.34, 0.55, 0.09)  # ceja
                sink -= 0.17 * bump(x, z, 0, -0.14, 0.085, 0.13) * (1 - scream)  # nariz
                if grin > 0:
                    curve = -0.45 + 0.34 * (abs(x) / 0.6) ** 2
                    mouth = math.exp(-(((z - curve) / (0.085 * grin)) ** 2)) * math.exp(-((x / 0.56) ** 8))
                    sink += 0.3 * mouth
                if scream > 0:
                    sink += 0.62 * scream * bump(x, z, 0, -0.56, 0.2, 0.34)
                if grin == 0 and scream == 0:
                    sink += 0.05 * bump(x, z, 0, -0.48, 0.3, 0.02)  # boca cerrada
            py += sink * front
            wrinkle = noise.noise(Vector((x, y, z)) * 4.5 + off) * 0.025
            k = 1.0 + wrinkle
            verts.append((px * k, py * k, pz * k))
    for r in range(rows):
        for c in range(cols):
            a, b = r * cols + c, r * cols + (c + 1) % cols
            faces.append((a, a + cols, b + cols, b))
    obj = add_mesh('head', verts, faces, material('skin%d' % int(skin * 100), skin, 0.62))
    obj.location = at
    obj.scale = (scale, scale, scale)
    obj.rotation_euler = (0, tilt, 0)

    # Lo de dentro: negro en las cuencas y en la boca, y los dientes
    def inside(center, size, mat):
        cx, cy, cz = center
        hx, hy, hz = size
        sv, sf = [], []
        for r in range(9):
            p = math.pi * r / 8
            for c in range(14):
                t = 2 * math.pi * c / 14
                sv.append((cx + hx * math.sin(p) * math.cos(t), cy + hy * math.sin(p) * math.sin(t), cz + hz * math.cos(p)))
        for r in range(8):
            for c in range(14):
                a, b = r * 14 + c, r * 14 + (c + 1) % 14
                sf.append((a, a + 14, b + 14, b))
        part = add_mesh('in', sv, sf, mat)
        part.parent = obj
        return part

    black = material('black', 0.0, 1.0)
    if eyes > 0:
        for side in (-1, 1):
            inside((side * 0.27, -0.49, 0.11), (0.115 * eyes, 0.11, 0.09 * eyes), black)
            inside((side * 0.265, -0.595, 0.1), (0.014, 0.014, 0.014), material('pin', 0.8, 0.4, 0.7))
    if grin > 0:
        tooth = material('tooth', 0.75, 0.35)
        rng = random.Random(seed + 7)
        for i in range(-13, 14):
            x = i * 0.037
            z = -0.5 + 0.38 * (abs(x) / 0.55) ** 2
            depth = -0.76 * math.sqrt(max(0.05, 1 - (x / 0.72) ** 2 - (z / 1.12) ** 2))
            inside((x, depth + 0.13, z), (0.03, 0.05, 0.06 * grin), black)
            for up in (-1, 1):
                long = rng.uniform(0.022, 0.05) * grin
                inside((x + rng.uniform(-0.006, 0.006), depth + 0.085, z + up * (0.05 * grin - long * 0.5)), (0.014, 0.02, long), tooth)
    if scream > 0:
        inside((0, -0.33, -0.62 - scream * 0.3), (0.16, 0.2, 0.34 * scream), black)
    return obj


def hand(wrist, toward, up, mat, size=1.0, spread=0.55):
    """Palma y cinco dedos larguísimos desde la muñeca hacia `toward`."""
    w, d = Vector(wrist), Vector(toward).normalized()
    side = d.cross(Vector(up)).normalized()
    knuckle = w + d * 0.1 * size
    tube([w, knuckle], [0.036 * size, 0.046 * size], mat, sides=8)
    for off, length in ((-0.036, 0.15), (-0.012, 0.19), (0.012, 0.18), (0.036, 0.13)):
        base = knuckle + side * off * size
        way = (d + side * off * 9 * spread).normalized()
        mid = base + way * length * 0.55 * size
        tip = mid + way * length * 0.45 * size
        tube([base, mid, tip], [0.013 * size, 0.012 * size, 0.006 * size], mat, sides=7)
    base = w + d * 0.03 * size - side * 0.04 * size
    tube([base, base + (d - side).normalized() * 0.09 * size], [0.016 * size, 0.008 * size], mat, sides=7)


def figure(at, mat, height=2.5, lean=0.0):
    """El que espera: abrigo largo, brazos hasta las rodillas y la cabeza ladeada."""
    x, y, z = at
    h = height / 2.5
    p = lambda dx, dy, dz: (x + dx * h, y + dy * h, z + dz * h)
    tube([p(0, 0, 0.45), p(0, 0, 1.1), p(0, 0, 1.55), p(lean * 0.4, -0.02, 1.95), p(lean * 0.5, -0.03, 2.08)],
         [0.27 * h, 0.17 * h, 0.2 * h, 0.21 * h, 0.07 * h], mat, sides=12)
    for side in (-1, 1):
        tube([p(side * 0.11, 0, 0.6), p(side * 0.12, 0, 0.0)], [0.055 * h, 0.04 * h], mat)
        shoulder, elbow, wrist = p(side * 0.21 + lean * 0.4, 0, 1.97), p(side * 0.3, -0.02, 1.34), p(side * 0.31, -0.03, 0.74)
        tube([shoulder, elbow, wrist], [0.058 * h, 0.038 * h, 0.028 * h], mat)
        hand(wrist, (side * 0.04, 0, -1), (0, 1, 0), mat, size=1.25 * h, spread=0.3)
    tube([p(lean * 0.5, -0.03, 2.08), p(lean * 0.85, -0.06, 2.2), p(lean * 1.35, -0.07, 2.4), p(lean * 1.6, -0.07, 2.47)],
         [0.06 * h, 0.125 * h, 0.12 * h, 0.04 * h], mat, sides=12)


# ---------------------------------------------------------------- degradado

def develop(path, seed, grain=0.09, tear=3, lines=0.82, gain=1.0, gamma=1.0, ghost=0.0):
    """Gris, promedio a la resolución final, fantasma de cinta, grano, líneas y desgarros."""
    img = bpy.data.images.load(path)
    w, h = img.size
    px = list(img.pixels)
    bpy.data.images.remove(img)
    out_w, out_h = w // SUPER, h // SUPER
    grey = [0.0] * (out_w * out_h)
    for j in range(out_h):
        for i in range(out_w):
            total = 0.0
            for dj in range(SUPER):
                for di in range(SUPER):
                    k = ((j * SUPER + dj) * w + i * SUPER + di) * 4
                    total += px[k] * 0.3 + px[k + 1] * 0.59 + px[k + 2] * 0.11
            grey[j * out_w + i] = total / (SUPER * SUPER)
    rng = random.Random(seed)
    shift = [0] * out_h
    for _ in range(tear):
        start, size, move = rng.randrange(out_h), rng.randint(1, 6), rng.choice((-1, 1)) * rng.randint(3, 14)
        for j in range(start, min(out_h, start + size)):
            shift[j] = move
    final = [0.0] * (out_w * out_h * 4)
    for j in range(out_h):
        band = rng.uniform(-0.025, 0.025)
        for i in range(out_w):
            si = min(out_w - 1, max(0, i - shift[j]))
            v = grey[j * out_w + si]
            if ghost > 0:
                v = v * (1 - ghost) + grey[j * out_w + min(out_w - 1, max(0, si - 7))] * ghost
            v = max(0.0, v * gain) ** gamma
            dx, dy = (i / out_w - 0.5) * 2, (j / out_h - 0.5) * 2
            v *= 1.0 - 0.38 * (dx * dx + dy * dy) ** 1.4 / 2
            v += rng.gauss(0, grain) * (0.5 + 0.5 * (1 - min(1.0, v))) + band
            if j % 2 == 0:
                v *= lines
            v = round(min(1.0, max(0.0, v)) * 24) / 24
            k = (j * out_w + i) * 4
            final[k:k + 4] = (v, v, v, 1.0)
    out = bpy.data.images.new('out', out_w, out_h, alpha=True)
    out.pixels = final
    out.filepath_raw = path
    out.file_format = 'PNG'
    out.save()
    bpy.data.images.remove(out)


# ---------------------------------------------------------------- escenas

def scene_smile():
    head(grin=1.0, eyes=1.15, seed=1, tilt=0.16)
    camera((0.05, -3.6, -0.05), (0.02, 0, -0.06), lens=62)
    light('AREA', (-1.6, -2.2, 1.5), 55, 0.5, look=(0, 0, 0))
    light('AREA', (0.6, -1.6, -1.9), 9, 0.3, look=(0, 0, -0.3))


def scene_scream():
    head(scream=1.0, eyes=1.35, seed=2, tilt=-0.22)
    camera((-0.2, -4.4, -0.55), (0, 0, -0.45), lens=62)
    light('AREA', (0.3, -1.8, -1.9), 45, 0.35, look=(0, 0, -0.3))
    light('AREA', (2.2, -0.8, 1.2), 25, 0.4, look=(0, 0, 0))


def scene_close():
    head(at=(0.55, 0, 0), eyes=1.5, scream=0.35, seed=3, skin=0.62)
    camera((0.0, -2.9, -0.1), (0.22, 0, -0.12), lens=60)
    light('AREA', (-2.0, -0.9, 0.3), 38, 0.25, look=(0.55, 0, 0))


def scene_crowd():
    rng = random.Random(4)
    for row in range(4):
        for i in range(-4 - row, 5 + row):
            x = i * 0.62 + (row % 2) * 0.31 + rng.uniform(-0.07, 0.07)
            z = row * 0.34 - 0.42 + rng.uniform(-0.09, 0.09)
            head(at=(x, row * 0.9, z), scale=0.24, seed=10 + row * 20 + i, eyes=1.1, skin=0.6)
    camera((0, -4.2, 0.25), (0, 1.0, 0.1), lens=52)
    light('AREA', (0, -2.6, 2.0), 60, 1.6, look=(0, 0.8, 0))


def platform(length=26.0):
    """Andén con su bóveda, la vía a un lado y tubos espaciados."""
    wall, floor = material('wall', 0.35, 0.6), material('floor', 0.16, 0.7)
    box((0.9, length / 2, -0.05), (3.4, length, 0.1), floor)
    box((-2.3, length / 2, -0.85), (2.6, length, 0.1), material('pit', 0.04))
    box((2.7, length / 2, 1.6), (0.2, length, 3.4), wall)
    box((-3.7, length / 2, 1.0), (0.2, length, 4.0), wall)
    box((-0.5, length / 2, 3.35), (6.6, length, 0.1), material('roof', 0.1))
    box((0, length + 0.2, 1.6), (7.0, 0.2, 4.0), material('end', 0.02))
    box((-0.75, length / 2, 0.005), (0.12, length, 0.02), material('edge', 0.65))
    for x in (-2.85, -1.75):
        box((x, length / 2, -0.72), (0.08, length, 0.12), material('rail', 0.4, 0.25))
    for k in range(int(length // 4)):
        y = 3.0 + k * 4.0
        box((0.9, y, 3.26), (0.12, 1.1, 0.06), material('tube', 0.8, 0.5, 4.0 if k % 3 != 2 else 0.0))
        if k % 3 != 2:
            light('POINT', (0.9, y, 3.0), 38, 0.1)


def scene_platform():
    platform()
    figure((0.55, 8.0, 0), material('coat', 0.012, 1.0), height=2.75, lean=0.16)
    box((0.55, 13.4, 1.5), (2.6, 0.1, 2.6), material('veil', 0.5, 0.9, 0.35))
    camera((0.5, 0, 1.55), (0.3, 8, 1.3), lens=46)


def scene_tunnel():
    wall = material('brick', 0.22, 0.75)
    for k in range(16):
        y = 2.0 + k * 1.6
        ring = [(2.2 * math.cos(a), y, 1.2 + 2.2 * math.sin(a)) for a in [math.pi * i / 10 - 0.35 for i in range(13)]]
        tube(ring, [0.16] * len(ring), wall, sides=8)
    box((0, 14, -0.45), (5.0, 28, 0.1), material('bed', 0.07))
    for x in (-0.7, 0.7):
        box((x, 14, -0.36), (0.08, 28, 0.1), material('rail', 0.4, 0.2))
    for k in range(50):
        box((0, 0.8 + k * 0.55, -0.39), (2.0, 0.18, 0.04), material('tie', 0.1))
    light('POINT', (0, 0.5, 1.6), 140, 0.15)
    pin = material('pin', 0.8, 0.4, 7.0)
    for x in (-0.1, 0.1):
        tube([(x + 0.3, 13.45, 1.93), (x + 0.3, 13.45, 1.97)], [0.03, 0.03], pin, sides=8)
    figure((0.25, 13.6, -0.4), material('coat', 0.01, 1.0), height=2.55, lean=0.05)
    light('POINT', (0.2, 21.0, 1.4), 260, 0.4)
    camera((0, -0.5, 1.2), (0.1, 12, 0.95), lens=52)


def scene_sleeper():
    """Alguien dormido en un banco, y lo que le mira dormir."""
    platform(18.0)
    wood, iron = material('wood', 0.3, 0.6), material('iron', 0.08, 0.4)
    for i in range(3):
        box((1.85, 4.6, 0.46), (0.16, 2.1, 0.04), wood) if i == 0 else box((1.85 + (i - 1) * 0.0, 4.6, 0.7 + i * 0.13), (0.05, 2.1, 0.09), wood)
    box((1.7, 4.6, 0.46), (0.16, 2.1, 0.04), wood)
    box((1.52, 4.6, 0.46), (0.16, 2.1, 0.04), wood)
    for y in (3.7, 5.5):
        box((1.68, y, 0.22), (0.5, 0.08, 0.44), iron)
    body = material('cloth', 0.42, 0.9)
    tube([(1.66, 3.95, 0.66), (1.66, 4.45, 0.7), (1.68, 4.95, 0.62), (1.67, 5.55, 0.56)], [0.2, 0.2, 0.15, 0.08], body, sides=12)
    head(at=(1.62, 3.66, 0.66), scale=0.14, eyes=0.0, seed=8, skin=0.5)
    tube([(1.56, 4.1, 0.72), (1.38, 4.35, 0.5), (1.34, 4.4, 0.22)], [0.06, 0.045, 0.03], body)
    hand((1.34, 4.4, 0.22), (0, 0.1, -1), (1, 0, 0), material('skin50', 0.5), size=0.8, spread=0.3)
    figure((0.95, 5.2, 0), material('coat', 0.012, 1.0), height=2.75, lean=-0.2)
    light('AREA', (-0.6, 2.6, 2.6), 45, 0.6, look=(1.6, 4.5, 0.5))
    camera((-0.5, 0.5, 1.75), (1.35, 4.6, 0.95), lens=44)


def scene_glass():
    """Manos contra un cristal desde el lado oscuro."""
    skin = material('skin55', 0.55, 0.62)
    for x, z, lean, size in ((-0.55, -0.12, 0.22, 1.5), (0.5, 0.02, -0.18, 1.45), (0.02, -0.55, 0.05, 1.0), (-0.12, 0.34, -0.4, 0.8)):
        depth = 0.0 if size > 1.2 else 0.28
        hand((x, depth, z), (lean, 0, 1), (0, 1, 0), skin, size=size * 1.6, spread=0.75)
        tube([(x, depth, z), (x - lean * 0.6, depth + 0.5, z - 0.75)], [0.055, 0.07], skin)
    head(at=(0.1, 1.15, 0.05), scale=0.36, scream=0.6, eyes=1.3, seed=9, skin=0.35)
    camera((0, -2.4, 0.0), (0, 0, 0.0), lens=58)
    light('AREA', (-1.2, -0.9, 0.9), 22, 0.4, look=(0, 0, 0))
    light('AREA', (0.9, 0.55, -0.8), 14, 0.2, look=(0.1, 1.15, 0.0))


# nombre → (escena, semilla del degradado, ajustes)
PICTURES = {
    'smile': (scene_smile, 11, {}),
    'scream': (scene_scream, 12, {'ghost': 0.3, 'tear': 6}),
    'close': (scene_close, 13, {'grain': 0.11}),
    'crowd': (scene_crowd, 14, {'grain': 0.06, 'gain': 1.5, 'gamma': 0.95}),
    'platform': (scene_platform, 15, {'gain': 1.15, 'gamma': 1.05, 'grain': 0.07}),
    'tunnel': (scene_tunnel, 16, {'gain': 1.45, 'gamma': 0.85, 'grain': 0.06}),
    'sleeper': (scene_sleeper, 17, {'grain': 0.055, 'tear': 2, 'gain': 1.3}),
    'glass': (scene_glass, 18, {'ghost': 0.2}),
}


def main():
    os.makedirs(OUT, exist_ok=True)
    wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for name in wanted or PICTURES:
        build, seed, opts = PICTURES[name]
        scene = reset()
        build()
        path = os.path.join(OUT, name + '.png')
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        develop(path, seed, **opts)
        print('imagen', name)


main()
