"""
Kit de piezas de estación. Se ejecuta con Blender sin ventana:

    npm run art:kit
    (equivale a: blender --background --python tools/blender/kit.py)

Genera `public/assets/models/kit.glb`: un objeto por pieza, con el nombre que usa el juego
(`src/world/kitSpec.ts`), un material por «ranura» (el juego decide color y textura según el
estilo de la estación), UV por proyección de caja en metros y un sombreado horneado en el color
de vértice. Es determinista: no usa azar.

Coordenadas en las que se modela (las del juego, en metros): x a lo ancho, y arriba, z hacia
delante. Las piezas «de pared» tienen la espalda en z = 0; las demás van centradas en el origen.
Al crear la malla se pasan a las de Blender (Z arriba); el exportador glTF las deshace.
"""

import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import corpses  # noqa: E402  (cuerpos y miembros)

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets', 'models', 'kit.glb')
MAX_EDGE = 1.0  # las caras mayores se trocean: las texturas afines se deforman en caras grandes


class Piece:
    """Acumula caras en coordenadas del juego. `floor`: altura del suelo para oscurecer abajo."""

    def __init__(self, name, floor=0.0):
        self.name = name
        self.floor = floor
        self.faces = []  # (ranura, [vértices], [uv], [sombra])
        self.boxes = []  # (esquina mínima, esquina máxima) de cada caja

    def _shade(self, normal, y, k):
        if normal[1] < -0.5:
            return 0.45 * k
        if normal[1] > 0.5:
            return k
        if self.floor is None:
            return 0.8 * k
        t = min(1.0, max(0.0, (y - self.floor) / 0.9))
        return (0.55 + 0.45 * t) * k

    def face(self, slot, pts, normal, k=1.0, uv=None):
        if uv is None:
            if abs(normal[1]) > 0.5:
                uv = [(p[0], p[2]) for p in pts]
            elif abs(normal[0]) > abs(normal[2]):
                uv = [(p[2], p[1]) for p in pts]
            else:
                uv = [(p[0], p[1]) for p in pts]
        self.faces.append((slot, pts, uv, [self._shade(normal, p[1], k) for p in pts]))

    def quad(self, slot, a, b, c, d, normal, k=1.0):
        """Cara a-b-c-d (antihoraria vista desde fuera), troceada si es grande."""
        def lerp(p, q, t):
            return tuple(p[i] + (q[i] - p[i]) * t for i in range(3))

        nu = max(1, math.ceil(math.dist(a, b) / MAX_EDGE))
        nv = max(1, math.ceil(math.dist(a, d) / MAX_EDGE))
        for i in range(nu):
            for j in range(nv):
                def at(u, v):
                    return lerp(lerp(a, b, u), lerp(d, c, u), v)

                self.face(slot, [at(i / nu, j / nv), at((i + 1) / nu, j / nv),
                                 at((i + 1) / nu, (j + 1) / nv), at(i / nu, (j + 1) / nv)], normal, k)

    def box(self, slot, x, y, z, w, h, d, k=1.0, skip=''):
        """Caja por su centro (x, y, z) y tamaño. `skip`: caras que no se ven (+x -x +y -y +z -z)."""
        lo, hi = self._seal([x - w / 2, y - h / 2, z - d / 2], [x + w / 2, y + h / 2, z + d / 2])
        self.boxes.append((lo, hi))
        (x0, y0, z0), (x1, y1, z1) = lo, hi
        sides = {
            'X': (((x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)), (1, 0, 0)),
            'x': (((x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)), (-1, 0, 0)),
            'Y': (((x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)), (0, 1, 0)),
            'y': (((x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)), (0, -1, 0)),
            'Z': (((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)), (0, 0, 1)),
            'z': (((x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)), (0, 0, -1)),
        }
        for key, (pts, normal) in sides.items():
            if key not in skip:
                self.quad(slot, *pts, normal, k=k)

    def _seal(self, lo, hi, slit=0.0105):
        """Cierra las holguras de hasta 1 cm con las cajas ya puestas estirando la nueva: por una
        rendija tan fina se cuela el fondo como una línea de puntos."""
        lo, hi = list(lo), list(hi)
        for a, b in self.boxes:
            for axis in range(3):
                if any(min(hi[i], b[i]) - max(lo[i], a[i]) <= 0.004 for i in range(3) if i != axis):
                    continue
                if 0 < lo[axis] - b[axis] <= slit:
                    lo[axis] = b[axis]
                if 0 < a[axis] - hi[axis] <= slit:
                    hi[axis] = a[axis]
        return lo, hi

    def picture(self, slot, x, y, z, w, h):
        """Plano mirando a +z con la imagen entera (UV 0..1): carteles y planos."""
        pts = [(x - w / 2, y - h / 2, z), (x + w / 2, y - h / 2, z), (x + w / 2, y + h / 2, z), (x - w / 2, y + h / 2, z)]
        self.faces.append((slot, pts, [(0, 0), (1, 0), (1, 1), (0, 1)], [1.0] * 4))

    def prism(self, slot, x, y, z, r, h, sides=8, r_top=None, k=1.0, caps=True):
        """Prisma vertical (cilindro low-poly) con la base en `y`."""
        r_top = r if r_top is None else r_top
        ring = [(math.cos(2 * math.pi * (i + 0.5) / sides), math.sin(2 * math.pi * (i + 0.5) / sides)) for i in range(sides)]
        for i in range(sides):
            a, b = ring[i], ring[(i + 1) % sides]
            n = ((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2)
            self.quad(slot, (x + b[0] * r, y, z + b[1] * r), (x + a[0] * r, y, z + a[1] * r),
                      (x + a[0] * r_top, y + h, z + a[1] * r_top), (x + b[0] * r_top, y + h, z + b[1] * r_top),
                      n, k=k)
        if caps:
            self.face(slot, [(x + c * r_top, y + h, z + s * r_top) for c, s in reversed(ring)], (0, 1, 0), k=k)
            self.face(slot, [(x + c * r, y, z + s * r) for c, s in ring], (0, -1, 0), k=k)

    def clip_coplanar(self, tol=0.003):
        """Quita a cada cara rectangular lo que le solapa otra posterior en el mismo plano y hacia
        el mismo lado (los detalles se añaden después que el cuerpo): si no, parpadean."""
        rects = [_rect(f) for f in self.faces]
        out = []
        for i, face in enumerate(self.faces):
            r = rects[i]
            if r is None:
                out.append(face)
                continue
            parts = [r['box']]
            for o in rects[i + 1:]:
                if o is None or o['axis'] != r['axis'] or o['sign'] != r['sign'] or abs(o['at'] - r['at']) > tol:
                    continue
                parts = [q for part in parts for q in _subtract(part, o['box'])]
            if len(parts) == 1 and parts[0] == r['box']:
                out.append(face)
            else:
                out.extend(_cut_face(face, r, q) for q in parts if q[1] - q[0] > 0.002 and q[3] - q[2] > 0.002)
        self.faces = out

    def build(self):
        self.clip_coplanar()
        slots = []
        verts, polys, uvs, colors, mats = [], [], [], [], []
        for slot, pts, uv, shade in self.faces:
            if slot not in slots:
                slots.append(slot)
            start = len(verts)
            verts.extend((p[0], -p[2], p[1]) for p in pts)
            polys.append(list(range(start, start + len(pts))))
            uvs.extend(uv)
            colors.extend(shade)
            mats.append(slots.index(slot))
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(verts, [], polys)
        for slot in slots:
            mesh.materials.append(bpy.data.materials.get(slot) or bpy.data.materials.new(slot))
        layer = mesh.uv_layers.new(name='UVMap')
        for i, uv in enumerate(uvs):
            layer.data[i].uv = uv
        attr = mesh.color_attributes.new(name='Col', type='FLOAT_COLOR', domain='CORNER')
        for i, c in enumerate(colors):
            attr.data[i].color = (*(min(1.0, x) for x in c), 1.0) if isinstance(c, tuple) else (c, c, c, 1.0)
        mesh.color_attributes.active_color = attr
        for i, poly in enumerate(mesh.polygons):
            poly.material_index = mats[i]
            poly.use_smooth = False
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)


def _rect(face):
    """La cara como rectángulo alineado con los ejes (`None` si no lo es)."""
    pts = face[1]
    if len(pts) != 4:
        return None
    for axis in range(3):
        values = [p[axis] for p in pts]
        if max(values) - min(values) > 1e-6:
            continue
        u, v = (axis + 1) % 3, (axis + 2) % 3
        us, vs = [p[u] for p in pts], [p[v] for p in pts]
        box = (min(us), max(us), min(vs), max(vs))
        # Rectángulo de verdad: cada vértice en una esquina
        if any(min(abs(p[u] - box[0]), abs(p[u] - box[1])) > 1e-6 or
               min(abs(p[v] - box[2]), abs(p[v] - box[3])) > 1e-6 for p in pts):
            return None
        a, b, d = pts[0], pts[1], pts[2]
        turn = (b[u] - a[u]) * (d[v] - a[v]) - (b[v] - a[v]) * (d[u] - a[u])
        return {'axis': axis, 'sign': 1 if turn > 0 else -1, 'at': values[0], 'box': box, 'u': u, 'v': v}
    return None


def _subtract(r, c):
    """El rectángulo `r` (u0, u1, v0, v1) sin lo que solape con `c`."""
    if c[0] >= r[1] - 1e-6 or c[1] <= r[0] + 1e-6 or c[2] >= r[3] - 1e-6 or c[3] <= r[2] + 1e-6:
        return [r]
    u0, u1 = max(r[0], c[0]), min(r[1], c[1])
    out = []
    if c[0] > r[0]:
        out.append((r[0], c[0], r[2], r[3]))
    if c[1] < r[1]:
        out.append((c[1], r[1], r[2], r[3]))
    if c[2] > r[2]:
        out.append((u0, u1, r[2], c[2]))
    if c[3] < r[3]:
        out.append((u0, u1, c[3], r[3]))
    return out


def _cut_face(face, r, part):
    """Un trozo de `face`, con las UV y la sombra interpoladas y el mismo sentido de giro."""
    slot, pts, uv, shade = face
    u, v, (u0, u1, v0, v1) = r['u'], r['v'], r['box']
    corner = {}
    for p, t, s in zip(pts, uv, shade):
        corner[(abs(p[u] - u1) < 1e-6, abs(p[v] - v1) < 1e-6)] = (t, s)

    def mix(a, b, c, d, fu, fv):
        return (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv

    new_pts, new_uv, new_shade = [], [], []
    for p in pts:
        q = list(p)
        q[u] = part[1] if abs(p[u] - u1) < 1e-6 else part[0]
        q[v] = part[3] if abs(p[v] - v1) < 1e-6 else part[2]
        fu, fv = (q[u] - u0) / (u1 - u0), (q[v] - v0) / (v1 - v0)
        k = [corner[(False, False)], corner[(True, False)], corner[(False, True)], corner[(True, True)]]
        new_uv.append(tuple(mix(k[0][0][i], k[1][0][i], k[2][0][i], k[3][0][i], fu, fv) for i in range(2)))
        new_shade.append(mix(k[0][1], k[1][1], k[2][1], k[3][1], fu, fv))
        new_pts.append(tuple(q))
    return (slot, new_pts, new_uv, new_shade)


# --- Mobiliario (de pared: espalda en z = 0) --------------------------------------------------

def bench():
    p = Piece('bench')
    for z in (0.2, 0.33, 0.46):
        p.box('seat', 0, 0.45, z, 1.8, 0.05, 0.1)
    for y in (0.66, 0.86):
        p.box('seat', 0, y, 0.07, 1.8, 0.15, 0.05)
    for x in (-0.8, 0, 0.8):
        p.box('metal', x, 0.21, 0.42, 0.06, 0.43, 0.06)
        p.box('metal', x, 0.21, 0.12, 0.06, 0.43, 0.06)
        p.box('metal', x, 0.4, 0.27, 0.06, 0.05, 0.4)
        p.box('metal', x, 0.68, 0.03, 0.05, 0.54, 0.04)
    for x in (-0.87, 0.87):  # reposabrazos
        p.box('metal', x, 0.66, 0.27, 0.06, 0.05, 0.44)
        p.box('metal', x, 0.55, 0.45, 0.05, 0.2, 0.05)
    return p


def vending():
    p = Piece('vending')
    p.box('machine', 0, 0.99, 0.37, 0.9, 1.82, 0.74)
    p.box('dark', 0, 0.04, 0.37, 0.8, 0.08, 0.66)
    p.box('machine3', 0, 1.82, 0.755, 0.82, 0.12, 0.03, skip='z')  # rótulo
    p.box('glow', -0.11, 1.19, 0.748, 0.58, 1.0, 0.012, skip='z')  # vitrina encendida
    colors = ('machine2', 'machine3', 'bin', 'seat')
    for row, y in enumerate((0.84, 1.1, 1.36, 1.6)):
        p.box('dark', -0.11, y - 0.1, 0.765, 0.58, 0.02, 0.03)
        for col in range(4):
            p.box(colors[(row + col) % 4], -0.32 + col * 0.14, y - 0.01, 0.766, 0.07, 0.16, 0.025, skip='z')
    for x in (-0.42, 0.2):
        p.box('metal', x, 1.19, 0.772, 0.035, 1.06, 0.045)
    p.box('metal', -0.11, 1.71, 0.772, 0.66, 0.035, 0.045)
    p.box('metal', -0.11, 0.67, 0.772, 0.66, 0.035, 0.045)
    p.box('metal', 0.33, 1.28, 0.76, 0.17, 0.62, 0.04)  # monedero
    p.box('dark', 0.33, 1.46, 0.785, 0.1, 0.16, 0.01)
    p.box('dark', 0.33, 1.18, 0.785, 0.02, 0.1, 0.01)
    p.box('dark', -0.11, 0.38, 0.76, 0.6, 0.22, 0.03)  # recogida
    p.box('metal', -0.11, 0.5, 0.775, 0.66, 0.035, 0.035)
    return p


def ticket():
    p = Piece('ticket')
    p.box('machine2', 0, 0.55, 0.23, 0.7, 1.1, 0.46)
    p.box('dark', 0, 0.05, 0.25, 0.62, 0.1, 0.44)
    p.box('machine2', 0, 1.27, 0.19, 0.7, 0.34, 0.38)
    p.box('metal', 0, 1.09, 0.45, 0.66, 0.04, 0.14)  # repisa
    p.box('glow', -0.08, 1.28, 0.39, 0.34, 0.2, 0.01, skip='z')
    p.box('metal', 0.23, 1.28, 0.392, 0.14, 0.22, 0.02)
    for row in range(3):
        for col in range(3):
            p.box('dark', 0.19 + col * 0.04, 1.33 - row * 0.05, 0.408, 0.026, 0.03, 0.012)
    p.box('machine3', 0, 1.47, 0.2, 0.72, 0.06, 0.42)
    p.box('metal', 0, 0.86, 0.47, 0.44, 0.16, 0.03)
    p.box('dark', -0.08, 0.88, 0.49, 0.16, 0.02, 0.012)
    p.box('dark', 0.12, 0.84, 0.49, 0.1, 0.07, 0.012)
    p.box('dark', 0, 0.42, 0.465, 0.4, 0.16, 0.02)
    return p


def litter_bin():
    p = Piece('bin')
    p.prism('bin', 0, 0.04, 0.27, 0.22, 0.74, sides=8, r_top=0.25)
    p.prism('dark', 0, 0.0, 0.27, 0.19, 0.04, sides=8)
    for y in (0.2, 0.66):
        p.prism('metal', 0, y, 0.27, 0.256, 0.05, sides=8, caps=False)
    p.prism('metal', 0, 0.78, 0.27, 0.27, 0.07, sides=8, r_top=0.2)
    p.prism('dark', 0, 0.851, 0.27, 0.12, 0.012, sides=8)
    return p


def framed(name, slot, frame, w, h, y):
    p = Piece(name, floor=None)
    p.picture(slot, 0, y, 0.035, w - 0.1, h - 0.1)
    p.box(frame, 0, y + h / 2 - 0.025, 0.025, w, 0.05, 0.05)
    p.box(frame, 0, y - h / 2 + 0.025, 0.025, w, 0.05, 0.05)
    for x in (-w / 2 + 0.025, w / 2 - 0.025):
        p.box(frame, x, y, 0.025, 0.05, h - 0.1, 0.05)
    p.box('dark', 0, y, 0.012, w - 0.02, h - 0.02, 0.02, skip='z')
    return p


def stall():
    p = Piece('stall')
    for x in (-0.48, 0.48):
        p.box('stall', x, 1.12, 0.49, 0.04, 1.76, 0.98)
    for x in (-0.44, 0.42):
        p.box('metal', x, 1.02, 0.975, 0.08, 2.0, 0.05)  # jambas, hasta el suelo
    p.box('metal', 0, 2.02, 0.975, 0.96, 0.06, 0.05)
    # El váter: pie, taza con su aro, agua y cisterna con el pulsador
    p.prism('porcelain', 0, 0.02, 0.36, 0.11, 0.24, sides=8, r_top=0.14, k=0.85)
    p.prism('porcelain', 0, 0.26, 0.38, 0.15, 0.12, sides=8, r_top=0.19, caps=False)
    for x in (-0.15, 0.15):
        p.box('porcelain', x, 0.4, 0.38, 0.06, 0.04, 0.4)
    for z in (0.21, 0.55):
        p.box('porcelain', 0, 0.4, z, 0.24, 0.04, 0.06)
    p.box('screen', 0, 0.3, 0.38, 0.22, 0.006, 0.22)  # agua
    p.box('porcelain', 0, 0.78, 0.1, 0.42, 0.34, 0.18)  # cisterna
    p.box('porcelain', 0, 0.965, 0.1, 0.44, 0.03, 0.2)
    p.box('steel', 0, 0.99, 0.1, 0.08, 0.02, 0.08)
    p.box('metal', 0, 0.5, 0.07, 0.05, 0.24, 0.05)
    p.box('porcelain', 0.425, 0.72, 0.5, 0.09, 0.11, 0.11)  # papel
    p.box('metal', 0.45, 0.8, 0.5, 0.04, 0.03, 0.13)
    return p


def sink():
    p = Piece('sink')
    p.prism('porcelain', 0, 0.0, 0.17, 0.09, 0.72, sides=8, r_top=0.12)
    p.box('porcelain', 0, 0.76, 0.22, 0.55, 0.08, 0.42)
    for x in (-0.255, 0.255):
        p.box('porcelain', x, 0.84, 0.22, 0.04, 0.08, 0.42)
    p.box('porcelain', 0, 0.84, 0.41, 0.47, 0.08, 0.04)
    p.box('porcelain', 0, 0.85, 0.07, 0.47, 0.1, 0.12)
    p.box('dark', 0, 0.803, 0.26, 0.06, 0.008, 0.06)
    p.box('metal', 0, 0.95, 0.07, 0.04, 0.1, 0.04)
    p.box('metal', 0, 1.0, 0.13, 0.03, 0.03, 0.16)
    for x in (-0.12, 0.12):
        p.box('metal', x, 0.93, 0.07, 0.05, 0.05, 0.05)
    p.box('mirror', 0, 1.46, 0.02, 0.5, 0.62, 0.015, skip='z')
    for y in (1.13, 1.79):
        p.box('metal', 0, y, 0.025, 0.56, 0.04, 0.035)
    for x in (-0.27, 0.27):
        p.box('metal', x, 1.46, 0.025, 0.04, 0.62, 0.035)
    return p


def crate(p, x, y, z, s):
    """Caja de madera: cuerpo y listones en las aristas, con la base en `y`."""
    t = 0.07
    p.box('crate', x, y + s / 2, z, s - 0.04, s - 0.04, s - 0.04)
    for dx in (-1, 1):
        for dz in (-1, 1):
            p.box('wood', x + dx * (s - t) / 2, y + s / 2, z + dz * (s - t) / 2, t, s, t)
    for dy in (t / 2, s - t / 2):
        for dz in (-1, 1):
            p.box('wood', x, y + dy, z + dz * (s - t) / 2, s - 2 * t, t, t)
        for dx in (-1, 1):
            p.box('wood', x + dx * (s - t) / 2, y + dy, z, t, t, s - 2 * t)


def crates():
    p = Piece('crates')
    crate(p, 0, 0, 0.475, 0.94)
    crate(p, 0.06, 0.94, 0.46, 0.8)
    return p


def shelf():
    p = Piece('shelf')
    for x in (-0.68, 0.68):
        for z in (0.03, 0.47):
            p.box('metal', x, 0.95, z, 0.045, 1.9, 0.045)
    for y in (0.12, 0.62, 1.12, 1.62):
        p.box('shelf', 0, y, 0.25, 1.4, 0.04, 0.5)
    for x, y, w, h in ((-0.4, 0.14, 0.42, 0.34), (0.2, 0.14, 0.5, 0.26), (-0.15, 0.64, 0.6, 0.3),
                       (0.4, 0.64, 0.32, 0.4), (-0.42, 1.14, 0.3, 0.3), (0.28, 1.14, 0.55, 0.36),
                       (-0.2, 1.64, 0.5, 0.24)):
        p.box('crate', x, y + h / 2, 0.26, w, h, 0.38)
        p.box('wood', x, y + h / 2, 0.454, w * 0.3, h * 0.25, 0.006, skip='z')
    return p


def desk():
    p = Piece('desk')
    p.box('desk', 0, 0.74, 0.4, 1.6, 0.05, 0.8)
    # Cajonera hueca: los cajones son piezas aparte (`desk_drawer`)
    for x in (0.28, 0.76):
        p.box('desk', x, 0.37, 0.4, 0.02, 0.69, 0.7)
    p.box('desk', 0.52, 0.37, 0.06, 0.46, 0.69, 0.02)
    p.box('dark', 0.52, 0.035, 0.4, 0.46, 0.02, 0.68)
    for x, z in ((-0.75, 0.06), (-0.75, 0.74)):
        p.box('metal', x, 0.36, z, 0.05, 0.72, 0.05)
    p.box('desk', -0.24, 0.48, 0.04, 1.0, 0.45, 0.03)
    p.box('shelf', -0.4, 0.97, 0.25, 0.44, 0.36, 0.34)  # monitor de tubo
    p.box('screen', -0.4, 0.99, 0.423, 0.34, 0.25, 0.008, skip='z')
    p.box('shelf', -0.4, 0.785, 0.28, 0.18, 0.05, 0.2)
    p.box('dark', -0.38, 0.78, 0.58, 0.46, 0.03, 0.18)
    p.box('porcelain', 0.3, 0.772, 0.45, 0.24, 0.012, 0.32)  # papeles
    p.prism('machine2', 0.62, 0.765, 0.28, 0.045, 0.1, sides=6)
    return p


def desk_drawer():
    """Cajón (origen en el centro de su frente; se saca hacia +z)."""
    p = Piece('desk_drawer', floor=None)
    p.box('desk', 0, 0, -0.012, 0.455, 0.205, 0.024)
    p.box('metal', 0, 0.015, 0.012, 0.14, 0.025, 0.02)
    p.box('dark', 0, -0.075, -0.32, 0.4, 0.014, 0.6)
    for x in (-0.205, 0.205):
        p.box('shelf', x, -0.015, -0.32, 0.014, 0.11, 0.6)
    p.box('shelf', 0, -0.015, -0.62, 0.4, 0.11, 0.014)
    p.box('porcelain', -0.06, -0.064, -0.2, 0.22, 0.008, 0.28)
    p.box('crate', 0.1, -0.052, -0.42, 0.14, 0.03, 0.18)
    p.box('metal', 0.12, -0.063, -0.14, 0.03, 0.008, 0.12)
    return p


def cabinet():
    """Armario de chapa sin puertas (son `cabinet_door`), con baldas y archivadores."""
    p = Piece('cabinet')
    for x in (-0.44, 0.44):
        p.box('cabinet', x, 0.92, 0.245, 0.02, 1.76, 0.49)
    p.box('cabinet', 0, 1.79, 0.245, 0.86, 0.02, 0.49)
    p.box('cabinet', 0, 0.05, 0.245, 0.86, 0.02, 0.49)
    p.box('dark', 0, 0.92, 0.015, 0.86, 1.72, 0.02, k=1.4)
    p.box('dark', 0, 0.02, 0.24, 0.86, 0.04, 0.44)
    for y in (0.48, 0.92, 1.36):
        p.box('shelf', 0, y, 0.23, 0.86, 0.025, 0.42)
    for x, y, w, h, slot in ((-0.3, 0.06, 0.2, 0.3, 'bin'), (-0.08, 0.06, 0.16, 0.34, 'crate'),
                             (0.24, 0.06, 0.3, 0.18, 'crate'), (-0.32, 0.5, 0.07, 0.3, 'machine'),
                             (-0.24, 0.5, 0.07, 0.3, 'machine2'), (-0.16, 0.5, 0.07, 0.28, 'bin'),
                             (0.2, 0.5, 0.34, 0.14, 'porcelain'), (-0.2, 0.94, 0.3, 0.2, 'crate'),
                             (0.2, 0.94, 0.07, 0.3, 'machine3'), (0.29, 0.94, 0.07, 0.3, 'machine'),
                             (-0.12, 1.38, 0.24, 0.1, 'porcelain'), (0.25, 1.38, 0.2, 0.24, 'bin')):
        p.box(slot, x, y + h / 2, 0.22, w, h, 0.3)
    return p


def cabinet_door():
    """Puerta del armario (origen en la bisagra, hacia +x; el frente en +z)."""
    p = Piece('cabinet_door')
    p.box('cabinet', 0.223, 0.92, 0.009, 0.442, 1.72, 0.018)
    p.box('metal', 0.37, 1.05, 0.028, 0.03, 0.18, 0.02)
    for i in range(3):
        p.box('dark', 0.22, 1.62 - i * 0.05, 0.02, 0.26, 0.015, 0.006)
    return p


def machinery():
    p = Piece('machinery')
    p.box('concrete', 0, 0.09, 0.5, 1.4, 0.18, 1.0)
    p.box('machine3', -0.28, 0.62, 0.46, 0.76, 0.88, 0.8)
    p.box('glow', -0.42, 1.1, 0.866, 0.18, 0.18, 0.01, skip='z')
    p.box('dark', -0.14, 1.08, 0.866, 0.22, 0.14, 0.012)
    for i in range(4):
        p.box('dark', -0.28, 0.66 - i * 0.09, 0.866, 0.56, 0.03, 0.012)
    p.prism('rail', 0.4, 0.18, 0.55, 0.27, 0.78, sides=8)  # motor
    for y in (0.35, 0.55, 0.75):
        p.prism('iron', 0.4, y, 0.55, 0.3, 0.05, sides=8)
    p.prism('metal', 0.4, 0.96, 0.55, 0.09, 0.4, sides=6)
    p.box('metal', 0.1, 1.33, 0.55, 0.7, 0.09, 0.09)
    p.prism('metal', -0.45, 1.06, 0.25, 0.06, 0.44, sides=6)
    p.prism('machine2', -0.45, 1.3, 0.25, 0.11, 0.04, sides=8)  # volante
    return p


def toolbench():
    p = Piece('toolbench')
    p.box('wood', 0, 0.86, 0.35, 1.8, 0.09, 0.7)
    for x in (-0.84, 0.84):
        for z in (0.07, 0.63):
            p.box('iron', x, 0.41, z, 0.07, 0.82, 0.07)
    p.box('metal', 0, 0.24, 0.35, 1.66, 0.03, 0.56)
    p.box('machine2', 0.42, 0.36, 0.36, 0.5, 0.2, 0.3)  # caja de herramientas
    p.box('metal', 0.42, 0.485, 0.36, 0.2, 0.03, 0.04)
    p.box('iron', -0.66, 0.96, 0.58, 0.16, 0.1, 0.18)  # tornillo de banco
    p.box('metal', -0.66, 0.98, 0.685, 0.18, 0.08, 0.02)
    p.box('metal', -0.2, 0.915, 0.42, 0.34, 0.02, 0.05)
    p.box('wood', 0.16, 0.925, 0.3, 0.28, 0.035, 0.035)
    p.box('iron', 0.31, 0.93, 0.3, 0.07, 0.055, 0.12)
    p.prism('machine3', 0.62, 0.905, 0.28, 0.08, 0.14, sides=8)
    p.box('wood', 0, 1.26, 0.025, 1.6, 0.54, 0.03)  # panel de herramientas
    for x, h in ((-0.6, 0.3), (-0.4, 0.22), (-0.2, 0.36), (0.1, 0.26), (0.34, 0.2), (0.6, 0.34)):
        p.box('iron', x, 1.45 - h / 2, 0.055, 0.045, h, 0.02)
    return p


def pedestal():
    p = Piece('pedestal')
    p.box('concrete', 0, 0.05, 0, 0.5, 0.1, 0.5)
    p.box('concrete', 0, 0.46, 0, 0.36, 0.72, 0.36)
    p.box('metal', 0, 0.86, 0, 0.5, 0.08, 0.5)
    p.box('stripe', 0, 0.78, 0, 0.4, 0.05, 0.4)
    return p


# --- Columnas de andén (centradas; 4,5 m, la altura del andén) --------------------------------

PILLAR_H = 4.5


def pillar_tile():
    p = Piece('pillar_tile')
    p.box('concrete', 0, 0.12, 0, 0.55, 0.24, 0.55)
    p.box('pillar', 0, PILLAR_H / 2, 0, 0.44, PILLAR_H - 0.4, 0.44)
    p.box('trim', 0, 1.5, 0, 0.47, 0.16, 0.47)
    p.box('concrete', 0, PILLAR_H - 0.24, 0, 0.52, 0.12, 0.52)
    p.box('concrete', 0, PILLAR_H - 0.09, 0, 0.55, 0.18, 0.55)
    return p


def pillar_iron():
    p = Piece('pillar_iron')
    for z in (-0.16, 0.16):
        p.box('iron', 0, PILLAR_H / 2, z, 0.34, PILLAR_H, 0.05)
    p.box('iron', 0, PILLAR_H / 2, 0, 0.05, PILLAR_H, 0.28, k=0.7)
    for y in (0.05, PILLAR_H - 0.05):
        p.box('iron', 0, y, 0, 0.55, 0.1, 0.55)
    for i in range(14):  # remaches
        y = 0.3 + i * 0.3
        for x in (-0.11, 0.11):
            for z in (-0.19, 0.19):
                p.box('rail', x, y, z, 0.035, 0.035, 0.02)
    p.box('stripe', 0, 1.0, 0, 0.37, 0.3, 0.385)
    return p


def pillar_marble():
    p = Piece('pillar_marble')
    p.box('marble', 0, 0.16, 0, 0.55, 0.32, 0.55, k=0.75)
    p.prism('brass', 0, 0.32, 0, 0.27, 0.07, sides=8)
    p.prism('marble', 0, 0.39, 0, 0.23, PILLAR_H - 1.0, sides=8, r_top=0.21)
    p.prism('brass', 0, PILLAR_H - 0.61, 0, 0.25, 0.07, sides=8)
    p.prism('marble', 0, PILLAR_H - 0.54, 0, 0.21, 0.28, sides=8, r_top=0.29)
    p.box('marble', 0, PILLAR_H - 0.19, 0, 0.52, 0.14, 0.52)
    p.box('brass', 0, PILLAR_H - 0.06, 0, 0.55, 0.12, 0.55)
    return p


def pillar_round():
    p = Piece('pillar_round')
    p.prism('dark', 0, 0, 0, 0.27, 0.3, sides=10)
    p.prism('steel', 0, 0.3, 0, 0.21, PILLAR_H - 0.5, sides=10, caps=False)
    for y in (1.15, 1.45):
        p.prism('trim', 0, y, 0, 0.222, 0.08, sides=10, caps=False)
    p.prism('steel', 0, PILLAR_H - 0.2, 0, 0.21, 0.2, sides=10, r_top=0.27)
    return p


# --- Vías, vigas y marcos ---------------------------------------------------------------------

def track():
    """3 m de vía a lo largo de z, apoyada en el fondo del foso (y = 0)."""
    p = Piece('track')
    for i in range(5):
        p.box('sleeper', 0, 0.04, -1.2 + i * 0.6, 2.3, 0.08, 0.24, skip='y')
    for x in (-0.72, 0.72):
        p.box('iron', x, 0.09, 0, 0.14, 0.02, 3.0, skip='yZz')
        p.box('iron', x, 0.125, 0, 0.04, 0.05, 3.0, skip='yZz')
        p.box('rail', x, 0.17, 0, 0.07, 0.04, 3.0, skip='yZz')
    p.box('iron', 1.22, 0.16, 0, 0.06, 0.07, 3.0, skip='Zz')  # tercer carril
    p.box('wood', 1.22, 0.23, 0, 0.16, 0.025, 3.0, skip='Zz', k=0.8)
    for z in (-0.9, 0.9):
        p.box('porcelain', 1.22, 0.1, z, 0.09, 0.07, 0.1, k=0.6)
    return p


def beam():
    """Viga de 3 m a lo ancho (x), colgando del techo (y = 0)."""
    p = Piece('beam', floor=None)
    p.box('iron', 0, -0.02, 0, 3.0, 0.04, 0.24, skip='Xx')
    p.box('iron', 0, -0.12, 0, 3.0, 0.16, 0.06, skip='Xx')
    p.box('iron', 0, -0.22, 0, 3.0, 0.04, 0.2, skip='Xx')
    for x in (-0.75, 0.75):
        p.box('iron', x, -0.12, 0, 0.05, 0.16, 0.2)
    return p


def doorframe(name, width):
    """Marco del paso entre dos módulos: a lo ancho en x, atraviesa la pared en z."""
    p = Piece(name)
    half = width / 2
    for x in (-half, half):
        p.box('concrete', x, 1.4, 0, 0.39, 2.8, 0.4)
        p.box('dark', x, 0.1, 0, 0.43, 0.2, 0.44)
    p.box('trim', 0, 2.885, 0, width + 0.39, 0.21, 0.4)
    p.box('dark', 0, 2.765, 0, width - 0.34, 0.03, 0.34)
    return p


# --- Enlaces verticales (de pared) -------------------------------------------------------------

def surround(p, width, height, depth, jamb='concrete', lintel='concrete'):
    for x in (-width / 2 + 0.11, width / 2 - 0.11):
        p.box(jamb, x, height / 2, depth / 2, 0.22, height, depth)
    p.box(lintel, 0, height - 0.14, depth / 2, width - 0.44, 0.28, depth)


def portal_stairs():
    p = Piece('portal_stairs')
    surround(p, 2.6, 2.8, 0.22)
    p.box('black', 0, 1.26, 0.015, 2.16, 2.52, 0.03, skip='z')
    # peldaños que se pierden hacia abajo, cada vez más oscuros
    for i in range(4):
        p.box('concrete', 0, 0.04 + i * 0.001, 0.62 - i * 0.14, 2.16, 0.012, 0.11, k=1.0 - i * 0.24, skip='y')
        p.box('stripe', 0, 0.052 + i * 0.001, 0.67 - i * 0.14, 2.16, 0.008, 0.03, k=1.0 - i * 0.24, skip='y')
    for x in (-0.98, 0, 0.98):
        for z in (0.3, 0.66):
            h = 0.95 if z > 0.5 else 0.82
            p.box('metal', x, h / 2, z, 0.05, h, 0.05)
        p.box('brass', x, 0.93, 0.48, 0.07, 0.06, 0.48)
    return p


def portal_elevator():
    p = Piece('portal_elevator')
    surround(p, 2.4, 2.75, 0.18, jamb='metal', lintel='metal')
    for x in (-0.48, 0.48):
        p.box('steel', x, 1.23, 0.05, 0.95, 2.46, 0.05, skip='z')
        p.box('dark', x, 1.5, 0.078, 0.12, 0.5, 0.008)
    p.box('black', 0, 1.23, 0.05, 0.03, 2.46, 0.06, skip='z')
    p.box('dark', 0, 2.61, 0.19, 0.6, 0.18, 0.02)
    p.box('glow', 0, 2.61, 0.202, 0.14, 0.1, 0.006, skip='z')
    p.box('dark', 1.09, 1.2, 0.19, 0.13, 0.28, 0.02)
    p.box('machine2', 1.09, 1.25, 0.205, 0.05, 0.05, 0.012)
    p.box('metal', 1.09, 1.15, 0.205, 0.05, 0.05, 0.012)
    p.box('metal', 0, 0.01, 0.2, 2.0, 0.02, 0.3, skip='y')
    return p


def portal_ramp():
    p = Piece('portal_ramp')
    surround(p, 2.7, 2.9, 0.3)
    p.box('black', 0, 1.3, 0.015, 2.26, 2.6, 0.03, skip='z')
    for x, w in ((-0.98, 0.3), (-0.78, 0.14), (0.78, 0.14), (0.98, 0.3)):
        p.box('concrete', x, 2.47 if abs(x) > 0.9 else 2.55, 0.14, w, 0.3 if abs(x) > 0.9 else 0.14, 0.28)
    for i in range(8):  # franja de aviso en el dintel
        p.box('stripe' if i % 2 == 0 else 'dark', -0.98 + i * 0.28, 2.76, 0.306, 0.28, 0.14, 0.012)
    for x in (-1.02, 1.02):
        p.box('metal', x, 0.95, 0.34, 0.05, 0.05, 0.08)
        p.box('metal', x, 0.95, 0.4, 0.06, 0.06, 0.06)
    return p


# --- Bajadas con hueco en el suelo: la escalera o la rampa se pierden en lo oscuro --------------
# El juego quita el suelo desde la pared hasta WELL_DEPTH (`WELL` en `world/stationGeometry.ts`).

WELL_DEPTH, WELL_DROP = 1.5, 1.2


def well_shell(p, frame_width, jamb='concrete'):
    """El hueco bajo el suelo: laterales que se oscurecen al bajar, negro al fondo y las jambas."""
    for i in range(6):
        for x in (-1.37, 1.37):
            p.box('concrete', x, -0.1 - 0.2 * i, WELL_DEPTH / 2, 0.06, 0.2, WELL_DEPTH, k=0.8 - i * 0.14)
    p.box('black', 0, -WELL_DROP / 2 - 0.05, -0.01, 2.74, WELL_DROP + 0.1, 0.04)
    for x in (-frame_width / 2 + 0.11, frame_width / 2 - 0.11):
        p.box(jamb, x, -0.45, 0.11, 0.22, 0.9, 0.22, k=0.35)
    p.box('stripe', 0, 0.004, WELL_DEPTH + 0.05, 2.68, 0.012, 0.1, skip='y')  # canto del suelo


def portal_stairs_deep():
    p = Piece('portal_stairs_deep', floor=None)
    surround(p, 2.6, 2.8, 0.22)
    p.box('black', 0, 1.26, 0.015, 2.16, 2.52, 0.03, skip='z')
    well_shell(p, 2.6)
    for i in range(6):
        top = -0.2 * (i + 1)
        z = WELL_DEPTH - 0.25 * (i + 1)
        k = max(0.06, 0.9 - i * 0.17)
        p.box('concrete', 0, (top - 1.28) / 2, z + 0.125, 2.68, top + 1.28, 0.25, k=k, skip='y')
        p.box('stripe', 0, top + 0.004, z + 0.03, 2.68, 0.01, 0.045, k=k, skip='y')
    for x in (-1.24, 1.24):  # pasamanos que bajan con la escalera
        bone(p, (x, 0.95, WELL_DEPTH + 0.12), (x, -0.25, 0.04), 0.035, 0.03, slot='brass')
        p.box('metal', x, 0.47, WELL_DEPTH + 0.12, 0.05, 0.96, 0.05)
        p.box('metal', x, -0.15, 0.75, 0.05, 0.9, 0.05, k=0.6)
    return p


def portal_ramp_deep():
    p = Piece('portal_ramp_deep', floor=None)
    surround(p, 2.7, 2.9, 0.3)
    p.box('black', 0, 1.3, 0.015, 2.26, 2.6, 0.03, skip='z')
    well_shell(p, 2.7)
    for x, w in ((-0.98, 0.3), (-0.78, 0.14), (0.78, 0.14), (0.98, 0.3)):
        p.box('concrete', x, 2.47 if abs(x) > 0.9 else 2.55, 0.14, w, 0.3 if abs(x) > 0.9 else 0.14, 0.28)
    for i in range(8):  # franja de aviso en el dintel
        p.box('stripe' if i % 2 == 0 else 'dark', -0.98 + i * 0.28, 2.76, 0.306, 0.28, 0.14, 0.012)

    def down(z):
        return (z / WELL_DEPTH - 1) * WELL_DROP

    for i in range(10):
        z1 = WELL_DEPTH * (1 - i / 10)
        z0 = WELL_DEPTH * (1 - (i + 1) / 10)
        p.quad('concrete', (-1.34, down(z1), z1), (1.34, down(z1), z1), (1.34, down(z0), z0), (-1.34, down(z0), z0),
               (0, 0.78, -0.62), k=max(0.06, 0.85 - i * 0.09))
    for i in range(5):  # traviesas
        z = WELL_DEPTH - 0.18 - i * 0.29
        p.box('dark', 0, down(z) + 0.012, z, 1.3, 0.02, 0.07, k=max(0.1, 1 - i * 0.22), skip='y')
    for x in (-0.45, 0.45):  # carriles
        bone(p, (x, down(WELL_DEPTH) + 0.04, WELL_DEPTH), (x, down(0.02) + 0.04, 0.02), 0.028, 0.02, slot='metal')
    for x in (-1.24, 1.24):
        bone(p, (x, 0.95, WELL_DEPTH + 0.12), (x, -0.25, 0.04), 0.03, 0.026, slot='metal')
        p.box('metal', x, 0.47, WELL_DEPTH + 0.12, 0.05, 0.96, 0.05)
    return p


def shutter():
    """Llegada: la escalera por la que se ha bajado, cerrada con una reja (no se sube)."""
    p = Piece('shutter')
    surround(p, 2.6, 2.8, 0.28)
    p.box('black', 0, 1.26, 0.015, 2.16, 2.52, 0.03, skip='z')
    for i in range(5):
        p.box('concrete', 0, 0.09 + i * 0.18, 0.11 - i * 0.015, 2.16, 0.18, 0.07, k=0.75 - i * 0.14)
    for i in range(12):
        p.box('iron', -0.99 + i * 0.18, 1.26, 0.2, 0.03, 2.52, 0.03)
    for y in (0.3, 1.25, 2.2):
        p.box('iron', 0, y, 0.215, 2.16, 0.06, 0.025)
    p.box('rail', 0.09, 1.1, 0.24, 0.14, 0.18, 0.05)  # candado
    return p


# --- Escondites con minipuzle ------------------------------------------------------------------

def locker():
    """Taquilla abierta (de pared): el cuerpo y sus baldas. La puerta va aparte para que gire."""
    p = Piece('locker')
    p.box('cabinet', 0, 0.95, 0.015, 0.9, 1.9, 0.03, skip='z')  # fondo
    for x in (-0.435, 0.435):
        p.box('cabinet', x, 0.95, 0.23, 0.03, 1.9, 0.4)
    for y in (0.06, 1.0, 1.885):
        p.box('cabinet', 0, y, 0.23, 0.84, 0.03, 0.4)
    p.box('dark', 0, 0.02, 0.22, 0.9, 0.04, 0.44)
    p.box('black', 0, 0.54, 0.035, 0.84, 0.92, 0.008, skip='z')
    p.box('black', 0, 1.45, 0.035, 0.84, 0.86, 0.008, skip='z')
    return p


def locker_door():
    """Puerta de la taquilla: el origen está en la bisagra y se extiende hacia +x."""
    p = Piece('locker_door')
    p.box('cabinet', 0.435, 0.97, 0, 0.87, 1.86, 0.03)
    for y in (1.56, 1.63, 1.7):
        p.box('black', 0.435, y, 0.018, 0.5, 0.025, 0.006, skip='z')  # rejilla
    p.box('steel', 0.76, 1.02, 0.035, 0.05, 0.2, 0.04)  # tirador
    p.box('brass', 0.435, 1.36, 0.02, 0.2, 0.09, 0.008)  # número
    p.box('dark', 0.76, 0.84, 0.03, 0.11, 0.11, 0.03)  # cerradura
    return p


def gate():
    """Persiana metálica que cierra un paso de 3 m (centrada; atraviesa la pared en z)."""
    p = Piece('gate')
    for i in range(14):
        y = 0.1 + i * 0.196
        p.box('metal', 0, y, 0, 2.78, 0.19, 0.06, k=1.0 if i % 2 else 0.82)
        p.box('dark', 0, y + 0.098, 0, 2.78, 0.012, 0.045)
    for x in (-1.41, 1.41):
        p.box('iron', x, 1.4, 0, 0.1, 2.8, 0.14)
    p.box('stripe', 0, 0.09, 0, 2.78, 0.1, 0.07)
    for z in (-0.05, 0.05):  # tirador y cerradura por las dos caras
        p.box('dark', 0, 0.33, z, 0.34, 0.06, 0.04)
        p.box('brass', 0.3, 0.33, z * 0.8, 0.07, 0.09, 0.03)
    return p


# --- Puertas de sala (origen en la bisagra, la hoja hacia +x) --------------------------------
# Medidas compartidas con `world/roomDoors.ts`: bisagras a 0,655 del centro del hueco, hoja
# sola de 1,045 y paño fijo en lo que queda.

LEAF_H = 2.3
HEEL = 0.04


def _hinges(p):
    for y in (0.24, 1.15, 2.06):
        p.box('metal', 0.012, y, 0, 0.03, 0.12, 0.076)


def _lever_handle(p, x, y=1.05):
    """Manilla de palanca y cerradura, por las dos caras."""
    for s in (-1, 1):
        p.box('steel', x, y, s * 0.037, 0.05, 0.14, 0.024)
        p.box('steel', x - 0.055, y + 0.02, s * 0.062, 0.14, 0.026, 0.026)
        p.box('dark', x, y - 0.14, s * 0.034, 0.04, 0.05, 0.02)


def door_glazed():
    """Media puerta de sala de público: zócalo macizo, cristal esmerilado y tirador."""
    p = Piece('door_glazed')
    w = 0.655
    left, right = -HEEL, w
    inner0, inner1 = left + 0.11, right - 0.08
    mid, span = (inner0 + inner1) / 2, inner1 - inner0
    p.box('door', (left + inner0) / 2, LEAF_H / 2, 0, inner0 - left, LEAF_H, 0.05)
    p.box('door', (inner1 + right) / 2, LEAF_H / 2, 0, right - inner1, LEAF_H, 0.05)
    p.box('door', mid, 0.46, 0, span, 0.92, 0.036)
    p.box('door', mid, 0.99, 0, span, 0.14, 0.05)
    p.box('mirror', mid, 1.6, 0, span, 1.08, 0.022)
    p.box('door', mid, 1.6, 0, span, 0.035, 0.044)
    p.box('door', mid, 2.22, 0, span, 0.16, 0.05)
    for s in (-1, 1):
        p.box('steel', mid, 0.15, s * 0.024, span - 0.04, 0.22, 0.012)  # chapa del pie
        p.box('door', mid, 0.56, s * 0.024, span - 0.12, 0.48, 0.012, k=0.82)  # cuarterón
        for y in (0.9, 1.22):
            p.box('brass', w - 0.05, y, s * 0.036, 0.026, 0.03, 0.024)
        p.box('brass', w - 0.05, 1.06, s * 0.054, 0.03, 0.4, 0.022)  # tirador
    _hinges(p)
    return p


def door_plain():
    """Media puerta metálica de equipo: mirilla, rejilla y manilla."""
    p = Piece('door_plain')
    w = 0.655
    mid = (w - HEEL) / 2
    p.box('door', mid, LEAF_H / 2, 0, w + HEEL, LEAF_H, 0.05)
    for y in (1.43, 1.85):
        p.box('metal', mid, y, 0, 0.3, 0.035, 0.078)
    for x in (mid - 0.132, mid + 0.132):
        p.box('metal', x, 1.64, 0, 0.035, 0.385, 0.078)
    p.box('mirror', mid, 1.64, 0, 0.23, 0.385, 0.064)
    for i in range(5):
        p.box('dark', mid, 0.3 + i * 0.07, 0, 0.36, 0.03, 0.074)
    for s in (-1, 1):
        p.box('steel', mid, 0.11, s * 0.031, w - 0.1, 0.16, 0.012)
    _lever_handle(p, w - 0.09)
    _hinges(p)
    return p


def door_service():
    """Puerta de servicio de una hoja: rótulo, rejilla de ventilación y chapa al pie."""
    p = Piece('door_service')
    w = 1.045
    mid = (w - HEEL) / 2
    p.box('door', mid, LEAF_H / 2, 0, w + HEEL, LEAF_H, 0.05)
    for y in (0.3, 0.72):
        p.box('metal', mid, y, 0, 0.64, 0.035, 0.076)
    for i in range(5):
        p.box('dark', mid, 0.36 + i * 0.075, 0, 0.6, 0.036, 0.07)
    for s in (-1, 1):
        p.box('steel', mid, 0.11, s * 0.031, w - 0.1, 0.16, 0.012)
        p.box('porcelain', mid, 1.56, s * 0.031, 0.26, 0.16, 0.012)
        p.box('dark', mid, 1.59, s * 0.04, 0.17, 0.028, 0.012)
        p.box('dark', mid, 1.53, s * 0.04, 0.12, 0.02, 0.012)
    _lever_handle(p, w - 0.1)
    _hinges(p)
    return p


def door_side():
    """Paño fijo junto a la puerta de una hoja, con una luz alta de cristal."""
    p = Piece('door_side')
    w = 0.265
    mid = (w - HEEL) / 2
    p.box('door', mid, LEAF_H / 2, 0, w + HEEL, LEAF_H, 0.05)
    p.box('mirror', mid + 0.01, 1.55, 0, 0.13, 0.9, 0.064)
    for y in (1.085, 2.015):
        p.box('metal', mid + 0.01, y, 0, 0.17, 0.03, 0.076)
    for x in (mid - 0.064, mid + 0.084):
        p.box('metal', x, 1.55, 0, 0.022, 0.9, 0.076)
    for s in (-1, 1):
        p.box('steel', mid, 0.11, s * 0.031, w - 0.04, 0.16, 0.012)
    return p


def door_casing():
    """Cerco del hueco (1,4 × 2,3 m), por las dos caras del muro; centrado, x a lo largo."""
    p = Piece('door_casing')
    for z, back in ((-0.166, 'Z'), (0.166, 'z')):
        for x in (-0.73, 0.73):
            p.box('door', x, 1.169, z, 0.096, 2.338, 0.032, k=0.72, skip=back)
        p.box('door', 0, 2.319, z, 1.364, 0.038, 0.032, k=0.72, skip=back)
    return p


# --- Paneles de los puzles (dorso en z = 0, centrados en altura) ------------------------------

def _panel(name):
    """Caja mural con su marco y el tubo de cables que sube."""
    p = Piece(name, floor=None)
    p.box('cabinet', 0, 0, 0.045, 0.36, 0.46, 0.09, skip='z')
    for y in (-0.214, 0.214):
        p.box('metal', 0, y, 0.096, 0.36, 0.032, 0.012)
    for x in (-0.164, 0.164):
        p.box('metal', x, 0, 0.096, 0.032, 0.396, 0.012)
    p.box('metal', -0.11, 0.68, 0.021, 0.036, 0.9, 0.038, skip='z')
    for y in (0.34, 0.9):
        p.box('dark', -0.11, y, 0.024, 0.07, 0.03, 0.046, skip='z')
    return p


def puzzle_cables():
    p = _panel('puzzle_cables')
    p.box('dark', 0, -0.005, 0.094, 0.26, 0.34, 0.012)
    colors = ('machine2', 'machine', 'machine3', 'bin')
    for i, slot in enumerate(colors):
        y = 0.11 - i * 0.075
        low = 0.11 - ((i + 2) % 4) * 0.075
        p.box(slot, -0.045, y, 0.11, 0.11, 0.018, 0.02)
        p.box(slot, 0.012, (y + low) / 2, 0.11 + i * 0.004, 0.018, abs(y - low) + 0.018, 0.02)
        p.box(slot, 0.068, low, 0.11, 0.11, 0.018, 0.02)
        for x, at in ((-0.11, y), (0.13, low)):
            p.box('brass', x, at, 0.112, 0.028, 0.036, 0.026)
    return p


def puzzle_switches():
    p = _panel('puzzle_switches')
    p.box('porcelain', 0, 0.155, 0.096, 0.26, 0.04, 0.012)
    for row, y in enumerate((0.05, -0.11)):
        for i in range(4):
            x = -0.099 + i * 0.066
            up = (i + row) % 3 != 0
            p.box('dark', x, y, 0.101, 0.044, 0.11, 0.022)
            p.box('machine2' if up else 'porcelain', x, y + (0.022 if up else -0.022), 0.127,
                  0.024, 0.04, 0.03)
    return p


def puzzle_pipes():
    p = _panel('puzzle_pipes')
    for y in (0.1, -0.1):
        p.box('steel', 0, y, 0.114, 0.26, 0.044, 0.048)
    p.box('steel', -0.07, 0, 0.114, 0.044, 0.16, 0.048)
    p.box('steel', 0.07, -0.02, 0.118, 0.044, 0.2, 0.048)
    for x, y in ((-0.07, 0.1), (-0.07, -0.1), (0.07, 0.1), (0.07, -0.1)):
        p.box('brass', x, y, 0.116, 0.064, 0.064, 0.058)
    for y in (-0.05, 0.05):
        p.box('machine2', 0.07, y - 0.01, 0.158, 0.11, 0.018, 0.018)
    for x in (0.024, 0.116):
        p.box('machine2', x, -0.01, 0.158, 0.018, 0.084, 0.018)
    p.box('metal', 0.07, -0.01, 0.146, 0.022, 0.022, 0.026)
    return p


def puzzle_tune():
    p = _panel('puzzle_tune')
    for i in range(5):
        p.box('dark', 0, 0.16 - i * 0.032, 0.096, 0.24, 0.016, 0.012)
    p.box('glow', 0, -0.035, 0.096, 0.25, 0.06, 0.012)
    p.box('machine2', 0.04, -0.035, 0.108, 0.012, 0.072, 0.012)
    for i in range(9):
        p.box('dark', -0.1 + i * 0.025, -0.053, 0.108, 0.006, 0.016, 0.012)
    for x in (-0.07, 0.07):
        p.box('steel', x, -0.14, 0.11, 0.064, 0.064, 0.04)
        p.box('dark', x, -0.122, 0.134, 0.012, 0.028, 0.012)
    return p


def puzzle_lock():
    p = _panel('puzzle_lock')
    p.box('screen', 0, 0.135, 0.096, 0.24, 0.07, 0.012)
    for row in range(4):
        for col in range(3):
            slot = 'machine2' if (row, col) == (3, 0) else 'bin' if (row, col) == (3, 2) else 'porcelain'
            p.box(slot, -0.066 + col * 0.066, 0.055 - row * 0.064, 0.101, 0.048, 0.044, 0.022)
    return p


def puzzle_sequence():
    p = _panel('puzzle_sequence')
    colors = ('machine2', 'machine', 'machine3', 'bin')
    for i, slot in enumerate(colors):
        x = -0.066 if i % 2 == 0 else 0.066
        y = 0.066 if i < 2 else -0.066
        p.box('metal', x, y, 0.098, 0.116, 0.116, 0.016)
        p.box(slot, x, y, 0.116, 0.088, 0.088, 0.022)
    p.box('porcelain', 0, -0.162, 0.096, 0.2, 0.032, 0.012)
    return p


def puzzle_order():
    p = _panel('puzzle_order')
    for i, slot in enumerate(('machine3', 'machine2', 'bin', 'machine')):
        x = -0.099 + i * 0.066
        low = (i * 3) % 4
        p.box('dark', x, 0.0, 0.096, 0.02, 0.24, 0.012)
        y = 0.07 - low * 0.045
        p.box('steel', x, y, 0.118, 0.016, 0.016, 0.04)
        p.box(slot, x, y, 0.15, 0.044, 0.044, 0.028)
        p.box('porcelain', x, -0.158, 0.096, 0.036, 0.036, 0.012)
        for n in range(i + 1):
            p.box('dark', x - 0.009 + (n % 2) * 0.018, -0.15 - (n // 2) * 0.012, 0.106,
                  0.008, 0.008, 0.012)
    return p


def puzzle_tickets():
    p = _panel('puzzle_tickets')
    p.box('screen', 0, 0.09, 0.096, 0.25, 0.14, 0.012)
    p.box('metal', 0, -0.04, 0.101, 0.2, 0.05, 0.022)
    p.box('black', 0, -0.04, 0.114, 0.15, 0.012, 0.008)
    p.box('brass', -0.02, -0.04, 0.134, 0.07, 0.006, 0.05)
    p.box('steel', 0, -0.15, 0.116, 0.2, 0.012, 0.05)
    p.box('steel', 0, -0.135, 0.138, 0.2, 0.026, 0.012)
    return p


# --- Detalles de las salas ----------------------------------------------------------------------

def hazard_sign():
    """Señal de riesgo eléctrico: placa amarilla, triángulo y rayo."""
    p = Piece('hazard_sign', floor=None)
    p.box('machine3', 0, 1.66, 0.012, 0.42, 0.38, 0.024, skip='z')
    for i in range(6):
        p.box('dark', 0, 1.55 + i * 0.045, 0.03, 0.32 - i * 0.05, 0.047, 0.014)
    for dx, dy in ((0.012, 0.07), (-0.008, 0.035), (0.008, 0.0), (-0.012, -0.035)):
        p.box('machine3', dx, 1.62 + dy, 0.044, 0.026, 0.04, 0.014)
    return p


def hand_dryer():
    p = Piece('hand_dryer', floor=None)
    p.box('steel', 0, 1.25, 0.09, 0.3, 0.28, 0.18, skip='z')
    p.box('metal', 0, 1.4, 0.075, 0.32, 0.04, 0.15, skip='z')
    p.box('dark', 0, 1.095, 0.12, 0.12, 0.05, 0.09)
    p.box('glow', 0.09, 1.31, 0.19, 0.03, 0.02, 0.012)
    return p


def coat_hooks():
    """Perchero de pared con un chaleco reflectante, un abrigo y cascos en la balda."""
    p = Piece('coat_hooks', floor=None)
    p.box('wood', 0, 1.68, 0.015, 1.2, 0.12, 0.03, skip='z')
    p.box('shelf', 0, 1.82, 0.12, 1.2, 0.03, 0.24)
    for x in (-0.48, -0.16, 0.16, 0.48):
        p.box('metal', x, 1.66, 0.062, 0.025, 0.025, 0.07)
    # Chaleco, con sus bandas
    p.box('machine3', -0.48, 1.34, 0.085, 0.3, 0.6, 0.05)
    for y in (1.18, 1.34):
        p.box('porcelain', -0.48, y, 0.118, 0.3, 0.04, 0.016)
    p.box('machine', 0.16, 1.24, 0.085, 0.34, 0.8, 0.07)  # abrigo
    p.box('dark', 0.16, 1.66, 0.1, 0.16, 0.05, 0.05)
    for x, slot in ((-0.3, 'machine3'), (0.04, 'porcelain')):
        p.prism(slot, x, 1.835, 0.12, 0.11, 0.05, sides=8)
        p.prism(slot, x, 1.885, 0.12, 0.09, 0.07, sides=8, r_top=0.05)
    return p


def cable_reel():
    """Carrete de cable tumbado."""
    p = Piece('cable_reel')
    p.prism('wood', 0, 0.0, 0.36, 0.34, 0.07, sides=10)
    p.prism('dark', 0, 0.07, 0.36, 0.25, 0.48, sides=10)
    p.prism('wood', 0, 0.55, 0.36, 0.34, 0.07, sides=10)
    p.box('metal', 0, 0.625, 0.36, 0.1, 0.012, 0.1)
    return p


def wall_clock():
    """Reloj de estación: esfera blanca ochavada y agujas."""
    p = Piece('wall_clock', floor=None)
    y = 2.06
    for w, h in ((0.36, 0.22), (0.3, 0.3), (0.22, 0.36)):
        p.box('dark', 0, y, 0.026, w, h, 0.052, skip='z')
    for w, h in ((0.3, 0.18), (0.25, 0.25), (0.18, 0.3)):
        p.box('porcelain', 0, y, 0.058, w, h, 0.012, skip='z')
    p.box('black', 0, y + 0.05, 0.07, 0.022, 0.12, 0.012, skip='z')
    p.box('black', 0.038, y, 0.07, 0.09, 0.022, 0.012, skip='z')
    for dx, dy in ((0, 0.125), (0, -0.125), (0.125, 0), (-0.125, 0)):
        p.box('dark', dx, y + dy, 0.07, 0.018, 0.018, 0.012, skip='z')
    return p


def cable_tray():
    """Dos metros de bandeja de cables en alto, con sus escuadras."""
    p = Piece('cable_tray', floor=None)
    for z in (0.03, 0.25):
        p.box('metal', 0, 2.19, z, 2.0, 0.06, 0.02)
    for i in range(9):
        p.box('metal', -0.96 + i * 0.24, 2.17, 0.14, 0.04, 0.016, 0.2)
    for z, slot in ((0.075, 'black'), (0.12, 'machine2'), (0.165, 'black'), (0.21, 'machine')):
        p.box(slot, 0, 2.196, z, 2.0, 0.036, 0.034)
    for x in (-0.72, 0.72):
        p.box('dark', x, 2.15, 0.125, 0.04, 0.024, 0.25, skip='z')
    return p


def rubber_mat():
    p = Piece('rubber_mat')
    p.box('black', 0, 0.007, 0, 1.5, 0.014, 0.7, skip='y')
    for z in (-0.32, 0.32):
        p.box('machine3', 0, 0.018, z, 1.44, 0.008, 0.03, skip='y')
    return p


def floor_drain():
    p = Piece('floor_drain', floor=None)
    p.box('metal', 0, 0.006, 0, 0.34, 0.012, 0.34, skip='y')
    for i in range(5):
        p.box('black', 0, 0.015, -0.11 + i * 0.055, 0.27, 0.006, 0.024, skip='y')
    return p


# --- Encima de los mostradores (origen en la encimera) ------------------------------------------

def counter_papers():
    p = Piece('counter_papers', floor=None)
    for x, n, turn in ((-0.14, 5, 0.012), (0.17, 3, -0.014)):
        for i in range(n):
            p.box('porcelain' if i % 2 == 0 else 'shelf', x + (i % 2) * turn, 0.013 + i * 0.024, 0, 0.26, 0.024, 0.34)
        top = n * 0.024 + 0.006
        p.box('dark', x, top, -0.09, 0.2, 0.012, 0.05)
        for z in (0.0, 0.06):
            p.box('cabinet', x, top, z, 0.2, 0.012, 0.022)
    return p


def counter_jars():
    p = Piece('counter_jars', floor=None)
    for x, slot in ((-0.17, 'machine2'), (0.0, 'machine3'), (0.17, 'bin')):
        p.prism(slot, x, 0.0, 0, 0.07, 0.11, sides=8)
        p.prism('mirror', x, 0.11, 0, 0.07, 0.07, sides=8)
        p.prism('brass', x, 0.18, 0, 0.055, 0.025, sides=8)
    return p


def counter_cups():
    p = Piece('counter_cups', floor=None)
    p.box('steel', 0, 0.008, 0, 0.44, 0.016, 0.3)
    for x, z in ((-0.12, 0.04), (0.02, -0.06)):
        p.prism('porcelain', x, 0.016, z, 0.06, 0.012, sides=8)
        p.prism('porcelain', x, 0.028, z, 0.032, 0.07, sides=8, r_top=0.042)
        p.box('porcelain', x + 0.052, 0.062, z, 0.028, 0.034, 0.014)
    p.prism('steel', 0.14, 0.016, 0.04, 0.05, 0.09, sides=8, r_top=0.038)
    p.box('dark', 0.14, 0.118, 0.04, 0.025, 0.025, 0.025)
    return p


def counter_phone():
    p = Piece('counter_phone', floor=None)
    p.box('dark', -0.08, 0.035, 0, 0.2, 0.07, 0.18)
    p.box('black', -0.08, 0.095, -0.05, 0.22, 0.045, 0.05)
    for x in (-0.175, 0.015):
        p.box('black', x, 0.075, -0.05, 0.05, 0.05, 0.07)
    for row in range(3):
        for col in range(3):
            p.box('porcelain', -0.115 + col * 0.034, 0.076, 0.012 + row * 0.028, 0.022, 0.012, 0.018)
    # Flexo
    p.prism('metal', 0.18, 0.0, -0.02, 0.06, 0.02, sides=8)
    p.box('metal', 0.18, 0.14, -0.02, 0.02, 0.24, 0.02)
    p.box('bin', 0.14, 0.28, -0.02, 0.14, 0.07, 0.1)
    p.box('glow', 0.13, 0.24, -0.02, 0.09, 0.012, 0.06)
    return p


def counter_ledger():
    """Libro de registro abierto, un bolígrafo y el timbre."""
    p = Piece('counter_ledger', floor=None)
    p.box('desk', -0.1, 0.01, 0, 0.36, 0.02, 0.26)
    for x in (-0.185, -0.015):
        p.box('porcelain', x, 0.03, 0, 0.158, 0.022, 0.24)
        for i in range(4):
            p.box('cabinet', x, 0.045, -0.07 + i * 0.045, 0.12, 0.01, 0.012)
    p.box('machine', 0.02, 0.05, 0.02, 0.014, 0.014, 0.15)
    p.prism('brass', 0.19, 0.0, 0.02, 0.07, 0.02, sides=8)
    p.prism('brass', 0.19, 0.02, 0.02, 0.055, 0.045, sides=8, r_top=0.018)
    p.box('dark', 0.19, 0.074, 0.02, 0.018, 0.022, 0.018)
    return p


def counter_scale():
    """Balanza de equipajes y un taco de etiquetas."""
    p = Piece('counter_scale', floor=None)
    p.box('metal', -0.08, 0.03, 0, 0.32, 0.06, 0.28)
    p.box('steel', -0.08, 0.068, 0, 0.34, 0.016, 0.3)
    p.box('metal', -0.08, 0.14, -0.12, 0.05, 0.13, 0.03)
    p.box('cabinet', -0.08, 0.25, -0.12, 0.17, 0.11, 0.06)
    p.box('porcelain', -0.08, 0.25, -0.085, 0.13, 0.075, 0.012, skip='z')
    p.box('machine2', -0.07, 0.25, -0.074, 0.012, 0.05, 0.012)
    for i in range(3):
        p.box('crate', 0.18 + i * 0.008, 0.008 + i * 0.016, 0.02 - i * 0.012, 0.1, 0.016, 0.16)
    return p


# --- Lámparas (cuelgan de su punto de luz; el techo está 0,05 m por encima) --------------------
# El cuerpo y la parte que brilla van por separado: la que brilla parpadea y se apaga.

def lamp_tube():
    p = Piece('lamp_tube', floor=None)
    p.box('metal', 0, 0.04, 0, 1.36, 0.02, 0.22)
    for x in (-0.63, 0.63):
        p.box('dark', x, 0.0, 0, 0.07, 0.07, 0.17)
    return p


def lamp_tube_glow():
    p = Piece('lamp_tube_glow', floor=None)
    p.box('glow', 0, -0.005, 0, 1.19, 0.05, 0.12)
    return p


def lamp_globe():
    p = Piece('lamp_globe', floor=None)
    p.prism('brass', 0, 0.0, 0, 0.11, 0.05, sides=8)
    p.prism('brass', 0, -0.22, 0, 0.018, 0.22, sides=6, caps=False)
    p.prism('brass', 0, -0.27, 0, 0.09, 0.05, sides=8, r_top=0.04)
    p.prism('brass', 0, -0.55, 0, 0.035, 0.04, sides=6)
    return p


def lamp_globe_glow():
    p = Piece('lamp_globe_glow', floor=None)
    p.prism('glow', 0, -0.51, 0, 0.07, 0.07, sides=8, r_top=0.14)
    p.prism('glow', 0, -0.44, 0, 0.14, 0.1, sides=8)
    p.prism('glow', 0, -0.34, 0, 0.14, 0.07, sides=8, r_top=0.08)
    return p


def lamp_cage():
    p = Piece('lamp_cage', floor=None)
    p.box('iron', 0, 0.02, 0, 0.22, 0.06, 0.22)
    p.prism('iron', 0, -0.07, 0, 0.06, 0.07, sides=8)
    for dx, dz in ((0.085, 0), (-0.085, 0), (0, 0.085), (0, -0.085)):
        p.box('iron', dx, -0.14, dz, 0.012, 0.22, 0.012)
    p.box('iron', 0, -0.255, 0, 0.19, 0.012, 0.012)
    p.box('iron', 0, -0.255, 0, 0.012, 0.012, 0.19)
    return p


def lamp_cage_glow():
    p = Piece('lamp_cage_glow', floor=None)
    p.prism('glow', 0, -0.22, 0, 0.035, 0.07, sides=8, r_top=0.062)
    p.prism('glow', 0, -0.15, 0, 0.062, 0.08, sides=8, r_top=0.04)
    return p


# --- La Sombra: «el Rezagado» -------------------------------------------------------------------
#
# Un viajero que el metro recogió hace mucho: demasiado alto, abrigo largo de cuello alto con el
# bajo hecho jirones, brazos que le llegan bajo las rodillas, dedos larguísimos, la cabeza ladeada,
# estática donde tendría que estar la cara y, en la muñeca, el asidero de un vagón que nunca soltó.
# Referencias del GDD: estática (Silent Hill), lo desproporcionado que no se cansa (Clock Tower),
# la silueta teatral (Koudelka), alguien que casi parece un pasajero más (Exit 8) y facetas de PS1
# (Haunted PS1). Es la única criatura del juego.
#
# Va en piezas para un esqueleto: el origen de cada una es su articulación (`SHADOW_JOINTS` en
# kitSpec.ts) y varias se repiten (dedos, jirones). Ranuras: `void` (cuerpo, con contorno), `trim`
# (botones, dientes, asidero: algo más claros), `lining` (forro, sin contorno) y `static` (ruido).

def _add(a, b):
    return tuple(a[i] + b[i] for i in range(3))


def _mul(a, k):
    return tuple(c * k for c in a)


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _unit(a):
    n = math.sqrt(sum(c * c for c in a))
    return _mul(a, 1 / n)


LIGHT = _unit((-0.45, 0.6, 0.66))  # de dónde viene la «luz» horneada de la figura
TONE = {'void': 0.8, 'trim': 1.25, 'lining': 0.12}


def facet(p, slot, pts, k=1.0):
    """Cara plana con su propio tono según hacia dónde mira: el volumen low-poly de la figura."""
    nx = ny = nz = 0.0  # normal de Newell: vale también para anillos irregulares
    for i, a in enumerate(pts):
        b = pts[(i + 1) % len(pts)]
        nx += (a[1] - b[1]) * (a[2] + b[2])
        ny += (a[2] - b[2]) * (a[0] + b[0])
        nz += (a[0] - b[0]) * (a[1] + b[1])
    size = math.sqrt(nx * nx + ny * ny + nz * nz) or 1
    lit = max(0.0, (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / size)
    shade = (0.1 + 0.9 * lit ** 1.5) * TONE.get(slot, 1.0) * k
    p.faces.append((slot, pts, [(0, 0)] * len(pts), [shade] * len(pts)))


def strip(p, low, high, slot='void', closed=True, k=1.0):
    """Banda de caras entre dos hileras de puntos (en el sentido que miran hacia fuera)."""
    n = len(low)
    for j in range(n if closed else n - 1):
        i = (j + 1) % n
        facet(p, slot, [low[i], low[j], high[j], high[i]], k)


def stitch(p, rings, slot='void', caps=(False, False), k=1.0):
    """Une anillos consecutivos, de abajo arriba."""
    for low, high in zip(rings, rings[1:]):
        strip(p, low, high, slot, k=k)
    if caps[0]:
        facet(p, slot, list(rings[0]), k)
    if caps[1]:
        facet(p, slot, list(reversed(rings[-1])), k)


def oval(cx, y, cz, rx, rz, sides):
    return [(cx + rx * math.cos(2 * math.pi * i / sides), y, cz + rz * math.sin(2 * math.pi * i / sides))
            for i in range(sides)]


def bone(p, a, b, ra, rb, sides=4, flat=1.0, out=(0, 0, 1), slot='void', caps=(True, True), k=1.0):
    """Huso de `a` a `b`. `flat` aplasta la sección en la dirección `out` (jirones, solapas)."""
    d = _unit(_add(b, _mul(a, -1)))
    if abs(sum(d[i] * out[i] for i in range(3))) > 0.95:
        out = (1, 0, 0)
    u = _unit(_cross(d, out))
    v = _cross(u, d)

    def ring(c, r):
        return [_add(c, _add(_mul(u, r * math.cos(2 * math.pi * (i + 0.5) / sides)),
                             _mul(v, r * flat * math.sin(2 * math.pi * (i + 0.5) / sides)))) for i in range(sides)]

    stitch(p, [ring(a, ra), ring(b, rb)], slot=slot, caps=caps, k=k)


def bead(p, c, r, slot='trim'):
    """Octaedro: botones y hebilla."""
    x, y, z = c
    ring = [(x + r, y, z), (x, y, z + r * 0.6), (x - r, y, z), (x, y, z - r * 0.6)]
    for i in range(4):
        a, b = ring[i], ring[(i + 1) % 4]
        facet(p, slot, [b, a, (x, y + r, z)])
        facet(p, slot, [a, b, (x, y - r, z)])


def shadow_hips():
    p = Piece('shadow_hips', floor=None)
    stitch(p, [oval(0, -0.1, 0, 0.065, 0.055, 8), oval(0, 0.0, 0, 0.12, 0.085, 8),
               oval(0, 0.14, 0, 0.105, 0.09, 8)], caps=(True, True))
    return p


def shadow_thigh():
    p = Piece('shadow_thigh', floor=None)
    bone(p, (0, 0, 0), (0, -0.54, 0.03), 0.056, 0.029, sides=5)
    bone(p, (0, -0.51, 0.025), (0, -0.56, 0.09), 0.02, 0.002)  # rótula afilada
    return p


def shadow_shin():
    p = Piece('shadow_shin', floor=None)
    ankle = (0, -0.5, -0.045)
    bone(p, (0, 0, 0), ankle, 0.036, 0.015, sides=5)
    bone(p, ankle, (0.004, -0.557, 0.085), 0.023, 0.003)
    bone(p, ankle, (-0.004, -0.555, -0.1), 0.016, 0.003)  # talón en punta
    return p


# Abrigo: tres faldones colgando de la cintura (dos delanteros que se abren y la espalda)
SKIRT = [  # (altura respecto a la cintura, radio x, radio z), de abajo arriba
    (-0.6, 0.27, 0.23), (-0.42, 0.215, 0.18), (-0.21, 0.165, 0.14), (0.01, 0.128, 0.114),
]


def coat_panel(name, a0, a1, cols, jag, seam=None):
    """Faldón entre los ángulos `a0` y `a1`. `seam`: columna del borde abierto por delante."""
    p = Piece(name, floor=None)
    rows = []
    for r, (y, rx, rz) in enumerate(SKIRT):
        row = []
        for c in range(cols + 1):
            a = math.radians(a0 + (a1 - a0) * c / cols)
            x, z = rx * math.cos(a), rz * math.sin(a) - 0.012
            lift = jag[c] if r == 0 else 0.0
            if c == seam:  # la abertura delantera crece hacia abajo
                gap = (0.085, 0.045, 0.012, 0.0)[r]
                x += gap if seam == 0 else -gap
                if seam == 0:
                    x = -abs(x) if a0 >= 90 else abs(x)
                else:
                    x = abs(x) if a1 <= 90 else -abs(x)
                lift = (0.15, 0.05, 0.0, 0.0)[r]
            row.append((x, y + lift, z))
        rows.append(row)
    for low, high in zip(rows, rows[1:]):
        strip(p, low, high, closed=False)
        inner_low = [(x * 0.94, y, z * 0.94) for x, y, z in reversed(low)]
        inner_high = [(x * 0.94, y, z * 0.94) for x, y, z in reversed(high)]
        strip(p, inner_low, inner_high, 'lining', closed=False)
    return p


def shadow_abdomen():
    p = Piece('shadow_abdomen', floor=None)
    stitch(p, [oval(0, 0, -0.012, 0.127, 0.113, 12), oval(0, 0.11, -0.005, 0.132, 0.12, 12),
               oval(0, 0.23, 0, 0.162, 0.142, 12)])
    stitch(p, [oval(0, -0.005, -0.012, 0.142, 0.128, 12), oval(0, 0.05, -0.01, 0.14, 0.127, 12)],
           caps=(True, True), k=0.7)  # cinturón
    bone(p, (0.045, 0.025, 0.118), (0.075, -0.22, 0.175), 0.024, 0.02, flat=0.25)  # su cabo suelto
    bead(p, (0.0, 0.022, 0.122), 0.02)
    return p


def shadow_chest():
    p = Piece('shadow_chest', floor=None)
    stitch(p, [
        oval(0, 0.0, 0.0, 0.162, 0.142, 12),
        oval(0, 0.1, 0.004, 0.188, 0.16, 12),
        oval(0, 0.2, 0.01, 0.212, 0.168, 12),
        oval(0, 0.3, 0.018, 0.252, 0.155, 12),
        oval(0, 0.36, 0.024, 0.268, 0.13, 12),
        oval(0, 0.425, 0.034, 0.13, 0.098, 12),
    ], caps=(True, True))
    for s in (-1, 1):
        bone(p, (s * 0.012, 0.015, 0.152), (s * 0.11, 0.29, 0.182), 0.012, 0.055, flat=0.22)  # solapa
        bone(p, (s * 0.11, 0.29, 0.182), (s * 0.085, 0.39, 0.125), 0.05, 0.02, flat=0.25)
        # Cuello del abrigo: dos picos altos que enmarcan la cabeza
        bone(p, (s * 0.09, 0.37, 0.075), (s * 0.22, 0.67, 0.028), 0.08, 0.003, flat=0.4)
        bone(p, (s * 0.17, 0.355, 0.03), (s * 0.315, 0.385, 0.02), 0.05, 0.012, flat=0.55)  # hombrera
    bone(p, (0, 0.38, -0.085), (-0.012, 0.61, -0.145), 0.125, 0.032, flat=0.4)
    for y in (0.02, 0.14, 0.26):  # la columna asoma por la espalda
        bone(p, (0, y + 0.04, -0.135), (0, y - 0.045, -0.222), 0.026, 0.002)
    for y in (0.045, 0.15):  # quedan dos botones
        bead(p, (0.042, y, 0.166 + y * 0.08), 0.017)
    bone(p, (0.095, 0.2, 0.172), (0.135, 0.265, 0.165), 0.022, 0.018, flat=0.2, slot='trim', k=0.7)  # billete
    return p


def shadow_neck():
    p = Piece('shadow_neck', floor=None)
    bone(p, (0, -0.02, 0), (0.035, 0.165, 0.066), 0.041, 0.03, sides=6)
    for s in (-1, 1):  # tendones
        bone(p, (s * 0.05, -0.01, 0.035), (0.035 + s * 0.03, 0.17, 0.08), 0.012, 0.007)
    return p


HEAD_RINGS = [  # (y, rx, rz, z, hundido de la cara)
    (0.07, 0.074, 0.086, 0.012, 0.93), (0.11, 0.1, 0.11, 0.006, 0.8), (0.17, 0.113, 0.123, 0.0, 0.74),
    (0.23, 0.11, 0.122, -0.008, 0.86), (0.292, 0.09, 0.102, -0.018, 1.0), (0.337, 0.053, 0.063, -0.027, 1.0),
    (0.36, 0.01, 0.012, -0.029, 1.0),
]


def head_ring(y, rx, rz, cz, sunk):
    pts = oval(0, y, cz, rx, rz, 12)
    for i, f in ((2, (1 + sunk) / 2), (3, sunk), (4, (1 + sunk) / 2)):  # el 3 mira al frente
        x, _, z = pts[i]
        pts[i] = (x, y, cz + (z - cz) * f)
    return pts


def teeth(p, y, z, rx, rz, length):
    for i, deg in enumerate((52, 70, 86, 104, 126)):
        a = math.radians(deg)
        base = (rx * math.cos(a), y, z + rz * math.sin(a))
        tip = _add(base, (0, length * (1.0 if i % 2 == 0 else 0.65), 0))
        bone(p, base, tip, 0.0065, 0.0008, sides=3, slot='trim', caps=(False, False))


def shadow_head():
    p = Piece('shadow_head', floor=None)
    rings = [head_ring(*r) for r in HEAD_RINGS]
    stitch(p, rings, caps=(True, True))
    for s in (-1, 1):
        bone(p, (s * 0.092, 0.212, 0.062), (s * 0.004, 0.246, 0.106), 0.016, 0.012)  # ceja
        bone(p, (s * 0.101, 0.165, 0.035), (s * 0.05, 0.102, 0.102), 0.018, 0.006)  # pómulo
    teeth(p, 0.07, 0.012, 0.055, 0.066, -0.032)

    def surface(row, deg):
        i = int(deg // 30)
        t = deg / 30 - i
        a, b = rings[row][i], rings[row][i + 1]
        return (a[0] + (b[0] - a[0]) * t, a[1], a[2] + (b[2] - a[2]) * t + 0.006)

    # La cara: un parche de estática de borde roto, hundido en el cráneo
    angles = [52, 60, 75, 90, 105, 120, 129]
    cut = {(0, 0), (5, 0), (0, 2), (5, 2), (4, 2)}
    cols = len(angles) - 1
    for i in range(cols):
        for j in range(3):
            if (i, j) in cut:
                continue
            corners = [(i + 1, j), (i, j), (i, j + 1), (i + 1, j + 1)]
            p.faces.append(('static', [surface(r + 1, angles[c]) for c, r in corners],
                            [(1 - c / cols, r / 3) for c, r in corners], [1.0] * 4))
    # Paladar: solo se ve con la mandíbula abierta
    p.faces.append(('static', [(-0.04, 0.0685, 0.02), (0.04, 0.0685, 0.02), (0.04, 0.0685, 0.07), (-0.04, 0.0685, 0.07)],
                    [(0, 0), (1, 0), (1, 1), (0, 1)], [1.0] * 4))
    return p


def shadow_jaw():
    """Origen en la articulación, detrás de la cara; cerrada completa el óvalo de la cabeza."""
    p = Piece('shadow_jaw', floor=None)
    stitch(p, [oval(0, -0.102, 0.064, 0.017, 0.018, 10), oval(0, -0.058, 0.046, 0.05, 0.046, 10),
               oval(0, -0.012, 0.012, 0.072, 0.079, 10)], caps=(True, True))
    teeth(p, -0.012, 0.012, 0.05, 0.062, 0.03)
    p.faces.append(('static', [(-0.038, -0.0112, 0.06), (0.038, -0.0112, 0.06), (0.038, -0.0112, 0.0), (-0.038, -0.0112, 0.0)],
                    [(0, 0), (1, 0), (1, 1), (0, 1)], [1.0] * 4))
    return p


def shadow_upperarm():
    p = Piece('shadow_upperarm', floor=None)
    stitch(p, [oval(0, -0.07, 0, 0.04, 0.04, 6), oval(0, -0.02, 0, 0.064, 0.064, 6),
               oval(0, 0.035, 0, 0.042, 0.042, 6)], caps=(True, True))
    bone(p, (0, -0.02, 0), (0, -0.6, 0), 0.052, 0.027, sides=5)
    bone(p, (0, -0.56, 0), (0, -0.645, -0.062), 0.022, 0.002)  # codo en punta
    return p


def shadow_forearm():
    p = Piece('shadow_forearm', floor=None)
    bone(p, (0, 0, 0), (0, -0.58, 0), 0.035, 0.015, sides=5)
    for start, end in (((0, 0.035, -0.02), (0.016, -0.25, -0.052)), ((0, 0.02, 0.012), (-0.014, -0.36, 0.024)),
                       ((0.014, 0.03, 0), (0.046, -0.17, 0.006))):  # manga rasgada
        bone(p, start, end, 0.036, 0.002, flat=0.22)
    return p


def shadow_hand():
    p = Piece('shadow_hand', floor=None)
    bone(p, (0, 0.015, 0), (0, -0.095, 0.006), 0.017, 0.041, sides=6, flat=0.4, k=1.15)
    return p


def shadow_finger(name, ra, rb):
    """Falange de 1 m de largo: el juego la escala a lo que mide cada dedo."""
    p = Piece(name, floor=None)
    bone(p, (0, 0, 0), (0, -1, 0), ra, rb, k=1.15)
    return p


def shadow_strip(name, ra, rb):
    """Medio jirón de 1 m de largo y 1 m de medio ancho: el juego lo escala."""
    p = Piece(name, floor=None)
    bone(p, (0, 0, 0), (0, -1, 0), ra, rb, flat=0.28, caps=(False, False))
    return p


def shadow_strap():
    """El asidero del vagón que se llevó enrollado en la muñeca."""
    p = Piece('shadow_strap', floor=None)
    stitch(p, [oval(0, -0.022, 0, 0.027, 0.022, 8), oval(0, 0.014, 0, 0.026, 0.021, 8)], k=1.1)
    bone(p, (0.014, -0.01, 0.022), (0.02, -0.2, 0.028), 0.019, 0.017, flat=0.25)
    top, left, right = (0.02, -0.19, 0.028), (-0.042, -0.305, 0.028), (0.082, -0.305, 0.028)
    for a, b in ((top, left), (left, right), (right, top)):
        bone(p, a, b, 0.0095, 0.0095, slot='trim')
    return p


# --- Tornos del vestíbulo (centrados: la línea corre en x y se cruza en z) ----------------------

def turnstile():
    p = Piece('turnstile')
    p.box('steel', 0, 0.48, 0, 0.26, 0.96, 1.26)
    p.box('dark', 0, 0.02, 0, 0.28, 0.04, 1.3)
    p.box('metal', 0, 0.99, 0, 0.28, 0.06, 1.3)
    for z in (-0.48, 0.48):
        p.box('glow', 0, 1.026, z, 0.1, 0.012, 0.14)  # piloto de paso
        p.box('dark', 0, 1.04, z * 0.55, 0.12, 0.04, 0.12)  # ranura del billete
    for x in (-0.14, 0.14):
        p.box('dark', x, 0.62, 0, 0.012, 0.22, 0.22)  # eje de las aspas
    return p


def gate_cabinet():
    p = Piece('gate_cabinet')
    p.box('metal', 0, 0.48, 0, 0.24, 0.94, 1.28)
    p.box('dark', 0, 0.02, 0, 0.22, 0.04, 1.24)
    p.box('steel', 0, 0.99, 0, 0.28, 0.08, 1.3)
    for z in (-0.52, 0.52):
        p.box('screen', 0, 1.036, z, 0.16, 0.012, 0.16)
        p.box('glow', 0, 0.82, z + math.copysign(0.122, z), 0.14, 0.05, 0.012)
    for x in (-0.122, 0.122):
        p.box('machine', x, 0.62, 0, 0.006, 0.26, 0.9)
    return p


def gate_post():
    """Poste de las rejas plegables antiguas."""
    p = Piece('gate_post')
    p.box('iron', 0, 0.72, 0, 0.12, 1.44, 0.12)
    p.box('iron', 0, 0.03, 0, 0.26, 0.06, 0.18)
    p.box('brass', 0, 1.47, 0, 0.16, 0.06, 0.16)
    for x in (-0.11, 0.11):
        p.box('iron', x, 0.72, 0, 0.025, 1.3, 0.025)
    for y in (0.18, 0.74, 1.3):
        p.box('iron', 0, y, 0, 0.26, 0.035, 0.035)
    return p


def gate_heet():
    """Jaula del torno de altura completa (Nueva York): marco alto y peines sobre los muebles."""
    p = Piece('gate_heet')
    for x in (-0.47, 0.47):
        for z in (-0.3, 0.3):
            p.prism('steel', x, 0.0, z, 0.035, 2.2, sides=6)
        for i in range(8):
            y = 1.12 + i * 0.13
            p.box('steel', x, y, 0, 0.05, 0.04, 0.6)
    p.box('metal', 0, 2.24, 0, 1.02, 0.1, 0.7)
    for i in range(5):
        p.box('steel', -0.32 + i * 0.16, 2.1, 0, 0.03, 0.22, 0.03)
    p.box('glow', 0, 2.24, 0.356, 0.3, 0.05, 0.012, skip='z')
    return p


def booth():
    """Caseta del agente, centrada (1,7 m): zócalo, cristales a las cuatro caras, puerta a un
    lado y, dentro, el mostrador de cada ventanilla y la silla del agente."""
    p = Piece('booth')
    for z in (-0.82, 0.82):
        p.box('cabinet', 0, 0.55, z, 1.7, 1.1, 0.06)
        for x in (-0.82, -0.27, 0.27, 0.82):
            p.box('metal', x, 1.6, z, 0.06, 1.0, 0.06)
    for x in (-0.82, 0.82):
        p.box('cabinet', x, 0.55, 0, 0.06, 1.1, 1.58)
        for z in (-0.27, 0.27):
            p.box('metal', x, 1.6, z, 0.06, 1.0, 0.06)
    for y in (1.13, 2.08):
        for z in (-0.82, 0.82):
            p.box('metal', 0, y, z, 1.7, 0.06, 0.07)
        for x in (-0.82, 0.82):
            p.box('metal', x, y, 0, 0.07, 0.06, 1.58)
    p.box('cabinet', 0, 2.25, 0, 1.78, 0.28, 1.78)
    p.box('glow', 0, 2.25, 0.896, 0.8, 0.14, 0.012, skip='z')  # rótulo «información»
    p.box('glow', 0, 2.25, -0.896, 0.8, 0.14, 0.012, skip='Z')
    # Puerta de servicio en el costado -x: hoja hundida, tirador y bisagras
    p.box('wood', -0.862, 0.55, 0.24, 0.022, 1.02, 0.68)
    p.box('brass', -0.882, 0.66, 0.48, 0.02, 0.04, 0.1)
    for y in (0.24, 0.86):
        p.box('metal', -0.878, y, -0.08, 0.014, 0.09, 0.04)
    # Ventanillas: repisa fuera, mostrador dentro y bandeja
    for side in (-1, 1):
        p.box('desk', 0, 0.99, side * 0.64, 1.5, 0.05, 0.3)
        p.box('brass', 0, 1.115, side * 0.875, 0.5, 0.03, 0.09)
        p.box('dark', 0, 1.022, side * 0.66, 0.3, 0.012, 0.18)
    p.box('screen', 0.45, 1.16, 0.62, 0.3, 0.24, 0.06)
    p.box('porcelain', -0.4, 1.022, 0.6, 0.22, 0.012, 0.16)
    _chair(p, 0, -0.05, 1)
    return p


def call_post():
    p = Piece('call_post')
    p.box('metal', 0, 0.55, 0, 0.1, 1.1, 0.1)
    p.box('dark', 0, 0.02, 0, 0.22, 0.04, 0.22)
    p.box('machine2', 0, 1.14, 0.02, 0.18, 0.24, 0.14)
    p.box('glow', 0, 1.22, 0.094, 0.08, 0.04, 0.008, skip='z')
    p.box('porcelain', 0, 1.08, 0.094, 0.12, 0.06, 0.008, skip='z')
    return p


def fence():
    """Un metro de valla no escalable (se estira a lo ancho)."""
    # Sin caras en los extremos ni en los costados de los barrotes: los tramos se meten en la
    # garita y en los marcos de puerta, y ahí coincidían en el mismo plano y parpadeaban
    p = Piece('fence')
    for y in (0.1, 1.38):
        p.box('iron', 0, y, 0, 1.0, 0.06, 0.05, skip='xX')
    for i in range(8):
        p.box('metal', -0.4375 + i * 0.125, 0.74, 0, 0.025, 1.34, 0.025, skip='xX')
    p.box('steel', 0, 1.45, 0, 1.0, 0.04, 0.06, skip='xX')
    return p


def gate_panel():
    """Un metro de cierre macizo con su remate (se estira a lo ancho)."""
    p = Piece('gate_panel')
    p.box('cabinet', 0, 0.74, 0, 1.0, 1.4, 0.05, skip='xX')
    p.box('dark', 0, 0.02, 0, 1.0, 0.04, 0.09, skip='xX')
    for y in (0.4, 1.0):
        p.box('metal', 0, y, 0, 1.0, 0.04, 0.076, skip='xX')
    p.box('steel', 0, 1.47, 0, 1.0, 0.06, 0.09, skip='xX')
    return p


# --- Mobiliario de las salas (de pared: espalda en z = 0) -------------------------------------

def urinal():
    p = Piece('urinal', floor=None)
    p.box('porcelain', 0, 0.78, 0.03, 0.42, 0.78, 0.06, skip='z')
    for x in (-0.19, 0.19):
        p.box('porcelain', x, 0.74, 0.18, 0.04, 0.6, 0.26)
    p.box('porcelain', 0, 0.47, 0.2, 0.34, 0.07, 0.3)
    p.box('porcelain', 0, 0.55, 0.335, 0.34, 0.1, 0.03)
    p.box('metal', 0, 1.24, 0.07, 0.05, 0.14, 0.05)
    p.box('metal', 0, 1.33, 0.1, 0.12, 0.04, 0.08)
    p.box('stall', 0.27, 0.95, 0.19, 0.025, 1.0, 0.38)  # separador
    return p


def noticeboard():
    p = Piece('noticeboard', floor=None)
    p.box('wood', 0, 1.55, 0.02, 1.2, 0.8, 0.035, skip='z')
    p.box('crate', 0, 1.55, 0.04, 1.1, 0.7, 0.008, skip='z')
    for x, y, w, h in ((-0.36, 1.68, 0.24, 0.3), (-0.06, 1.66, 0.2, 0.26), (0.3, 1.7, 0.3, 0.2),
                       (-0.3, 1.34, 0.3, 0.2), (0.1, 1.38, 0.22, 0.28), (0.38, 1.42, 0.2, 0.24)):
        p.box('porcelain', x, y, 0.047, w, h, 0.004, skip='z')
        p.box('machine2', x, y + h / 2 - 0.02, 0.052, 0.025, 0.025, 0.006, skip='z')
    return p


def extinguisher():
    p = Piece('extinguisher', floor=None)
    p.box('metal', 0, 1.05, 0.034, 0.12, 0.3, 0.016)
    p.prism('machine2', 0, 0.82, 0.09, 0.08, 0.46, sides=8)
    p.prism('machine2', 0, 1.28, 0.09, 0.08, 0.06, sides=8, r_top=0.03)
    p.box('dark', 0, 1.37, 0.09, 0.05, 0.05, 0.05)
    p.box('dark', 0.05, 1.39, 0.09, 0.12, 0.025, 0.03)
    p.box('black', 0.08, 1.2, 0.13, 0.02, 0.3, 0.02)
    p.box('porcelain', 0, 1.62, 0.012, 0.18, 0.18, 0.01, skip='z')
    p.box('machine2', 0, 1.62, 0.02, 0.1, 0.1, 0.006, skip='z')
    return p


def counter():
    """Un módulo de mostrador, centrado: el público en +z y quien atiende en -z (por ahí se ven
    los estantes y cajones). Los módulos se ponen uno junto a otro."""
    p = Piece('counter')
    # Frente al público: tablero retranqueado, zócalo y cuarterones
    p.box('wood', 0, 0.56, 0.2, 1.8, 0.86, 0.04)
    p.box('dark', 0, 0.065, 0.16, 1.76, 0.13, 0.04)
    for x in (-0.58, 0.0, 0.58):
        p.box('desk', x, 0.57, 0.227, 0.48, 0.62, 0.014, skip='z')
    p.box('metal', 0, 0.2, 0.3, 1.7, 0.03, 0.03)  # reposapiés
    for x in (-0.8, 0.8):
        p.box('metal', x, 0.2, 0.26, 0.03, 0.03, 0.08)
    # Costados, encimera volada hacia el público y repisa de atención
    for x in (-0.875, 0.875):
        p.box('wood', x, 0.495, -0.05, 0.05, 0.99, 0.46)
    p.box('marble', 0, 1.02, 0.02, 1.8, 0.06, 0.62)
    p.box('brass', 0, 1.0, 0.335, 1.8, 0.02, 0.012)
    # Lado de quien atiende: balda, cajonera y mesa de trabajo baja
    p.box('shelf', 0, 0.5, 0.02, 1.7, 0.03, 0.3)
    p.box('shelf', 0, 0.82, -0.02, 1.7, 0.03, 0.38)
    p.box('cabinet', 0.55, 0.3, -0.03, 0.55, 0.36, 0.38)
    for y in (0.2, 0.38):
        p.box('metal', 0.55, y, -0.232, 0.18, 0.025, 0.016)
    for x, w, slot in ((-0.6, 0.3, 'crate'), (-0.22, 0.24, 'bin'), (0.12, 0.2, 'porcelain')):
        p.box(slot, x, 0.61, 0.0, w, 0.18, 0.22)
    p.box('porcelain', -0.3, 0.842, -0.05, 0.3, 0.012, 0.22)  # papeles
    return p


def ticket_window():
    """Ventanilla de taquilla, centrada: mostrador con mampara de cristal y barrotes, hueco para
    hablar, bandeja pasante y rótulo. El público en +z; detrás, cajones y el taco de billetes."""
    p = Piece('ticket_window')
    p.box('wood', 0, 0.55, 0.22, 1.5, 0.94, 0.05)
    p.box('dark', 0, 0.04, 0.2, 1.46, 0.08, 0.04)
    for x in (-0.36, 0.36):
        p.box('desk', x, 0.57, 0.252, 0.6, 0.66, 0.014, skip='z')
    for x in (-0.725, 0.725):
        p.box('wood', x, 0.51, -0.04, 0.05, 1.02, 0.48)
    p.box('marble', 0, 1.05, 0.02, 1.5, 0.06, 0.68)
    p.box('dark', 0, 1.084, 0.08, 0.4, 0.008, 0.36)  # bandeja de las monedas
    # Mampara: montantes, travesaños, cristal (solo su marco) y barrotes dejando el paso de la mano
    for x in (-0.72, -0.26, 0.26, 0.72):
        p.box('brass', x, 1.62, 0.02, 0.045, 1.08, 0.06)
    for y in (1.38, 2.14):
        p.box('brass', 0, y, 0.02, 1.4, 0.045, 0.05)
    for x in (-0.64, -0.56, -0.48, -0.4, -0.34, 0.34, 0.4, 0.48, 0.56, 0.64):
        p.box('brass', x, 1.76, 0.02, 0.014, 0.72, 0.014)
    for x in (-0.16, -0.08, 0.0, 0.08, 0.16):
        p.box('metal', x, 1.55, 0.02, 0.018, 0.2, 0.018)  # rejilla para hablar
    p.box('metal', 0, 1.66, 0.02, 0.46, 0.03, 0.04)
    p.box('wood', 0, 2.29, 0.02, 1.5, 0.24, 0.1)
    p.box('glow', 0, 2.29, 0.077, 0.7, 0.12, 0.01, skip='z')  # «billetes»
    # Puesto del taquillero
    p.box('shelf', 0, 0.78, -0.08, 1.4, 0.03, 0.4)
    p.box('cabinet', -0.45, 0.4, -0.08, 0.45, 0.7, 0.38)
    for y in (0.2, 0.42, 0.64):
        p.box('metal', -0.45, y, -0.282, 0.16, 0.025, 0.016)
    for i in range(4):
        p.box(('machine2', 'machine3', 'porcelain', 'bin')[i], 0.12 + i * 0.13, 0.83, -0.12, 0.09, 0.07, 0.14)
    return p


def counter_gate():
    """La puertecilla del mostrador (origen en la bisagra, hacia +x): sigue su línea, con el
    canto de la encimera encima."""
    p = Piece('counter_gate')
    w = 0.92
    p.box('wood', w / 2, 0.5, 0, w, 0.96, 0.042)
    for s in (-1, 1):
        p.box('desk', w / 2, 0.55, s * 0.027, w - 0.2, 0.6, 0.012)
        p.box('dark', w / 2, 0.09, s * 0.027, w - 0.02, 0.14, 0.012)
        p.box('brass', w - 0.09, 0.9, s * 0.036, 0.07, 0.04, 0.03)  # pestillo
    p.box('marble', w / 2, 1.015, 0, w, 0.07, 0.09)
    for y in (0.24, 0.82):
        p.box('brass', 0.02, y, 0, 0.04, 0.09, 0.066)  # bisagras
    return p


def register():
    """Caja registradora sobre el mostrador, de cara a quien atiende (-z); encima, unas tazas."""
    p = Piece('register', floor=None)
    p.box('shelf', 0, 1.13, 0, 0.38, 0.16, 0.3)
    p.box('cabinet', 0, 1.245, 0.05, 0.34, 0.08, 0.16)
    p.box('screen', 0, 1.33, 0.08, 0.2, 0.09, 0.05)
    for row in range(3):
        for col in range(4):
            p.box('dark', -0.11 + col * 0.075, 1.218, -0.12 + row * 0.045, 0.045, 0.02, 0.03)
    for x in (0.34, 0.47):
        p.prism('porcelain', x, 1.05, 0.06, 0.04, 0.09, sides=6)
    return p


def magazine_rack():
    p = Piece('magazine_rack')
    p.box('wood', 0, 0.86, 0.03, 1.3, 1.7, 0.04)
    for x in (-0.64, 0.64):
        p.box('wood', x, 0.86, 0.17, 0.03, 1.7, 0.32)
    colors = ('machine2', 'porcelain', 'machine', 'machine3', 'bin')
    for row in range(5):
        y = 0.18 + row * 0.33
        p.box('shelf', 0, y, 0.2, 1.26, 0.025, 0.3)
        for i in range(6):
            p.box(colors[(row * 2 + i) % 5], -0.5 + i * 0.2, y + 0.14, 0.2 + (i % 2) * 0.03, 0.16,
                  0.22 + ((i + row) % 3) * 0.02, 0.03)
    return p


def locker_bank():
    """Bloque de ocho taquillas sin puertas (son `locker_small_door`), con lo que dejó cada cual."""
    p = Piece('locker_bank')
    for x in (-0.737, 0.737):
        p.box('cabinet', x, 0.96, 0.23, 0.026, 1.88, 0.46)
    for x in (-0.375, 0.0, 0.375):
        p.box('cabinet', x, 0.96, 0.23, 0.035, 1.84, 0.458)
    p.box('cabinet', 0, 1.875, 0.23, 1.448, 0.05, 0.46)
    p.box('cabinet', 0, 0.97, 0.23, 1.448, 0.04, 0.456)
    p.box('cabinet', 0, 0.065, 0.23, 1.448, 0.05, 0.46)
    p.box('dark', 0, 0.96, 0.015, 1.448, 1.84, 0.02, k=1.4)
    p.box('dark', 0, 0.02, 0.23, 1.46, 0.04, 0.42)
    xs = [-0.5625 + i * 0.375 for i in range(4)]
    # Arriba: abrigo, casco, foto, vacía
    p.box('metal', xs[0], 1.74, 0.2, 0.2, 0.02, 0.02)
    p.box('bin', xs[0], 1.42, 0.2, 0.22, 0.56, 0.14)
    p.prism('machine3', xs[1], 1.0, 0.22, 0.12, 0.14, sides=8, r_top=0.07)
    p.box('porcelain', xs[2], 1.5, 0.03, 0.14, 0.18, 0.008, skip='z')
    p.box('machine', xs[2], 1.5, 0.036, 0.1, 0.13, 0.004, skip='z')
    p.prism('steel', xs[2], 0.99, 0.24, 0.045, 0.24, sides=8)
    # Abajo: botas, vacía, ropa doblada, fiambrera
    for dx in (-0.07, 0.07):
        p.box('black', xs[0] + dx, 0.17, 0.22, 0.1, 0.16, 0.24)
    p.box('machine2', xs[2], 0.15, 0.22, 0.26, 0.12, 0.3)
    p.box('porcelain', xs[2], 0.24, 0.22, 0.22, 0.06, 0.26)
    p.box('steel', xs[3], 0.14, 0.24, 0.2, 0.1, 0.14)
    p.box('crate', xs[3] - 0.04, 0.55, 0.16, 0.16, 0.012, 0.22)
    return p


def locker_small_door():
    """Puerta de una taquilla (origen en la bisagra, a media altura; hacia +x)."""
    p = Piece('locker_small_door', floor=None)
    p.box('steel', 0.17, 0, 0.007, 0.34, 0.86, 0.014)
    p.box('dark', 0.28, 0, 0.022, 0.035, 0.09, 0.016)
    for k in range(3):
        p.box('black', 0.17, 0.31 - k * 0.045, 0.017, 0.2, 0.012, 0.006)
    return p


def bed():
    """Camilla o catre: la cabecera contra la pared."""
    p = Piece('bed')
    p.box('metal', 0, 0.34, 0.98, 0.86, 0.06, 1.92)
    for x in (-0.4, 0.4):
        for z in (0.06, 1.9):
            p.box('metal', x, 0.17, z, 0.05, 0.34, 0.05)
    p.box('porcelain', 0, 0.44, 0.98, 0.8, 0.14, 1.86)
    p.box('porcelain', 0, 0.55, 0.27, 0.6, 0.1, 0.36)  # almohada
    p.box('bin', 0, 0.52, 1.3, 0.83, 0.04, 1.2)  # manta
    p.box('metal', 0, 0.62, 0.04, 0.86, 0.5, 0.04)
    return p


def bunk():
    """Litera de tres alturas de los refugios, a lo largo de la pared."""
    p = Piece('bunk')
    for x in (-0.98, 0.98):
        for z in (0.04, 0.76):
            p.box('iron', x, 1.05, z, 0.04, 2.1, 0.04)
    for y in (0.3, 1.05, 1.8):
        p.box('metal', 0, y, 0.4, 1.96, 0.03, 0.74)
        p.box('seat', 0, y + 0.07, 0.4, 1.86, 0.1, 0.68)
        p.box('porcelain', -0.76, y + 0.16, 0.4, 0.34, 0.08, 0.46)
        p.box('bin', 0.24, y + 0.14, 0.4, 1.2, 0.04, 0.66)  # manta, sin volar sobre el colchón
    for z in (0.62, 0.72):
        p.box('iron', 0.62, 1.05, z, 0.03, 1.6, 0.03)
    return p


def medcab():
    """Botiquín sin puertas, con sus frascos."""
    p = Piece('medcab', floor=None)
    for x in (-0.39, 0.39):
        p.box('porcelain', x, 1.5, 0.155, 0.02, 0.9, 0.29)
    for y in (1.06, 1.94):
        p.box('porcelain', 0, y, 0.155, 0.76, 0.02, 0.29)
    p.box('porcelain', 0, 1.5, 0.02, 0.76, 0.86, 0.02, k=0.7)
    for y in (1.35, 1.64):
        p.box('steel', 0, y, 0.15, 0.76, 0.015, 0.24)
    for x, y, r, h, slot in ((-0.28, 1.07, 0.04, 0.17, 'bin'), (-0.16, 1.07, 0.035, 0.13, 'brass'),
                             (0.22, 1.07, 0.06, 0.09, 'porcelain'), (-0.2, 1.358, 0.03, 0.16, 'machine'),
                             (-0.11, 1.358, 0.03, 0.16, 'machine'), (0.16, 1.358, 0.045, 0.11, 'brass'),
                             (-0.24, 1.648, 0.055, 0.12, 'steel'), (0.12, 1.648, 0.03, 0.18, 'bin')):
        p.prism(slot, x, y, 0.16, r, h, sides=6)
    p.box('porcelain', 0.06, 1.11, 0.16, 0.16, 0.08, 0.12)  # vendas
    p.box('machine2', 0.26, 1.69, 0.14, 0.14, 0.08, 0.1)
    return p


def medcab_door():
    p = Piece('medcab_door', floor=None)
    p.box('porcelain', 0.198, 0, 0.008, 0.394, 0.88, 0.016)
    p.box('metal', 0.35, -0.1, 0.026, 0.025, 0.12, 0.02)
    return p


def medcab_door_cross():
    """La puerta con la cruz roja."""
    p = Piece('medcab_door_cross', floor=None)
    p.box('porcelain', 0.198, 0, 0.008, 0.394, 0.88, 0.016)
    p.box('metal', 0.35, -0.1, 0.026, 0.025, 0.12, 0.02)
    p.box('machine2', 0.2, 0.12, 0.019, 0.2, 0.06, 0.006)
    p.box('machine2', 0.2, 0.12, 0.02, 0.06, 0.2, 0.006)
    return p


def kitchenette():
    """Mueble de cocina; las puertas de abajo son `kitchen_door`."""
    p = Piece('kitchenette')
    for x in (-0.89, -0.3, 0.3, 0.89):
        p.box('cabinet', x, 0.45, 0.31, 0.02, 0.82, 0.58)
    p.box('cabinet', 0, 0.07, 0.31, 1.76, 0.02, 0.58)
    p.box('dark', 0, 0.45, 0.03, 1.76, 0.8, 0.02, k=1.4)
    p.box('shelf', 0, 0.45, 0.28, 1.76, 0.02, 0.5)
    for x, r, h, slot in ((-0.62, 0.13, 0.14, 'steel'), (-0.45, 0.05, 0.2, 'porcelain'),
                          (0.02, 0.1, 0.09, 'metal'), (0.6, 0.11, 0.18, 'iron')):
        p.prism(slot, x, 0.08, 0.28, r, h, sides=8)
    for x, h, slot in ((-0.7, 0.22, 'crate'), (-0.14, 0.18, 'bin'), (0.1, 0.24, 'machine2'),
                       (0.48, 0.14, 'porcelain')):
        p.box(slot, x, 0.46 + h / 2, 0.26, 0.14, h, 0.18)
    p.box('dark', 0, 0.03, 0.32, 1.76, 0.06, 0.52)
    p.box('steel', 0, 0.89, 0.33, 1.8, 0.05, 0.64)
    p.box('metal', -0.45, 0.92, 0.34, 0.45, 0.012, 0.36)  # fregadero
    p.box('metal', -0.45, 1.04, 0.1, 0.04, 0.24, 0.04)
    p.box('metal', -0.45, 1.15, 0.18, 0.03, 0.03, 0.18)
    for x in (0.34, 0.66):
        p.prism('dark', x, 0.915, 0.33, 0.11, 0.015, sides=8)
    p.prism('steel', 0.34, 0.93, 0.33, 0.09, 0.16, sides=8, r_top=0.07)  # tetera
    p.box('cabinet', 0, 1.72, 0.17, 1.8, 0.6, 0.34)
    p.box('dark', 0, 1.72, 0.343, 0.012, 0.56, 0.006, skip='z')
    return p


def kitchen_door():
    p = Piece('kitchen_door')
    p.box('cabinet', 0.292, 0.46, 0.009, 0.578, 0.78, 0.018)
    p.box('metal', 0.5, 0.68, 0.028, 0.12, 0.025, 0.02)
    return p


def fridge():
    """Nevera sin puertas (`fridge_door_top` y `fridge_door_bottom`)."""
    p = Piece('fridge')
    for x in (-0.325, 0.325):
        p.box('porcelain', x, 0.86, 0.32, 0.03, 1.66, 0.6)
    p.box('porcelain', 0, 0.86, 0.035, 0.62, 1.66, 0.03, k=0.75)
    for y in (0.055, 1.18, 1.675):
        p.box('porcelain', 0, y, 0.33, 0.62, 0.03, 0.57)
    for y in (0.45, 0.8):
        p.box('steel', 0, y, 0.33, 0.62, 0.012, 0.52)
    p.box('dark', 0, 0.02, 0.34, 0.64, 0.04, 0.6)
    p.box('glow', 0, 1.14, 0.09, 0.16, 0.05, 0.04)  # la luz de dentro
    for x, y, r, h, slot in ((-0.22, 0.07, 0.045, 0.26, 'bin'), (-0.11, 0.07, 0.045, 0.26, 'machine'),
                             (0.18, 0.462, 0.07, 0.1, 'porcelain'), (-0.2, 0.812, 0.035, 0.2, 'brass')):
        p.prism(slot, x, y, 0.34, r, h, sides=8)
    p.box('machine2', 0.12, 0.13, 0.32, 0.22, 0.12, 0.3)
    p.box('steel', -0.08, 0.51, 0.32, 0.24, 0.1, 0.22)
    p.box('crate', 0.14, 0.86, 0.3, 0.2, 0.09, 0.2)
    p.box('porcelain', -0.1, 1.23, 0.32, 0.28, 0.08, 0.24)  # escarcha del congelador
    return p


def fridge_door_top():
    p = Piece('fridge_door_top', floor=None)
    p.box('porcelain', 0.34, 1.44, 0.022, 0.68, 0.49, 0.044)
    p.box('metal', 0.61, 1.42, 0.064, 0.035, 0.3, 0.04)
    p.box('machine3', 0.2, 1.45, 0.047, 0.18, 0.14, 0.006)
    return p


def fridge_door_bottom():
    p = Piece('fridge_door_bottom', floor=None)
    p.box('porcelain', 0.34, 0.607, 0.022, 0.68, 1.13, 0.044)
    p.box('metal', 0.61, 0.8, 0.064, 0.035, 0.5, 0.04)
    return p


def stall_door():
    """Puerta de la cabina del váter (origen en la bisagra, hacia +x)."""
    p = Piece('stall_door')
    p.box('stall', 0.36, 1.08, 0, 0.72, 1.68, 0.035)
    for s in (-1, 1):
        p.box('metal', 0.64, 1.05, s * 0.03, 0.04, 0.16, 0.025)
    p.box('dark', 0.64, 1.2, 0.022, 0.07, 0.07, 0.01)
    return p


def register_drawer():
    """El cajón del dinero de la caja registradora (sale hacia quien atiende, -z)."""
    p = Piece('register_drawer', floor=None)
    p.box('cabinet', 0, 1.085, -0.155, 0.35, 0.06, 0.012)
    p.box('metal', 0, 1.085, -0.165, 0.05, 0.015, 0.01)
    p.box('dark', 0, 1.062, -0.02, 0.33, 0.01, 0.26)
    for x in (-0.16, -0.055, 0.055, 0.16):
        p.box('shelf', x, 1.082, -0.02, 0.01, 0.035, 0.26)
    for x, slot in ((-0.108, 'brass'), (0.0, 'bin'), (0.108, 'porcelain')):
        p.box(slot, x, 1.072, -0.04, 0.075, 0.012, 0.14)
    return p


def coffee_machine():
    p = Piece('coffee_machine')
    p.box('cabinet', 0, 0.45, 0.27, 0.6, 0.9, 0.52)
    p.box('steel', 0, 1.18, 0.24, 0.56, 0.54, 0.44)
    p.box('dark', 0, 1.06, 0.466, 0.4, 0.26, 0.012, skip='z')
    for x in (-0.12, 0.12):
        p.prism('metal', x, 1.1, 0.5, 0.045, 0.08, sides=8)
        p.box('black', x, 1.13, 0.56, 0.03, 0.03, 0.1)
        p.prism('porcelain', x, 0.92, 0.5, 0.035, 0.07, sides=6)
    p.box('metal', 0, 0.91, 0.5, 0.5, 0.02, 0.16)
    p.box('glow', 0, 1.34, 0.466, 0.24, 0.07, 0.008, skip='z')
    p.prism('machine2', 0, 1.45, 0.24, 0.12, 0.1, sides=8, r_top=0.08)
    return p


def luggage_pile():
    p = Piece('luggage_pile')
    cases = (
        ('crate', -0.3, 0.0, 0.42, 0.66, 0.42, 0.5), ('machine2', 0.34, 0.0, 0.36, 0.56, 0.66, 0.34),
        ('bin', -0.26, 0.42, 0.4, 0.56, 0.3, 0.42), ('desk', -0.34, 0.72, 0.4, 0.4, 0.26, 0.3),
        ('machine', 0.14, 0.0, 0.66, 0.34, 0.3, 0.2),
    )
    for slot, x, y, z, w, h, d in cases:
        p.box(slot, x, y + h / 2, z, w, h, d)
        p.box('dark', x, y + h + 0.025, z, w * 0.3, 0.035, 0.04)
        p.box('brass', x - w * 0.3, y + h / 2, z + d / 2 + 0.004, 0.05, h, 0.008, skip='z')
        p.box('brass', x + w * 0.3, y + h / 2, z + d / 2 + 0.004, 0.05, h, 0.008, skip='z')
    return p


def mop_cart():
    p = Piece('mop_cart')
    for x, z in ((-0.36, 0.12), (0.36, 0.12), (-0.36, 0.56), (0.36, 0.56)):
        p.box('black', x, 0.05, z, 0.07, 0.1, 0.07)
    p.box('shelf', 0, 0.16, 0.34, 0.86, 0.05, 0.56)
    p.prism('machine3', -0.18, 0.18, 0.34, 0.17, 0.34, sides=8, r_top=0.2)
    p.prism('dark', -0.18, 0.521, 0.34, 0.17, 0.006, sides=8)
    p.box('machine', 0.24, 0.36, 0.34, 0.26, 0.34, 0.4)
    p.box('wood', 0.02, 0.85, 0.2, 0.035, 1.4, 0.035)  # palo de la fregona
    p.box('porcelain', 0.02, 1.56, 0.2, 0.16, 0.12, 0.1)
    p.box('wood', 0.38, 0.8, 0.5, 0.035, 1.3, 0.035)  # escoba
    p.box('crate', 0.38, 1.47, 0.5, 0.3, 0.09, 0.07)
    p.box('metal', -0.42, 0.55, 0.34, 0.035, 0.8, 0.45)
    return p


def shower():
    p = Piece('shower')
    p.box('porcelain', 0, 0.04, 0.5, 0.98, 0.08, 0.98)
    p.box('dark', 0, 0.083, 0.5, 0.1, 0.006, 0.1)
    for x in (-0.49, 0.49):
        p.box('stall', x, 1.1, 0.5, 0.035, 2.0, 1.0)
    p.box('porcelain', 0, 1.1, 0.03, 0.96, 2.0, 0.02, skip='z')
    p.box('metal', 0, 1.45, 0.045, 0.035, 1.2, 0.035)
    p.box('metal', 0, 2.04, 0.14, 0.03, 0.03, 0.2)
    p.prism('steel', 0, 1.98, 0.25, 0.08, 0.045, sides=8)
    p.box('metal', 0, 1.1, 0.07, 0.14, 0.05, 0.05)
    p.box('metal', 0, 2.08, 0.97, 0.98, 0.03, 0.03)  # barra de la cortina
    p.box('bin', 0.3, 1.14, 0.97, 0.34, 1.84, 0.025)
    return p


def relay_rack():
    p = Piece('relay_rack')
    for x in (-0.57, 0.57):
        p.box('iron', x, 1.05, 0.25, 0.05, 2.1, 0.44)
    p.box('iron', 0, 2.08, 0.25, 1.2, 0.05, 0.46)
    p.box('dark', 0, 1.05, 0.04, 1.1, 2.0, 0.03)
    for row in range(6):
        y = 0.2 + row * 0.32
        p.box('shelf', 0, y, 0.24, 1.1, 0.025, 0.36)
        for i in range(7):
            x = -0.45 + i * 0.15
            p.box('steel', x, y + 0.1, 0.24, 0.11, 0.17, 0.26)
            p.box('black', x, y + 0.1, 0.372, 0.07, 0.11, 0.006, skip='z')
            if (row + i) % 3 == 0:
                p.box('glow', x, y + 0.2, 0.374, 0.02, 0.02, 0.006, skip='z')
    return p


def console():
    """Pupitre de mando con su panel de vías inclinado."""
    p = Piece('console')
    p.box('cabinet', 0, 0.42, 0.34, 1.8, 0.84, 0.62)
    p.box('dark', 0, 0.03, 0.34, 1.76, 0.06, 0.54)
    p.box('desk', 0, 0.87, 0.44, 1.8, 0.06, 0.8)
    p.box('shelf', 0, 1.14, 0.17, 1.7, 0.5, 0.28)
    p.box('screen', -0.45, 1.18, 0.315, 0.6, 0.34, 0.008, skip='z')
    p.box('black', 0.4, 1.18, 0.315, 0.74, 0.36, 0.008, skip='z')
    for y in (1.08, 1.2, 1.3):
        p.box('metal', 0.4, y, 0.322, 0.66, 0.012, 0.004, skip='z')
    for i in range(6):
        p.box('glow', 0.12 + i * 0.11, 1.08 + (i % 3) * 0.11, 0.326, 0.03, 0.03, 0.004, skip='z')
    for i in range(9):
        x = -0.7 + i * 0.17
        p.box('metal', x, 0.95, 0.62, 0.025, 0.1, 0.025)
        p.box('machine2' if i % 3 == 0 else 'dark', x, 1.01, 0.62, 0.05, 0.04, 0.05)
    p.box('black', 0.6, 0.93, 0.45, 0.14, 0.06, 0.2)  # teléfono
    return p


def motor_starter():
    """Arranque del motor de la estación: armario de chapa sobre bancada, con su cuadrante, la
    ranura de la palanca (que la pone el juego) y los tubos de los cables que suben al techo."""
    p = Piece('motor_starter')
    p.box('concrete', 0, 0.06, 0.22, 1.1, 0.12, 0.44)
    p.box('iron', 0, 0.87, 0.18, 1.0, 1.5, 0.36)
    p.box('stripe', 0, 0.3, 0.364, 0.96, 0.14, 0.008, skip='z')
    p.box('machine3', 0, 1.74, 0.19, 1.04, 0.24, 0.38)  # testero rojo
    p.box('porcelain', 0, 1.74, 0.386, 0.56, 0.12, 0.012, skip='z')
    for i in range(5):
        p.box('black', -0.2 + i * 0.1, 1.74, 0.394, 0.06, 0.06, 0.008, skip='z')
    p.box('steel', -0.24, 1.2, 0.372, 0.34, 0.34, 0.024, skip='z')  # cuadrante
    p.box('porcelain', -0.24, 1.2, 0.388, 0.26, 0.26, 0.008, skip='z')
    p.box('black', -0.24, 1.23, 0.396, 0.02, 0.12, 0.008, skip='z')
    p.box('black', -0.205, 1.2, 0.396, 0.05, 0.02, 0.008, skip='z')
    p.box('dark', 0.22, 1.05, 0.37, 0.14, 0.56, 0.02, skip='z')  # ranura de la palanca
    for x in (0.12, 0.32):
        p.box('metal', x, 1.05, 0.38, 0.04, 0.6, 0.04)
    for y in (0.5, 0.58, 0.66):
        p.box('dark', -0.2, y, 0.364, 0.44, 0.03, 0.008, skip='z')
    for x, r in ((-0.36, 0.055), (-0.2, 0.04), (0.34, 0.055)):
        p.prism('metal', x, 1.86, 0.14, r, 0.84, sides=6, caps=False)
        p.prism('iron', x, 1.86, 0.14, r + 0.02, 0.05, sides=6)
    return p


def electric_panel():
    p = Piece('electric_panel')
    p.box('cabinet', 0, 1.0, 0.2, 1.4, 1.96, 0.4)
    p.box('dark', 0, 0.02, 0.2, 1.36, 0.04, 0.36)
    for x in (-0.35, 0.35):
        p.box('steel', x, 1.02, 0.408, 0.66, 1.86, 0.012, skip='z')
    for row in range(4):
        for col in range(5):
            x = -0.6 + col * 0.11
            p.box('black', x, 1.55 - row * 0.2, 0.425, 0.06, 0.12, 0.02)
            p.box('porcelain', x, 1.57 - row * 0.2, 0.442, 0.025, 0.05, 0.02)
    p.box('black', 0.35, 1.3, 0.425, 0.4, 0.5, 0.02)
    p.box('machine2', 0.35, 1.34, 0.46, 0.09, 0.26, 0.06)  # palanca general
    p.box('glow', 0.2, 1.7, 0.418, 0.06, 0.06, 0.008, skip='z')
    p.box('machine3', 0.45, 1.72, 0.418, 0.22, 0.18, 0.008, skip='z')  # aviso
    p.box('stripe', 0, 0.2, 0.416, 1.36, 0.12, 0.004, skip='z')
    return p


def battery_rack():
    p = Piece('battery_rack')
    for x in (-0.77, 0.77):
        for z in (0.08, 0.52):
            p.box('iron', x, 0.72, z, 0.05, 1.44, 0.05)
    for y in (0.14, 0.66, 1.18):
        p.box('iron', 0, y, 0.3, 1.6, 0.04, 0.52)
        for i in range(6):
            x = -0.62 + i * 0.248
            p.box('black', x, y + 0.17, 0.3, 0.19, 0.3, 0.4)
            p.box('machine2', x - 0.05, y + 0.34, 0.3, 0.035, 0.04, 0.035)
            p.box('metal', x + 0.05, y + 0.34, 0.3, 0.035, 0.04, 0.035)
        p.box('brass', 0, y + 0.365, 0.3, 1.4, 0.015, 0.015)
    return p


def transformer():
    p = Piece('transformer')
    p.box('concrete', 0, 0.08, 0.6, 1.6, 0.16, 1.2)
    p.box('machine', 0, 0.82, 0.55, 1.1, 1.3, 0.8)
    for i in range(7):
        x = -0.48 + i * 0.16
        p.box('iron', x, 0.82, 1.02, 0.05, 1.1, 0.14)
    for x in (-0.34, 0.0, 0.34):
        p.prism('porcelain', x, 1.47, 0.55, 0.07, 0.24, sides=8, r_top=0.04)
        p.prism('porcelain', x, 1.53, 0.55, 0.09, 0.03, sides=8)
        p.box('brass', x, 1.75, 0.55, 0.04, 0.08, 0.04)
    p.box('brass', 0, 1.79, 0.55, 0.8, 0.025, 0.025)
    for x in (-0.66, 0.66):
        p.prism('metal', x, 0.16, 0.5, 0.11, 1.0, sides=8)
    p.box('machine3', 0, 1.2, 0.956, 0.26, 0.2, 0.008, skip='z')
    return p


def hv_fence():
    """Malla de protección de alta tensión, con su cartel."""
    p = Piece('hv_fence')
    for x in (-0.97, 0.0, 0.97):
        p.box('iron', x, 0.95, 0.05, 0.06, 1.9, 0.06)
    for y in (0.14, 1.86):
        p.box('iron', 0, y, 0.05, 2.0, 0.05, 0.05)
    for i in range(15):
        p.box('metal', -0.9 + i * 0.128, 1.0, 0.05, 0.012, 1.72, 0.012)
    for i in range(6):
        p.box('metal', 0, 0.38 + i * 0.27, 0.05, 1.94, 0.012, 0.012)
    p.box('machine3', -0.45, 1.3, 0.066, 0.44, 0.34, 0.012)
    p.box('black', -0.45, 1.33, 0.075, 0.07, 0.18, 0.004, skip='z')
    p.box('black', -0.45, 1.19, 0.075, 0.07, 0.05, 0.004, skip='z')
    return p


def fan_unit():
    p = Piece('fan_unit')
    p.box('concrete', 0, 0.08, 0.5, 1.7, 0.16, 1.0)
    p.box('metal', 0, 0.96, 0.4, 1.6, 1.6, 0.6)
    ring = 12
    for i in range(ring):
        a = 2 * math.pi * i / ring
        b = 2 * math.pi * (i + 1) / ring
        p.quad('black', (0, 0.96, 0.706), (math.cos(a) * 0.62, 0.96 + math.sin(a) * 0.62, 0.706),
               (math.cos(b) * 0.62, 0.96 + math.sin(b) * 0.62, 0.706), (0, 0.96, 0.706), (0, 0, 1))
    for i in range(6):
        a = 2 * math.pi * i / 6
        c, s = math.cos(a), math.sin(a)
        p.quad('iron', (c * 0.1 + s * 0.05, 0.96 + s * 0.1 - c * 0.05, 0.72),
               (c * 0.56 + s * 0.14, 0.96 + s * 0.56 - c * 0.14, 0.72),
               (c * 0.56 - s * 0.14, 0.96 + s * 0.56 + c * 0.14, 0.72),
               (c * 0.1 - s * 0.05, 0.96 + s * 0.1 + c * 0.05, 0.72), (0, 0, 1))
    p.box('steel', 0, 0.96, 0.75, 0.18, 0.18, 0.08)
    for k in (-0.4, 0.0, 0.4):
        p.box('dark', 0, 0.96 + k, 0.79, 1.34, 0.02, 0.02)
        p.box('dark', k, 0.96, 0.79, 0.02, 1.34, 0.02)
    return p


def pump():
    p = Piece('pump')
    p.box('concrete', 0, 0.09, 0.45, 1.3, 0.18, 0.9)
    p.box('machine', -0.28, 0.46, 0.45, 0.6, 0.44, 0.46)
    for x in (-0.46, -0.34, -0.22, -0.1):
        p.box('iron', x, 0.46, 0.45, 0.035, 0.5, 0.52)
    p.prism('machine', 0.3, 0.2, 0.45, 0.26, 0.5, sides=10)
    p.prism('iron', 0.3, 0.7, 0.45, 0.29, 0.06, sides=10)
    p.prism('rail', 0.3, 0.76, 0.45, 0.1, 0.9, sides=8, caps=False)  # tubería de impulsión
    p.prism('machine2', 0.3, 1.05, 0.45, 0.17, 0.04, sides=10)  # volante
    p.box('rail', 0.55, 0.4, 0.14, 0.14, 0.14, 0.28)
    p.prism('porcelain', -0.56, 0.7, 0.45, 0.08, 0.04, sides=10)
    return p


def pipes():
    p = Piece('pipes', floor=None)
    for x, r, slot in ((-0.7, 0.09, 'rail'), (-0.4, 0.06, 'iron'), (0.2, 0.11, 'machine'), (0.62, 0.05, 'machine2')):
        p.prism(slot, x, 0.0, 0.16, r, 2.6, sides=8, caps=False)
        for y in (0.5, 1.7):
            p.prism('metal', x, y, 0.16, r + 0.025, 0.07, sides=8, caps=False)
    for y in (0.7, 1.9):
        p.box('iron', 0, y, 0.03, 1.8, 0.06, 0.05)
    p.prism('machine2', -0.7, 1.15, 0.28, 0.12, 0.035, sides=8)
    p.box('porcelain', 0.2, 1.4, 0.29, 0.14, 0.14, 0.03)  # manómetro
    return p


def generator():
    p = Piece('generator')
    p.box('iron', 0, 0.1, 0.55, 2.2, 0.2, 1.1)
    p.box('machine3', -0.3, 0.62, 0.55, 1.2, 0.84, 0.8)
    for i in range(6):
        p.box('dark', -0.75 + i * 0.18, 0.7, 0.956, 0.08, 0.5, 0.012, skip='z')
    p.box('machine', 0.68, 0.6, 0.55, 0.7, 0.72, 0.7)  # alternador
    p.box('black', 0.68, 0.78, 0.906, 0.4, 0.26, 0.012, skip='z')
    for x in (0.56, 0.68, 0.8):
        p.box('porcelain', x, 0.82, 0.918, 0.07, 0.07, 0.008, skip='z')
    p.prism('iron', -0.62, 1.04, 0.45, 0.08, 0.36, sides=8)
    p.box('iron', -0.62, 1.42, 0.3, 0.14, 0.14, 0.44)  # escape
    p.prism('steel', 0.0, 1.04, 0.55, 0.12, 0.08, sides=8)
    p.box('metal', -0.3, 1.1, 0.75, 0.8, 0.05, 0.05)
    return p


def winch():
    """Cabrestante del ascensor: tambor con su cable y el motor."""
    p = Piece('winch')
    p.box('concrete', 0, 0.09, 0.6, 1.6, 0.18, 1.2)
    for x in (-0.6, 0.2):
        p.box('iron', x, 0.55, 0.6, 0.09, 0.74, 0.7)
    ring = 10
    pts = [(math.cos(2 * math.pi * i / ring), math.sin(2 * math.pi * i / ring)) for i in range(ring)]
    for i in range(ring):
        (c0, s0), (c1, s1) = pts[i], pts[(i + 1) % ring]
        n = (0, (s0 + s1) / 2, (c0 + c1) / 2)
        p.quad('rail', (-0.55, 0.7 + s0 * 0.32, 0.6 + c0 * 0.32), (0.15, 0.7 + s0 * 0.32, 0.6 + c0 * 0.32),
               (0.15, 0.7 + s1 * 0.32, 0.6 + c1 * 0.32), (-0.55, 0.7 + s1 * 0.32, 0.6 + c1 * 0.32), n)
        for x, side in ((-0.56, -1), (0.16, 1)):
            p.quad('iron', (x, 0.7, 0.6), (x, 0.7 + s0 * 0.46, 0.6 + c0 * 0.46),
                   (x, 0.7 + s1 * 0.46, 0.6 + c1 * 0.46), (x, 0.7, 0.6), (side, 0, 0))
    p.box('machine', 0.52, 0.56, 0.6, 0.5, 0.56, 0.56)
    p.box('black', -0.2, 1.4, 0.3, 0.025, 1.0, 0.025)  # cable que sube
    p.box('black', -0.05, 1.4, 0.3, 0.025, 1.0, 0.025)
    p.box('machine2', 0.52, 0.93, 0.6, 0.1, 0.2, 0.1)  # freno
    return p


def gasmask_rack():
    p = Piece('gasmask_rack', floor=None)
    p.box('wood', 0, 1.7, 0.02, 1.4, 0.1, 0.035, skip='z')
    p.box('wood', 0, 1.2, 0.02, 1.4, 0.1, 0.035, skip='z')
    for y in (1.62, 1.12):
        for i in range(4):
            x = -0.51 + i * 0.34
            p.box('metal', x, y + 0.09, 0.06, 0.02, 0.02, 0.08)
            p.box('bin', x, y - 0.08, 0.11, 0.18, 0.22, 0.14)
            for dx in (-0.045, 0.045):
                p.box('screen', x + dx, y - 0.04, 0.183, 0.05, 0.05, 0.008, skip='z')
            p.prism('metal', x, y - 0.23, 0.14, 0.045, 0.07, sides=8)
    return p


# --- Mobiliario de en medio (centrado en su origen) --------------------------------------------

def _table(p, cx, cz, w, d):
    p.box('desk', cx, 0.73, cz, w, 0.045, d)
    for x in (-w / 2 + 0.08, w / 2 - 0.08):
        for z in (-d / 2 + 0.08, d / 2 - 0.08):
            p.box('metal', cx + x, 0.355, cz + z, 0.05, 0.71, 0.05)


def _chair(p, cx, cz, facing):
    """`facing`: hacia dónde mira quien se sienta (+1 = +z, −1 = −z)."""
    p.box('seat', cx, 0.45, cz, 0.42, 0.05, 0.42)
    for x in (-0.18, 0.18):
        for z in (-0.18, 0.18):
            p.box('metal', cx + x, 0.22, cz + z, 0.035, 0.44, 0.035)
        p.box('metal', cx + x, 0.68, cz - facing * 0.19, 0.035, 0.44, 0.035)
    p.box('seat', cx, 0.78, cz - facing * 0.19, 0.42, 0.22, 0.035)


def table():
    p = Piece('table')
    _table(p, 0, 0, 1.4, 0.9)
    p.box('porcelain', -0.3, 0.757, 0.1, 0.24, 0.008, 0.32)
    p.prism('porcelain', 0.35, 0.752, -0.15, 0.04, 0.09, sides=6)
    return p


def table_chairs():
    p = Piece('table_chairs')
    _table(p, 0, 0, 1.2, 0.8)
    for x in (-0.34, 0.34):
        _chair(p, x, -0.6, 1)
        _chair(p, x, 0.6, -1)
    p.prism('porcelain', 0.2, 0.752, 0.12, 0.04, 0.09, sides=6)
    p.prism('metal', -0.15, 0.752, -0.05, 0.06, 0.12, sides=8, r_top=0.04)
    return p


def chair():
    p = Piece('chair')
    _chair(p, 0, 0, 1)
    return p


def bench_double():
    """Banco de sala de espera a dos caras."""
    p = Piece('bench_double')
    for side in (-1, 1):
        for z in (0.14, 0.27, 0.4):
            p.box('seat', 0, 0.45, side * z, 2.0, 0.05, 0.1)
    for y in (0.68, 0.88):
        p.box('seat', 0, y, 0, 2.0, 0.15, 0.06)
    for x in (-0.94, 0, 0.94):
        p.box('metal', x, 0.65, 0, 0.06, 0.5, 0.05)
        p.box('metal', x, 0.4, 0, 0.06, 0.05, 0.86)
        for z in (-0.36, 0.36):
            p.box('metal', x, 0.21, z, 0.06, 0.43, 0.06)
    return p


# --- Ambiente de cada nivel: lo que hay tirado o arrimado a las paredes ---
# Lo plano va centrado y mide 1,2 cm (más fino parpadea con el suelo); lo demás, de pared.

def sheet(p, slot, x, z, w, d, turn):
    """Hoja suelta, girada, un dedo por encima del suelo."""
    c, s = math.cos(turn), math.sin(turn)
    pts = [(x + sx * w / 2 * c + sz * d / 2 * s, 0.012, z - sx * w / 2 * s + sz * d / 2 * c)
           for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    p.face(slot, pts, (0, 1, 0))


def litter_papers():
    p = Piece('litter_papers', floor=None)
    # Ninguna pisa a otra: en el mismo plano parpadearían
    for slot, x, z, w, d, turn in (
        ('paper', -0.32, -0.18, 0.3, 0.22, 0.4), ('paper', 0.18, 0.1, 0.22, 0.3, -0.25),
        ('paper', 0.36, -0.3, 0.14, 0.1, 1.1), ('machine2', -0.05, 0.36, 0.12, 0.06, -0.7),
        ('paper', -0.42, 0.3, 0.1, 0.14, 0.9), ('crate', 0.0, -0.36, 0.16, 0.1, -0.3),
    ):
        sheet(p, slot, x, z, w, d, turn)
    return p


def blob(p, slot, rows, depth, cx=0.0, cz=0.0):
    """Mancha plana de contorno irregular: tiras de ancho variable, de atrás adelante."""
    z = cz - depth * len(rows) / 2
    for left, right in rows:
        p.box(slot, cx + (left + right) / 2, 0.006, z + depth / 2, right - left, 0.012, depth, skip='y')
        z += depth


def puddle():
    p = Piece('puddle', floor=None)
    blob(p, 'water', ((-0.12, 0.06), (-0.26, 0.2), (-0.34, 0.38), (-0.5, 0.42), (-0.54, 0.34), (-0.46, 0.46),
                      (-0.5, 0.56), (-0.36, 0.52), (-0.4, 0.3), (-0.22, 0.24), (-0.18, 0.04)), 0.07)
    blob(p, 'water', ((-0.04, 0.04), (-0.08, 0.08), (-0.04, 0.06)), 0.05, cx=0.44, cz=0.46)
    return p


def oil_stain():
    p = Piece('oil_stain', floor=None)
    blob(p, 'black', ((-0.06, 0.08), (-0.18, 0.14), (-0.22, 0.26), (-0.28, 0.2), (-0.2, 0.24), (-0.1, 0.3),
                      (-0.14, 0.12), (-0.04, 0.02)), 0.055)
    blob(p, 'black', ((-0.03, 0.03), (-0.05, 0.05), (-0.02, 0.04)), 0.04, cx=-0.36, cz=0.24)
    blob(p, 'black', ((-0.02, 0.04), (-0.04, 0.02)), 0.04, cx=0.4, cz=-0.2)
    return p


def cone():
    p = Piece('cone')
    p.box('dark', 0, 0.025, 0.2, 0.36, 0.05, 0.36)
    p.prism('warning', 0, 0.05, 0.2, 0.13, 0.2, sides=8, r_top=0.09)
    p.prism('porcelain', 0, 0.25, 0.2, 0.09, 0.09, sides=8, r_top=0.072)
    p.prism('warning', 0, 0.34, 0.2, 0.072, 0.2, sides=8, r_top=0.032)
    return p


def bucket():
    """Cubo bajo una gotera, casi lleno."""
    p = Piece('bucket')
    p.prism('metal', 0, 0.0, 0.3, 0.15, 0.3, sides=8, r_top=0.19, caps=False)
    p.prism('water', 0, 0.24, 0.3, 0.176, 0.012, sides=8)
    p.prism('dark', 0, 0.295, 0.3, 0.2, 0.02, sides=8, caps=False)
    for x in (-0.19, 0.19):
        p.box('dark', x, 0.38, 0.3, 0.016, 0.16, 0.016)
    p.box('dark', 0, 0.462, 0.3, 0.396, 0.016, 0.016)
    return p


def barrels():
    p = Piece('barrels')
    for x, z, slot in ((-0.31, 0.3, 'iron'), (0.31, 0.34, 'machine')):
        p.prism(slot, x, 0.0, z, 0.27, 0.86, sides=10)
        for y in (0.02, 0.28, 0.58, 0.83):
            p.prism('dark', x, y, z, 0.29, 0.035, sides=10)
        p.prism('dark', x + 0.1, 0.865, z, 0.05, 0.02, sides=6)
    return p


def disc_x(p, slot, x, y, z, r, width, sides=12, k=1.0):
    """Disco de canto (cilindro tumbado a lo largo de x), centrado."""
    ring = [(math.sin(2 * math.pi * (i + 0.5) / sides), math.cos(2 * math.pi * (i + 0.5) / sides)) for i in range(sides)]
    x0, x1 = x - width / 2, x + width / 2
    for i in range(sides):
        a, b = ring[i], ring[(i + 1) % sides]
        n = (0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        p.quad(slot, (x0, y + a[0] * r, z + a[1] * r), (x1, y + a[0] * r, z + a[1] * r),
               (x1, y + b[0] * r, z + b[1] * r), (x0, y + b[0] * r, z + b[1] * r), n, k=k)
    p.face(slot, [(x1, y + c * r, z + d * r) for c, d in reversed(ring)], (1, 0, 0), k=k)
    p.face(slot, [(x0, y + c * r, z + d * r) for c, d in ring], (-1, 0, 0), k=k)


def wheelset():
    """Un eje de vagón fuera de su sitio, calzado sobre dos traviesas."""
    p = Piece('wheelset')
    for side in (-1, 1):
        p.box('sleeper', side * 0.6, 0.05, 0.46, 0.24, 0.1, 0.92)
        disc_x(p, 'iron', side * 0.59, 0.51, 0.46, 0.41, 0.09)  # rodadura
        disc_x(p, 'rail', side * 0.53, 0.51, 0.46, 0.44, 0.03, k=0.8)  # pestaña, por dentro
        disc_x(p, 'dark', side * 0.645, 0.51, 0.46, 0.27, 0.02)  # alma rehundida
        disc_x(p, 'rail', side * 0.685, 0.51, 0.46, 0.11, 0.06, sides=8)  # cubo
    disc_x(p, 'metal', 0, 0.51, 0.46, 0.07, 1.03, sides=8)
    return p


def chunk(p, slot, x, z, w, h, d, turn, seed):
    """Trozo irregular posado en el suelo: una caja girada con las esquinas de arriba descuadradas."""
    def jit(n):
        return ((seed * 37 + n * 17) % 11) / 10 - 0.5
    c, s = math.cos(turn), math.sin(turn)

    def corner(sx, sz, top, n):
        lx = sx * w / 2 * (1 - (0.35 * abs(jit(n)) if top else 0)) + (jit(n + 1) * w * 0.18 if top else 0)
        lz = sz * d / 2 * (1 - (0.35 * abs(jit(n + 2)) if top else 0)) + (jit(n + 3) * d * 0.18 if top else 0)
        y = h * (1 + jit(n + 4) * 0.7) if top else 0.0
        return (x + lx * c + lz * s, y, z - lx * s + lz * c)

    around = ((-1, 1), (1, 1), (1, -1), (-1, -1))
    low = [corner(sx, sz, False, k * 5) for k, (sx, sz) in enumerate(around)]
    high = [corner(sx, sz, True, k * 5 + 2) for k, (sx, sz) in enumerate(around)]
    p.face(slot, high, (0, 1, 0))
    for k in range(4):
        a, b = low[k], low[(k + 1) % 4]
        mid = ((a[0] + b[0]) / 2 - x, 0, (a[2] + b[2]) / 2 - z)
        length = math.hypot(mid[0], mid[2]) or 1
        p.face(slot, [a, b, high[(k + 1) % 4], high[k]], (mid[0] / length, 0, mid[2] / length))


def rubble():
    """Cascotes y azulejos caídos al pie de la pared."""
    p = Piece('rubble')
    for seed, (slot, x, z, w, h, d, turn) in enumerate((
        ('concrete', -0.3, 0.17, 0.42, 0.2, 0.26, 0.3), ('concrete', 0.12, 0.23, 0.34, 0.12, 0.3, -0.6),
        ('concrete', 0.45, 0.13, 0.24, 0.2, 0.18, 0.9), ('concrete', -0.55, 0.28, 0.18, 0.09, 0.16, -0.4),
        ('concrete', -0.04, 0.45, 0.2, 0.08, 0.15, 1.2), ('porcelain', 0.3, 0.45, 0.15, 0.022, 0.15, 0.5),
        ('porcelain', -0.36, 0.49, 0.14, 0.018, 0.14, -0.9), ('concrete', 0.56, 0.38, 0.11, 0.07, 0.11, 0.2),
        ('concrete', -0.12, 0.13, 0.16, 0.15, 0.14, -1.1), ('porcelain', 0.08, 0.5, 0.08, 0.016, 0.1, 1.4),
    )):
        chunk(p, slot, x, z, w, h, d, turn, seed + 1)
    p.box('iron', -0.02, 0.15, 0.08, 0.035, 0.3, 0.035)
    return p


# --- Lo propio de Estación Central (la ancla del -1). Colgado: el origen, donde acaba la caja ---

def departures():
    """Panel de salidas de láminas: filas a medio borrar."""
    p = Piece('departures', floor=None)
    for x in (-0.95, 0.95):
        p.box('dark', x, 0.85, 0, 0.035, 1.7, 0.035)
    p.box('iron', 0, -0.42, 0, 2.3, 0.86, 0.14)
    p.box('brass', 0, 0.025, 0, 2.36, 0.05, 0.18)
    for side in (-1, 1):
        z = side * 0.076
        p.box('black', 0, -0.43, z, 2.18, 0.76, 0.012)
        face = side * 0.088
        p.box('warning', -0.62 * side, -0.13, face, 0.7, 0.07, 0.012)  # rótulo
        for row in range(5):
            y = -0.27 - row * 0.11
            x = -1.0
            for k, (w, slot) in enumerate((
                (0.16, 'warning'), (0.07, None), (0.09, 'porcelain'), (0.05, 'porcelain'), (0.11, 'porcelain'), (0.05, None),
                (0.07, 'porcelain'), (0.13, 'porcelain'), (0.04, None), (0.09, 'porcelain'), (0.22, None), (0.1, 'porcelain'),
                (0.06, 'porcelain'), (0.18, None), (0.2, 'machine2'),
            )):
                if slot and (row * 5 + k * 3) % 11 != 0 and not (row == 4 and k > 2):  # láminas caídas
                    p.box(slot, (x + w / 2) * side, y, face, w - 0.018, 0.058, 0.012)
                x += w
    return p


# --- Teles de tubo (la pantalla la dibuja el juego: ver `world/tvScreens.ts`) ----------------

def crt_tv():
    """Tele de tubo: caja honda, hueco de 42 x 32 cm para la pantalla, mandos y rejilla."""
    p = Piece('crt_tv', floor=None)
    p.box('wood', 0, 0.26, 0.265, 0.62, 0.48, 0.33)
    p.box('dark', -0.04, 0.25, 0.05, 0.42, 0.32, 0.1, skip='Z')  # la panza del tubo
    p.box('iron', -0.06, 0.46, 0.445, 0.46, 0.08, 0.03, skip='z')
    p.box('iron', -0.06, 0.06, 0.445, 0.46, 0.08, 0.03, skip='z')
    p.box('iron', -0.29, 0.26, 0.445, 0.04, 0.32, 0.03, skip='z')
    p.box('iron', 0.23, 0.26, 0.445, 0.16, 0.48, 0.03, skip='z')
    for y in (0.4, 0.3):
        p.box('metal', 0.23, y, 0.47, 0.07, 0.07, 0.022, skip='z')
        p.box('black', 0.23, y + 0.018, 0.484, 0.012, 0.03, 0.006, skip='z')
    for y in (0.1, 0.135, 0.17):
        p.box('black', 0.23, y, 0.463, 0.11, 0.016, 0.006, skip='z')
    for x in (-0.24, 0.24):
        p.box('black', x, 0.01, 0.3, 0.07, 0.02, 0.2)
    return p


def tv_antenna():
    """Las antenas de cuernos, encima de la tele."""
    p = Piece('tv_antenna', floor=None)
    p.box('black', 0.0, 0.015, 0.24, 0.14, 0.03, 0.08)
    for x, y in ((-0.27, 0.33), (0.2, 0.37)):
        bone(p, (0.0, 0.03, 0.24), (x, y, 0.2), 0.007, 0.004, slot='metal')
        bead(p, (x, y, 0.2), 0.012, 'metal')
    return p


def tv_stand():
    """Carrito de chapa para la tele, con su cable al suelo."""
    p = Piece('tv_stand')
    p.box('metal', 0, 0.535, 0.24, 0.66, 0.03, 0.46)
    p.box('metal', 0, 0.2, 0.24, 0.6, 0.025, 0.4)
    for x in (-0.3, 0.3):
        for z in (0.05, 0.43):
            p.box('iron', x, 0.29, z, 0.035, 0.49, 0.035)
            p.box('black', x, 0.025, z, 0.04, 0.05, 0.06)
    for a, b in (((-0.12, 0.66, 0.03), (-0.34, 0.3, 0.02)), ((-0.34, 0.3, 0.02), (-0.3, 0.012, 0.1)),
                 ((-0.3, 0.012, 0.1), (-0.02, 0.012, 0.56))):
        bone(p, a, b, 0.012, 0.012, slot='black')
    return p


def tv_cables():
    """Marana de cables por el suelo delante de un monton de teles."""
    p = Piece('tv_cables', floor=None)
    runs = (
        ((-0.86, 0.05), (-0.55, 0.52), (-0.2, 0.46), (0.05, 0.68)),
        ((-0.3, 0.04), (-0.42, 0.34), (-0.1, 0.6), (0.3, 0.55), (0.62, 0.66)),
        ((0.34, 0.05), (0.18, 0.4), (0.48, 0.5), (0.85, 0.3)),
        ((0.8, 0.04), (0.66, 0.36), (0.3, 0.44), (-0.6, 0.66), (-0.9, 0.5)),
    )
    for i, path in enumerate(runs):
        y = 0.012 + i * 0.004
        for a, b in zip(path, path[1:]):
            bone(p, (a[0], y, a[1]), (b[0], y, b[1]), 0.011, 0.011, slot='black')
    return p


# --- Lo que hay abajo: sangre, cuerpos y restos (crece con la profundidad) ---
# Los cuerpos están en `corpses.py`; aquí, las manchas. Lo de pared: espalda en z = 0, mira a +z.

def soft(p, slot, pts, k=1.0):
    """Cara con luz suave según hacia dónde mira: volumen sin el contraste duro de la Sombra."""
    nx = ny = nz = 0.0
    for i, a in enumerate(pts):
        b = pts[(i + 1) % len(pts)]
        nx += (a[1] - b[1]) * (a[2] + b[2])
        ny += (a[2] - b[2]) * (a[0] + b[0])
        nz += (a[0] - b[0]) * (a[1] + b[1])
    size = math.sqrt(nx * nx + ny * ny + nz * nz) or 1
    lit = max(0.0, (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / size)
    uv = [(a[0] + a[2] * 0.5, a[1] + a[2] * 0.5) for a in pts]
    p.faces.append((slot, pts, uv, [(0.45 + 0.55 * lit) * k] * len(pts)))


def stain(p, rows, depth, cx=0.0, cz=0.0, y=0.012, slot='blood', skew=0.0):
    """Mancha plana: un solo contorno irregular que pasa por el borde de cada tira de `rows`."""
    z0 = cz - depth * len(rows) / 2

    def edge(side):
        out = []
        for i, row in enumerate(rows):
            x = cx + skew * i + row[side]
            z = z0 + depth * (i + 0.5)
            out.append((x + ((i * 7 + side * 3) % 5 - 2) * depth * 0.18, y, z))
            if i + 1 < len(rows):  # un diente a medio camino
                nx = cx + skew * (i + 1) + rows[i + 1][side]
                reach = (1 if side else -1) * ((i * 5 + side) % 3 - 1) * depth * 0.45
                out.append(((x + nx) / 2 + reach, y, z + depth * 0.5))
        return out

    end = z0 + depth * len(rows)
    first, last = rows[0], rows[-1]
    near = (cx + (first[0] + first[1]) / 2, y, z0)
    far = (cx + skew * (len(rows) - 1) + (last[0] + last[1]) / 2, y, end)
    soft(p, slot, [far] + list(reversed(edge(1))) + [near] + edge(0), 1.0)


POOL = ((-0.08, 0.1), (-0.2, 0.22), (-0.3, 0.28), (-0.38, 0.36), (-0.34, 0.44), (-0.4, 0.4), (-0.44, 0.3),
        (-0.3, 0.34), (-0.34, 0.22), (-0.2, 0.26), (-0.12, 0.14), (-0.02, 0.06))


def blood_pool():
    p = Piece('blood_pool', floor=None)
    stain(p, POOL, 0.07)
    stain(p, ((-0.03, 0.04), (-0.06, 0.05), (-0.02, 0.03)), 0.035, cx=0.52, cz=0.22)
    stain(p, ((-0.02, 0.03), (-0.03, 0.02)), 0.03, cx=-0.5, cz=-0.2)
    return p


def blood_drips():
    """Goterones que van hacia algún sitio."""
    p = Piece('blood_drips', floor=None)
    for i, (x, z, r) in enumerate(((-0.52, 0.1, 0.045), (-0.34, 0.02, 0.022), (-0.18, -0.06, 0.035), (0.02, -0.03, 0.018),
                                   (0.17, 0.05, 0.038), (0.34, 0.02, 0.016), (0.48, -0.08, 0.03), (0.6, -0.1, 0.012))):
        stain(p, ((-r * 0.5, r * 0.6), (-r, r), (-r * 0.6, r * 0.5)), r * 0.62, cx=x, cz=z + (i % 3) * 0.008)
    return p


def blood_drag():
    """Lo que dejó algo al ser arrastrado."""
    p = Piece('blood_drag', floor=None)
    stain(p, POOL, 0.035, cx=-0.72, cz=0.0)
    for z, left, right, w in ((-0.14, -0.66, 0.34, 0.03), (-0.085, -0.62, 0.72, 0.05), (-0.02, -0.64, 0.96, 0.03),
                              (0.03, -0.6, 0.5, 0.055), (0.1, -0.66, 0.84, 0.035), (0.15, -0.55, 0.12, 0.022)):
        soft(p, 'blood', [(left, 0.012, z + w * 1.9), (right, 0.012, z + w * 1.4), (right + 0.09, 0.012, z + w * 0.7),
                          (right - 0.03, 0.012, z + w * 0.2), (left, 0.012, z - w * 0.2)])
    return p


def blood_wall():
    """Salpicadura en la pared, con sus regueros."""
    p = Piece('blood_wall', floor=None)
    z = 0.016

    def blot(x, y, rx, ry, n=9, seed=1):
        pts = []
        for i in range(n):
            a = 2 * math.pi * i / n
            r = (0.62 + ((i * 5 + seed * 3) % 7) / 11) * (1.32 if (i + seed) % 4 == 0 else 1.0)
            pts.append((x + math.cos(a) * rx * r, y + math.sin(a) * ry * r, z))
        soft(p, 'blood', pts, 1.0)

    blot(0.0, 1.46, 0.2, 0.17, n=13)
    for i, (x, y, r) in enumerate(((0.3, 1.66, 0.04), (0.42, 1.55, 0.022), (-0.3, 1.34, 0.032), (0.24, 1.74, 0.018),
                                   (-0.24, 1.7, 0.02), (0.36, 1.4, 0.015), (-0.38, 1.52, 0.012))):
        blot(x, y, r, r, n=7, seed=i + 2)
    for x, top, bottom, w in ((-0.11, 1.36, 0.62, 0.016), (0.02, 1.34, 0.34, 0.022), (0.12, 1.38, 0.9, 0.012)):
        soft(p, 'blood', [(x - w * 0.5, bottom, z), (x + w * 0.5, bottom, z), (x + w, top, z), (x - w, top, z)])
        blot(x, bottom, w * 1.1, w * 1.4, n=7)
    return p


def blood_hands():
    """Manos marcadas en la pared y lo que se escurrieron al caer."""
    p = Piece('blood_hands', floor=None)
    z = 0.016

    def shape(cx, cy, turn, local):
        c, s = math.cos(turn), math.sin(turn)
        soft(p, 'blood', [(cx + x * c - y * s, cy + x * s + y * c, z) for x, y in local])

    for cx, cy, turn, mirror in ((-0.26, 1.34, 0.22, -1), (0.2, 1.22, -0.3, 1), (0.34, 0.82, -0.6, 1)):
        shape(cx, cy, turn, ((-0.03, -0.06), (0.026, -0.062), (0.046, -0.028), (0.043, 0.03), (0.02, 0.044),
                             (-0.022, 0.046), (-0.045, 0.028), (-0.048, -0.03)))
        for off, top, lean in ((-0.034, 0.115, -0.007), (-0.012, 0.14, -0.002), (0.011, 0.132, 0.003), (0.033, 0.1, 0.009)):
            shape(cx, cy, turn, ((off - 0.009, 0.026), (off + 0.009, 0.026), (off + lean + 0.01, top - 0.012),
                                 (off + lean, top), (off + lean - 0.01, top - 0.012)))
        m = mirror
        thumb = ((m * 0.032, -0.045), (m * 0.085, -0.012), (m * 0.092, 0.006), (m * 0.072, 0.008), (m * 0.035, -0.012))
        shape(cx, cy, turn, thumb if m > 0 else tuple(reversed(thumb)))
    for x, w, top, bottom in ((-0.29, 0.012, 1.27, 0.82), (-0.255, 0.009, 1.27, 0.95), (-0.22, 0.01, 1.28, 0.74),
                              (0.18, 0.011, 1.15, 0.86), (0.215, 0.008, 1.15, 0.98)):
        soft(p, 'blood', [(x - w * 0.4, bottom, z), (x + w * 0.4, bottom, z), (x + w, top, z), (x - w, top, z)])
    return p


def radio():
    """Radio de válvulas sobre una banqueta."""
    p = Piece('radio')
    p.box('wood', 0, 0.46, 0.22, 0.46, 0.04, 0.34)
    for x in (-0.19, 0.19):
        for z in (0.09, 0.35):
            p.box('iron', x, 0.22, z, 0.035, 0.44, 0.035)
    p.box('iron', 0, 0.16, 0.22, 0.38, 0.025, 0.025)
    p.box('crate', 0, 0.62, 0.2, 0.42, 0.28, 0.17)
    p.box('dark', -0.08, 0.62, 0.29, 0.21, 0.21, 0.012, skip='z')  # altavoz
    for i in range(5):
        p.box('brass', -0.08, 0.54 + i * 0.04, 0.299, 0.19, 0.011, 0.006, skip='z')
    p.box('paper', 0.11, 0.69, 0.29, 0.13, 0.065, 0.012, skip='z')  # dial
    p.box('black', 0.14, 0.69, 0.299, 0.008, 0.055, 0.006, skip='z')
    for x in (0.075, 0.15):
        p.box('metal', x, 0.56, 0.295, 0.045, 0.045, 0.022, skip='z')
    bone(p, (0.17, 0.76, 0.14), (0.3, 1.12, 0.1), 0.006, 0.003, slot='metal')
    return p


def exhibit_frame():
    """Marco de cuadro de 72 x 54 cm, centrado en el origen: moldura, filo dorado y cordel."""
    p = Piece('exhibit_frame', floor=None)
    w, h = 0.72, 0.54
    for s in (-1, 1):
        p.box('wood', 0, s * (h / 2 + 0.028), 0.028, w + 0.14, 0.07, 0.05)
        p.box('wood', s * (w / 2 + 0.028), 0, 0.028, 0.07, h - 0.014, 0.05)
        p.box('brass', 0, s * (h / 2 - 0.002), 0.035, w + 0.004, 0.012, 0.03)
        p.box('brass', s * (w / 2 - 0.002), 0, 0.035, 0.012, h - 0.016, 0.03)
        for t in (-1, 1):  # tacos de las esquinas
            p.box('iron', s * (w / 2 + 0.028), t * (h / 2 + 0.028), 0.058, 0.05, 0.05, 0.012, skip='z')
    bone(p, (-0.24, h / 2 + 0.06, 0.02), (0.0, h / 2 + 0.2, 0.012), 0.004, 0.004, slot='black')
    bone(p, (0.0, h / 2 + 0.2, 0.012), (0.24, h / 2 + 0.06, 0.02), 0.004, 0.004, slot='black')
    p.box('metal', 0, h / 2 + 0.2, 0.018, 0.025, 0.025, 0.03, skip='z')  # escarpia
    p.box('brass', 0, -h / 2 - 0.028, 0.058, 0.13, 0.032, 0.008, skip='z')  # chapa
    return p


def exhibit_photo_frame():
    """Marco fino y negro para una foto de 36 x 30 cm, centrado en el origen."""
    p = Piece('exhibit_photo_frame', floor=None)
    w, h = 0.36, 0.3
    for s in (-1, 1):
        p.box('black', 0, s * (h / 2 + 0.008), 0.02, w + 0.04, 0.022, 0.034)
        p.box('black', s * (w / 2 + 0.008), 0, 0.02, 0.022, h - 0.006, 0.034)
    p.box('metal', 0, h / 2 + 0.035, 0.012, 0.014, 0.014, 0.02, skip='z')  # clavo
    return p


NEW_PIECES = [
    exhibit_frame, exhibit_photo_frame,
    turnstile, gate_cabinet, gate_heet, gate_panel, gate_post, booth, call_post, fence,
    urinal, noticeboard, extinguisher, counter, ticket_window, counter_gate, register, magazine_rack,
    locker_bank, bed, bunk, medcab, kitchenette, fridge, coffee_machine, luggage_pile, mop_cart,
    shower, relay_rack, console, electric_panel, battery_rack, transformer, hv_fence, fan_unit,
    motor_starter,
    crt_tv, tv_antenna, tv_stand, tv_cables, radio,
    *corpses.pieces(Piece),
    blood_pool, blood_drips, blood_drag, blood_wall, blood_hands,
    departures,
    pump, pipes, generator, winch, gasmask_rack, table, table_chairs, chair, bench_double,
]


PIECES = [
    bench, vending, ticket, litter_bin,
    lambda: framed('poster', 'ad', 'dark', 1.9, 1.2, 1.7),
    lambda: framed('mapboard', 'map', 'metal', 1.5, 1.1, 1.65),
    stall, sink, crates, shelf, desk, cabinet, machinery, toolbench, pedestal,
    pillar_tile, pillar_iron, pillar_marble, pillar_round,
    track, beam,
    lambda: doorframe('doorframe3', 3.0),
    lambda: doorframe('doorframe6', 6.0),
    portal_stairs, portal_elevator, portal_ramp, shutter,
    portal_stairs_deep, portal_ramp_deep,
    locker, locker_door, gate,
    door_glazed, door_plain, door_service, door_side, door_casing,
    puzzle_cables, puzzle_switches, puzzle_pipes, puzzle_tune, puzzle_lock, puzzle_sequence,
    puzzle_order, puzzle_tickets,
    hazard_sign, hand_dryer, coat_hooks, cable_reel, wall_clock, cable_tray, rubber_mat,
    floor_drain, counter_papers, counter_jars, counter_cups, counter_phone, counter_ledger,
    counter_scale,
    lamp_tube, lamp_tube_glow, lamp_globe, lamp_globe_glow, lamp_cage, lamp_cage_glow,
    shadow_hips, shadow_thigh, shadow_shin,
    lambda: coat_panel('shadow_coat_fr', -30, 90, 3, [0.02, -0.07, 0.05, 0.0], seam=3),
    lambda: coat_panel('shadow_coat_fl', 90, 210, 3, [0.0, 0.07, -0.05, 0.04], seam=0),
    lambda: coat_panel('shadow_coat_back', 210, 330, 4, [0.04, -0.1, 0.05, -0.11, 0.02]),
    shadow_abdomen, shadow_chest, shadow_neck, shadow_head, shadow_jaw,
    shadow_upperarm, shadow_forearm, shadow_hand, shadow_strap,
    lambda: shadow_finger('shadow_finger_a', 0.0128, 0.0092),
    lambda: shadow_finger('shadow_finger_b', 0.0096, 0.0012),
    lambda: shadow_strip('shadow_strip_a', 1.0, 0.6),
    lambda: shadow_strip('shadow_strip_b', 0.6, 0.04),
    *NEW_PIECES,
    litter_papers, puddle, oil_stain, cone, bucket, barrels, wheelset, rubble,

    cabinet_door, locker_small_door, fridge_door_top, fridge_door_bottom, medcab_door, medcab_door_cross, kitchen_door, stall_door, desk_drawer, register_drawer,
]


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for make in PIECES:
        make().build()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(OUT),
        export_format='GLB',
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_vertex_color='ACTIVE',
        export_animations=False,
    )
    print('KIT', len(PIECES), 'piezas ->', os.path.abspath(OUT))


main()
