"""
Cuerpos, miembros y restos del kit (lo carga `kit.py`; ver `src/world/remains.ts`).

Los volúmenes grandes (ropa, cabeza, pelo) se hacen como en un escultor de baja resolución: cápsulas
que se funden (remesh por vóxeles), se arrugan con ruido fijo y se diezman. Las manos, los huesos y
las tripas son tubos facetados. La luz, los pliegues y la sangre van pintados en el color de vértice
(RGB), que multiplica al color de la ranura: así la sangre empapa la ropa y la piel sin caras de más.

Coordenadas del juego (x a lo ancho, y arriba, z hacia delante). Espalda en z = 0, contra la pared.
Todo es determinista (el ruido de `mathutils.noise` es fijo). Cuerpos anónimos de adultos.
"""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

LIGHT = Vector((-0.4, 0.75, 0.52)).normalized()
FLOOR = 0.014  # por encima de las manchas del suelo (0,01)

# Tintes que multiplican al color de la ranura
WET = (0.95, 0.13, 0.1)  # sangre fresca empapando
OLD = (0.55, 0.2, 0.14)  # sangre seca
DARK = (0.42, 0.34, 0.34)  # cuencas, pliegues hondos
LIVID = (0.82, 0.66, 0.82)  # livideces
GRIME = (0.62, 0.55, 0.42)  # mugre


def V(p):
    return Vector(p)


def _frame(d, ref):
    """Ejes de la sección de un tubo que va hacia `d`: (ancho, grueso)."""
    ref = V(ref)
    if abs(ref.normalized().dot(d)) > 0.95:
        ref = Vector((1, 0, 0)) if abs(d.x) < 0.9 else Vector((0, 0, 1))
    u = ref.cross(d).normalized()
    return u, d.cross(u).normalized()


def _wh(r):
    return r if isinstance(r, tuple) else (r, r)


class Paint:
    """Manchas esféricas de borde irregular que tiñen lo que tocan."""

    def __init__(self, *spots):
        self.spots = list(spots)

    def add(self, centre, radius, tint=WET, strength=1.0):
        self.spots.append((V(centre), radius, tint, strength))
        return self

    def line(self, points, radius, tint=WET, strength=1.0):
        for a, b in zip(points, points[1:]):
            for i in range(4):
                self.add(V(a).lerp(V(b), i / 4), radius, tint, strength)
        return self.add(points[-1], radius, tint, strength)

    def apply(self, co, rgb):
        for c, r, tint, strength in self.spots:
            d = (co - c).length
            if d > r * 1.5:
                continue
            d += noise.noise(co * 31) * r * 0.45
            w = min(1.0, max(0.0, (r - d) / (r * 0.35))) * strength
            if w > 0:
                rgb = tuple(rgb[i] * (1 - w) + rgb[i] * tint[i] * w for i in range(3))
        return rgb


def _shade(co, normal, paint, k=1.0, cavity=0.0):
    lit = max(0.0, normal.dot(LIGHT))
    s = (0.52 + 0.6 * lit) * k
    if normal.y < -0.3:
        s *= 0.7
    s *= 1.0 - min(0.4, max(0.0, cavity * 45))  # pliegues
    s *= 0.72 + 0.28 * min(1.0, max(0.0, (co.y - FLOOR) / 0.09))  # sombra de contacto
    s *= 1.0 + 0.13 * noise.noise(co * 17 + Vector((5.2, 1.3, 9.1)))  # que no quede liso
    rgb = (s, s, s)
    return paint.apply(co, rgb) if paint else rgb


def _uv(co, n):
    a = (co.x, co.z) if abs(n.y) > 0.5 else (co.z, co.y) if abs(n.x) > abs(n.z) else (co.x, co.y)
    return (a[0] * 4, a[1] * 4)  # veta más fina que la de los muebles


def tri(p, slot, pts, paint=None, k=1.0, normals=None):
    """Un triángulo (o polígono) con color por vértice."""
    pts = [V(q) for q in pts]
    n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
    n = n.normalized() if n.length > 1e-9 else Vector((0, 1, 0))
    colors = [_shade(q, normals[i] if normals else n, paint, k) for i, q in enumerate(pts)]
    p.faces.append((slot, [tuple(q) for q in pts], [_uv(q, n) for q in pts], colors))


# --- Volúmenes fundidos -----------------------------------------------------------------------

def _capsules(bm, path, radii, ref, sides=10):
    """Tramos de tubo con una elipsoide en cada unión, todo cerrado."""
    path = [V(c) for c in path]
    for i, c in enumerate(path):
        d = (path[min(len(path) - 1, i + 1)] - path[max(0, i - 1)]).normalized()
        u, v = _frame(d, ref)
        w, h = _wh(radii[i])
        m = Matrix((u * w, v * h, d * min(w, h))).transposed().to_4x4()
        m.translation = c
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0, matrix=m)
    for i in range(len(path) - 1):
        a, b = path[i], path[i + 1]
        d = (b - a).normalized()
        u, v = _frame(d, ref)
        rings = []
        for c, r in ((a, radii[i]), (b, radii[i + 1])):
            w, h = _wh(r)
            rings.append([
                bm.verts.new(c + u * (w * math.cos(t)) + v * (h * math.sin(t)))
                for t in (2 * math.pi * n / sides for n in range(sides))
            ])
        for n in range(sides):
            m = (n + 1) % sides
            bm.faces.new((rings[0][n], rings[0][m], rings[1][m], rings[1][n]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[1])


def _ball(bm, centre, radii, axes=((1, 0, 0), (0, 1, 0), (0, 0, 1))):
    m = Matrix([V(a).normalized() * r for a, r in zip(axes, radii)]).transposed().to_4x4()
    m.translation = V(centre)
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0, matrix=m)


def _evaluated(obj):
    return bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))


def fused(build, voxel, tris, wrinkle=0.0, freq=14.0, floor=FLOOR, keep=None):
    """Funde lo que `build(bm)` añade. Devuelve (vértices, triángulos, normales, hueco)."""
    bm = bmesh.new()
    build(bm)
    mesh = bpy.data.meshes.new('tmp')
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new('tmp', mesh)
    bpy.context.scene.collection.objects.link(obj)
    remesh = obj.modifiers.new('r', 'REMESH')
    remesh.mode = 'VOXEL'
    remesh.voxel_size = voxel
    solid = _evaluated(obj)

    bm = bmesh.new()
    bm.from_mesh(solid)
    bm.normal_update()
    if wrinkle:
        moves = []
        for v in bm.verts:
            n1 = noise.noise(v.co * freq)
            n2 = noise.noise(v.co * freq * 2.3 + Vector((3.1, 7.7, 1.9)))
            moves.append(v.normal * (wrinkle * (n1 + 0.5 * n2)))
        for v, move in zip(bm.verts, moves):
            v.co += move
    if floor is not None:
        for v in bm.verts:
            v.co.y = max(v.co.y, floor)
    bm.to_mesh(solid)
    bm.free()

    obj.modifiers.clear()
    obj.data = solid
    total = sum(len(f.vertices) - 2 for f in solid.polygons)
    decimate = obj.modifiers.new('d', 'DECIMATE')
    decimate.ratio = min(1.0, tris / max(1, total))
    decimate.use_collapse_triangulate = True
    low = _evaluated(obj)

    verts = [v.co.copy() for v in low.vertices]
    faces = [list(f.vertices) for f in low.polygons]
    normals = [v.normal.copy() for v in low.vertices]
    bpy.data.objects.remove(obj)
    for m in (mesh, solid, low):
        bpy.data.meshes.remove(m)

    # Cuánto se hunde cada vértice respecto a sus vecinos (para oscurecer los pliegues)
    around = [Vector() for _ in verts]
    count = [0] * len(verts)
    for f in faces:
        for i, a in enumerate(f):
            b = f[(i + 1) % len(f)]
            around[a] += verts[b]
            around[b] += verts[a]
            count[a] += 1
            count[b] += 1
    hollow = [
        (around[i] / count[i] - verts[i]).dot(normals[i]) if count[i] else 0.0 for i in range(len(verts))
    ]
    if floor is not None:  # la cara de abajo no se ve nunca
        faces = [f for f in faces if not all(verts[i].y <= floor + 0.002 for i in f)]
    if keep:
        faces = [f for f in faces if keep(sum((verts[i] for i in f), Vector()) / len(f))]
    return verts, faces, normals, hollow


def skin(p, slot, mesh, paint=None, k=1.0):
    verts, faces, normals, hollow = mesh
    colors = [_shade(q, normals[i], paint, k, hollow[i]) for i, q in enumerate(verts)]
    for f in faces:
        a, b, c = (verts[i] for i in f[:3])
        n = (b - a).cross(c - a)
        n = n.normalized() if n.length > 1e-9 else Vector((0, 1, 0))
        p.faces.append((slot, [tuple(verts[i]) for i in f], [_uv(verts[i], n) for i in f], [colors[i] for i in f]))


def surface(mesh, origin, direction):
    """Primer punto y normal de la malla fundida en ese rayo (o `None`)."""
    tree = BVHTree.FromPolygons([tuple(v) for v in mesh[0]], mesh[1])
    hit, normal, _, _ = tree.ray_cast(V(origin), V(direction).normalized())
    return (hit, normal) if hit else None


# --- Tubos, parches y charcos -----------------------------------------------------------------

def loft(p, slot, path, radii, sides=5, ref=(0, 1, 0), paint=None, k=1.0, caps=(True, True), floor=FLOOR):
    path = [V(c) for c in path]
    rings = []
    for i, c in enumerate(path):
        d = (path[min(len(path) - 1, i + 1)] - path[max(0, i - 1)]).normalized()
        u, v = _frame(d, ref)
        w, h = _wh(radii[i])
        ring = []
        for n in range(sides):
            t = 2 * math.pi * (n + 0.5) / sides
            out = u * (w * math.cos(t)) + v * (h * math.sin(t))
            pt = c + out
            if floor is not None:
                pt.y = max(pt.y, floor - 0.006)
            ring.append((pt, out.normalized()))
        rings.append(ring)
    for low, high in zip(rings, rings[1:]):
        for n in range(sides):
            m = (n + 1) % sides
            quad = (low[n], low[m], high[m], high[n])
            for i, j, l in ((0, 1, 2), (0, 2, 3)):
                tri(p, slot, [quad[i][0], quad[j][0], quad[l][0]], paint, k, [quad[i][1], quad[j][1], quad[l][1]])
    if caps[0]:
        tri(p, slot, [r[0] for r in reversed(rings[0])], paint, k)
    if caps[1]:
        tri(p, slot, [r[0] for r in rings[-1]], paint, k)


def disc(p, slot, centre, normal, rx, ry, seed=1, sides=8, jag=0.0, k=1.0, lift=0.003, paint=None):
    """Parche irregular pegado a una superficie (ojos, boca, heridas)."""
    n = V(normal).normalized()
    u, v = _frame(n, (0, 1, 0))
    c = V(centre) + n * lift
    ring = []
    for i in range(sides):
        a = 2 * math.pi * i / sides
        r = 1 + jag * noise.noise(Vector((i * 1.7, seed * 3.3, 0.5)))
        ring.append(c + u * (math.cos(a) * rx * r) + v * (math.sin(a) * ry * r))
    for i in range(sides):
        a, b = ring[i], ring[(i + 1) % sides]
        face = [c, a, b]
        if (a - c).cross(b - c).dot(n) < 0:
            face = [c, b, a]
        tri(p, slot, face, paint, k)


def pool(p, cx, cz, rx, rz, seed=1, sides=24, y=0.01, zmin=0.02, k=1.0):
    """Charco: contorno irregular, más oscuro y espeso en el centro que en la orilla."""
    ring, inner = [], []
    for i in range(sides):
        a = 2 * math.pi * i / sides
        r = 1 + 0.3 * noise.noise(Vector((math.cos(a) * 2.1 + seed, math.sin(a) * 2.1, seed * 0.7)))
        r += 0.1 * noise.noise(Vector((i * 2.9, seed * 1.3, 0.3)))
        x, z = cx + math.cos(a) * rx * r, cz + math.sin(a) * rz * r
        ring.append(Vector((x, y, max(zmin, z))))
        inner.append(Vector((cx + math.cos(a) * rx * r * 0.6, y + 0.001, max(zmin, cz + math.sin(a) * rz * r * 0.6))))
    centre = Vector((cx, y + 0.0015, cz))
    edge, deep = (min(1.0, k),) * 3, (k * 0.45,) * 3

    def face(pts, colors):
        if (pts[1] - pts[0]).cross(pts[2] - pts[0]).y < 0:
            pts, colors = [pts[0], pts[2], pts[1]], [colors[0], colors[2], colors[1]]
        p.faces.append(('blood', [tuple(q) for q in pts], [(q.x, q.z) for q in pts], colors))

    for i in range(sides):
        j = (i + 1) % sides
        face([centre, inner[i], inner[j]], [deep, deep, deep])
        face([inner[i], ring[i], ring[j]], [deep, edge, edge])
        face([inner[i], ring[j], inner[j]], [deep, edge, deep])


def drops(p, cx, cz, spread, count, seed=1, size=0.01):
    for i in range(count):
        a = 6.283 * noise.noise(Vector((i * 1.31, seed, 0.2))) * 3
        d = spread * (0.6 + 0.6 * abs(noise.noise(Vector((i * 2.17, seed, 4.2)))) * 2)
        r = size * (0.45 + abs(noise.noise(Vector((i * 3.9, seed, 1.1)))) * 2)
        x, z = cx + math.cos(a) * d, max(0.04, cz + math.sin(a) * d * 0.7)
        pts = [(x + math.cos(t * math.pi / 3) * r, 0.011, z - math.sin(t * math.pi / 3) * r) for t in range(6)]
        p.faces.append(('blood', pts, [(q[0], q[2]) for q in pts], [(0.9,) * 3] * 6))


def entrails(p, path, radius=0.022, seed=1, paint=None):
    """Tripas: un tubo gordo que serpentea por `path` y hace bucles, con bultos."""
    pts, radii = [], []
    n = 0
    for a, b in zip(path, path[1:]):
        a, b = V(a), V(b)
        side = (b - a).cross(Vector((0, 1, 0)))
        side = side.normalized() if side.length > 1e-6 else Vector((1, 0, 0))
        along = (b - a).normalized()
        for i in range(4):
            wave = noise.noise(Vector((n * 0.47, seed * 1.9, 0.7))) * radius * 4.2
            back = noise.noise(Vector((n * 0.53, seed * 2.7, 3.1))) * radius * 2.4
            q = a.lerp(b, i / 4) + side * wave + along * back
            q.y = max(q.y + abs(back) * 0.4, radius * 0.75)
            pts.append(q)
            radii.append(radius * (1.05 + 0.3 * math.sin(n * 2.9 + seed)))
            n += 1
    pts.append(V(path[-1]))
    radii.append(radius * 0.6)
    loft(p, 'viscera', pts, radii, sides=5, paint=paint, floor=0.014)


def torn(p, centre, out, radius, seed=1, bone=0.022, length=0.11, slot='flesh'):
    """El final arrancado de algo: colgajos, carne, grasa y el hueso astillado."""
    out = V(out).normalized()
    u, v = _frame(out, (0, 1, 0))
    c = V(centre)
    disc(p, 'gore', c, out, radius * 0.92, radius * 0.92, seed=seed, sides=10, jag=0.25, lift=0.004)
    disc(p, 'soak', c, out, radius * 0.5, radius * 0.45, seed=seed + 1, sides=8, jag=0.6, lift=0.007)
    for i in range(9):
        a = 2 * math.pi * i / 9
        b = a + 0.55
        hang = 0.55 + abs(noise.noise(Vector((i * 1.9, seed, 0.4)))) * 2.4
        root0 = c + u * (math.cos(a) * radius) + v * (math.sin(a) * radius)
        root1 = c + u * (math.cos(b) * radius) + v * (math.sin(b) * radius)
        tip = c + u * (math.cos(a + 0.3) * radius * 1.15) + v * (math.sin(a + 0.3) * radius * 1.15)
        tip += out * (radius * hang)
        tip.y = max(FLOOR, tip.y - radius * 0.5 * hang)
        inner = slot if i % 3 == 0 else 'gore'
        tri(p, inner, [root0, root1, tip], k=0.95)
        tri(p, inner, [root1, root0, tip], k=0.7)
    if bone:
        tip = c + out * length
        tip.y = max(tip.y - 0.012, bone)
        loft(p, 'bonew', [c, c.lerp(tip, 0.7), tip], [bone, bone * 0.82, bone * 0.55], sides=5, k=0.95,
             paint=Paint().add(c, radius * 1.1), caps=(False, True))
        for i, a in enumerate((0.7, 2.9, 4.8)):
            base = tip + u * (math.cos(a) * bone * 0.3) + v * (math.sin(a) * bone * 0.3)
            point = base + out * (0.025 + i * 0.012) + u * (math.cos(a) * bone * 0.5)
            point.y = max(FLOOR, point.y)
            loft(p, 'bonew', [base, point], [bone * 0.3, 0.001], sides=3, caps=(False, False))


# --- Piezas del cuerpo ------------------------------------------------------------------------

def hand(p, wrist, forward, palm, curl=0.4, spread=1.0, slot='flesh', paint=None, k=1.0):
    """`forward`: hacia dónde van los dedos; `palm`: hacia dónde mira la palma."""
    w = V(wrist)
    d = V(forward).normalized()
    n = V(palm)
    n = (n - d * n.dot(d)).normalized()
    side = d.cross(n).normalized()
    knuckle = w + d * 0.08
    loft(p, slot, [w, w + d * 0.035, knuckle], [(0.03, 0.019), (0.043, 0.018), (0.044, 0.013)], sides=6, ref=n,
         paint=paint, k=k)
    bends = curl if isinstance(curl, tuple) else (curl,) * 4
    for i, (off, length) in enumerate(((-0.031, 0.072), (-0.01, 0.086), (0.011, 0.081), (0.031, 0.062))):
        c = bends[i]
        fan = side * (off * 0.45 * spread)
        base = knuckle + side * off
        a1, a2, a3 = c * 0.55, c * 1.45, c * 2.1
        j1 = base + (d * math.cos(a1) + n * math.sin(a1)) * (length * 0.44) + fan * 0.5
        j2 = j1 + (d * math.cos(a2) + n * math.sin(a2)) * (length * 0.32) + fan * 0.3
        tip = j2 + (d * math.cos(a3) + n * math.sin(a3)) * (length * 0.26) + fan * 0.2
        loft(p, slot, [base, j1, j2, tip], [0.0112, 0.0102, 0.0088, 0.0052], sides=4, ref=n, paint=paint, k=k,
             caps=(False, True))
    root = w + d * 0.022 - side * 0.03
    mid = root + (d * 0.55 - side * 0.75 + n * 0.25).normalized() * 0.042
    tip = mid + (d * 0.9 - side * 0.3 + n * 0.35).normalized() * 0.034
    loft(p, slot, [root, mid, tip], [0.017, 0.012, 0.0065], sides=4, ref=n, paint=paint, k=k, caps=(False, True))


def shoe(p, ankle, toe, paint=None, tris=96, down=(0, -1, 0)):
    a, t = V(ankle), V(toe)
    d = t - a
    mid = a + d * 0.45

    def build(bm):
        _capsules(bm, [a - d * 0.12, mid, t - d * 0.08], [(0.05, 0.052), (0.053, 0.042), (0.047, 0.03)], (0, 1, 0))

    skin(p, 'shoe', fused(build, 0.012, tris), paint)
    s = V(down).normalized() * 0.03
    loft(p, 'black', [a - d * 0.1 + s, mid + s, t - d * 0.02 + s * 0.6], [(0.048, 0.012), (0.055, 0.012), (0.042, 0.01)],
         sides=4)


def bare_foot(p, ankle, toe, paint=None, tag=False):
    a, t = V(ankle), V(toe)
    d = (t - a).normalized()
    side = d.cross(Vector((0, 0, 1))).normalized()
    if side.length < 0.5:
        side = Vector((1, 0, 0))
    ball = a.lerp(t, 0.82)
    loft(p, 'flesh', [a, a.lerp(t, 0.4), ball], [(0.038, 0.036), (0.042, 0.032), (0.052, 0.022)], sides=6,
         ref=(0, 1, 0), paint=paint)
    for i in range(5):
        off = side * ((i - 2) * 0.02)
        base = ball + off
        tip = base + d * (0.05 - abs(i - 1) * 0.008)
        loft(p, 'flesh', [base, tip], [0.012 - i * 0.001, 0.007], sides=4, paint=paint, caps=(False, True))
    if tag:  # etiqueta del depósito colgando del dedo gordo
        knot = ball - side * 0.042
        end = knot + Vector((-0.02, -0.075, 0.05))
        end.y = max(FLOOR, end.y)
        loft(p, 'black', [knot, end], [0.0025, 0.0025], sides=3, caps=(False, False))
        x = Vector((0.055, 0, 0.012))
        z = Vector((-0.008, -0.004, 0.034))
        corners = [end - x / 2, end + x / 2, end + x / 2 + z, end - x / 2 + z]
        for c in corners:
            c.y = max(FLOOR, c.y)
        for face in ([corners[0], corners[3], corners[2]], [corners[0], corners[2], corners[1]]):
            tri(p, 'paper', face)
            tri(p, 'paper', list(reversed(face)))


def head(p, centre, up, forward, hair=True, paint=None, mouth=1.0, tris=300, blood_from_mouth=True):
    """Cabeza con cuencas hundidas, boca abierta con dientes y pelo apelmazado."""
    c = V(centre)
    u = V(up).normalized()
    f = V(forward)
    f = (f - u * f.dot(u)).normalized()
    s = u.cross(f).normalized()

    def at(x, y, z):
        return c + s * x + u * y + f * z

    def build(bm):
        _ball(bm, at(0, 0.022, -0.012), (0.075, 0.084, 0.092), (s, u, f))
        _capsules(bm, [at(0, 0.012, 0.028), at(0, -0.045, 0.032)], [(0.062, 0.052), (0.05, 0.046)], f)
        _capsules(bm, [at(-0.046, -0.042, 0.004), at(0, -0.083 - 0.012 * mouth, 0.058), at(0.046, -0.042, 0.004)],
                  [0.019, 0.022, 0.019], f, sides=8)
        _capsules(bm, [at(-0.042, 0.026, 0.066), at(0.042, 0.026, 0.066)], [0.017, 0.017], f, sides=8)
        _capsules(bm, [at(0, 0.014, 0.08), at(0, -0.022, 0.1)], [0.009, 0.014], f, sides=8)
        for side in (-1, 1):
            _ball(bm, at(side * 0.076, -0.006, -0.012), (0.011, 0.028, 0.017), (s, u, f))

    mesh = fused(build, 0.0085, tris, floor=FLOOR)
    face_paint = Paint(*(paint.spots if paint else []))
    eyes = []
    for side in (-1, 1):
        hit = surface(mesh, at(side * 0.031, 0.001, 0.4), -f)
        if hit:
            eyes.append((side, hit))
            face_paint.add(hit[0], 0.036, DARK)
    face_paint.add(at(0, -0.02, 0.1), 0.022, (0.78, 0.66, 0.66))
    skin(p, 'flesh', mesh, face_paint)

    def patch(slot, x, y, rx, ry, lift, seed, k=1.0, jag=0.2, sides=8):
        hit = surface(mesh, at(x, y, 0.4), -f)
        if hit:
            disc(p, slot, hit[0], (hit[1] + f * 1.5), rx, ry, seed=seed, sides=sides, jag=jag, lift=lift, k=k)
        return hit

    for side, hit in eyes:
        n = hit[1] + f * 1.5
        disc(p, 'black', hit[0], n, 0.017, 0.012, seed=2 + side, lift=0.005)
        if side > 0:  # un ojo entreabierto, sin brillo
            disc(p, 'bonew', hit[0] + u * 0.001, n, 0.008, 0.0038, seed=7, sides=6, lift=0.009, k=0.85)
            disc(p, 'black', hit[0] + u * 0.001 + s * 0.002, n, 0.0032, 0.0032, seed=8, sides=5, lift=0.012)
    hit = patch('black', 0.002, -0.048 - 0.006 * mouth, 0.021, 0.008 + 0.014 * mouth, 0.006, 11)
    if hit:
        n = (hit[1] + f * 1.5).normalized()
        for i in range(5):  # dientes de arriba
            x = (i - 2) * 0.0068
            top = hit[0] + s * x + u * (0.006 + 0.012 * mouth) + n * 0.01
            tri(p, 'bonew', [top - s * 0.003, top + s * 0.003, top - u * (0.008 + (i % 2) * 0.003)], k=0.9)
            tri(p, 'bonew', [top + s * 0.003, top - s * 0.003, top - u * (0.008 + (i % 2) * 0.003)], k=0.9)
        if blood_from_mouth:
            start = hit[0] + s * 0.016 + n * 0.007
            end = at(0.034, -0.088, 0.062)
            loft(p, 'blood', [start, start.lerp(end, 0.5) + f * 0.012, end], [0.0055, 0.0045, 0.0028], sides=3,
                 caps=(False, True))
    if hair:
        def cap(bm):
            _ball(bm, at(0, 0.036, -0.02), (0.083, 0.082, 0.1), (s, u, f))
            _ball(bm, at(0, -0.008, -0.052), (0.078, 0.07, 0.058), (s, u, f))

        def behind_face(q):
            local = q - c
            return not (local.dot(f) > 0.028 and local.dot(u) < 0.064)

        skin(p, 'hair', fused(cap, 0.01, 110, wrinkle=0.009, freq=30, keep=behind_face), paint, k=1.2)
        for i, (x, drop) in enumerate(((-0.05, 0.08), (-0.022, 0.045), (0.035, 0.065), (0.058, 0.1))):
            top = at(x, 0.098 - abs(x) * 0.25, 0.035)
            mid = at(x * 1.15, 0.062, 0.094)
            low = at(x * 1.3, 0.062 - drop, 0.1)
            low.y = max(FLOOR, low.y)
            loft(p, 'hair', [top, mid, low], [(0.008, 0.003), (0.006, 0.002), (0.001, 0.001)], sides=3, ref=f, k=1.2,
                 caps=(False, False))
    return mesh


def neck(p, a, b, paint=None):
    loft(p, 'flesh', [a, V(a).lerp(V(b), 0.55), b], [0.052, 0.045, 0.047], sides=7, ref=(0, 0, 1), paint=paint,
         caps=(False, False))


def collar(p, at, up, forward, paint=None):
    """Las solapas del cuello de la chaqueta."""
    c, u = V(at), V(up).normalized()
    f = V(forward).normalized()
    s = u.cross(f).normalized()
    for side in (-1, 1):
        a = c + s * (side * 0.05) + u * 0.028 + f * 0.035
        b = c + s * (side * 0.018) - u * 0.07 + f * 0.082
        d = c + s * (side * 0.092) - u * 0.028 + f * 0.052
        for face in ([a, b, d], [a, d, b]):
            tri(p, 'cloth2', face, paint, k=1.25)


def limb_paths(bm, ref, *limbs):
    for path, radii in limbs:
        _capsules(bm, path, radii, ref, sides=9)


ARM = [(0.078, 0.07), 0.052, 0.038]
LEG = [0.096, 0.064, 0.044]


# --- Los cuerpos ------------------------------------------------------------------------------

def body_sitting(Piece):
    """Alguien sentado contra la pared, abierto en canal y con la cabeza caída."""
    p = Piece('body_sitting', floor=None)
    pool(p, 0.02, 0.44, 0.46, 0.34, seed=3)
    drops(p, 0.1, 0.5, 0.55, 12, seed=4)
    pelvis, waist, chest, top = (0, 0.13, 0.27), (0.0, 0.28, 0.19), (0.02, 0.49, 0.16), (0.04, 0.63, 0.17)
    ls, rs = (-0.14, 0.62, 0.17), (0.22, 0.6, 0.17)
    le, lw = (-0.29, 0.35, 0.21), (-0.37, 0.07, 0.4)
    re, rw = (0.31, 0.35, 0.25), (0.15, 0.27, 0.39)
    wound = Paint().line([(0.13, 0.74, 0.28), (0.07, 0.62, 0.27), (0.04, 0.48, 0.28), (0.02, 0.33, 0.29)], 0.065)
    wound.add((0.02, 0.28, 0.28), 0.14).add((0.04, 0.4, 0.27), 0.09, OLD)
    wound.add(rw, 0.11).add(lw, 0.09, OLD).add((-0.1, 0.55, 0.24), 0.07, OLD)

    def jacket(bm):
        _capsules(bm, [(0, 0.2, 0.22), waist, chest, top], [(0.15, 0.1), (0.135, 0.09), (0.185, 0.115), (0.175, 0.08)],
                  (0, 0, 1), sides=12)
        limb_paths(bm, (0, 0, 1), ([top, ls, le, lw], [0.085] + ARM), ([top, rs, re, rw], [0.085] + ARM))

    cloth = fused(jacket, 0.015, 260, wrinkle=0.011, freq=15)
    skin(p, 'cloth', cloth, wound)

    lk, la = (-0.21, 0.39, 0.6), (-0.25, 0.075, 0.9)
    rk, ra = (0.22, 0.1, 0.72), (0.34, 0.066, 1.1)

    def trousers(bm):
        _ball(bm, pelvis, (0.17, 0.11, 0.12))
        limb_paths(bm, (0, 0, 1), ([(-0.09, 0.13, 0.3), lk, la], LEG), ([(0.1, 0.12, 0.3), rk, ra], LEG))

    legs = Paint().add((0.02, 0.17, 0.38), 0.19).add((0.1, 0.1, 0.55), 0.11, OLD).add(lk, 0.06, GRIME)
    skin(p, 'cloth2', fused(trousers, 0.014, 250, wrinkle=0.008, freq=18), legs)

    collar(p, (0.045, 0.64, 0.2), (0.25, 1, 0), (0.1, 0.1, 1), wound)
    neck(p, (0.04, 0.63, 0.18), (0.11, 0.75, 0.21), Paint().add((0.1, 0.71, 0.25), 0.045))
    head(p, (0.14, 0.8, 0.23), (0.55, 0.82, 0.1), (0.05, -0.3, 0.95), mouth=1.0,
         paint=Paint().add((0.2, 0.83, 0.3), 0.035, OLD))
    # Un brazo cae al suelo, palma arriba; la otra mano intenta sujetar lo que se sale
    hand(p, lw, (-0.15, -0.14, 0.98), (0.2, 1, 0), curl=(0.35, 0.5, 0.6, 0.7), paint=Paint().add(lw, 0.07))
    hand(p, rw, (-0.95, -0.15, 0.05), (0, 0, -1), curl=(0.2, 0.35, 0.5, 0.65), spread=1.5,
         paint=Paint().add((0.06, 0.26, 0.4), 0.11))
    hit = surface(cloth, (0.0, 0.3, 1.0), (0, 0, -1))
    if hit:
        disc(p, 'gore', hit[0], (0, 0, 1), 0.085, 0.07, seed=21, sides=11, jag=0.7, lift=0.006)
        disc(p, 'soak', hit[0], (0, 0, 1), 0.052, 0.038, seed=22, sides=9, jag=0.8, lift=0.01)
        z = hit[0].z
        entrails(p, [(-0.02, 0.3, z - 0.01), (0.04, 0.23, z + 0.06), (-0.04, 0.2, 0.42), (0.07, 0.15, 0.47),
                     (-0.02, 0.05, 0.55), (0.14, 0.035, 0.62), (0.0, 0.035, 0.7)], radius=0.023, seed=2,
                 paint=Paint().add((0.0, 0.25, 0.35), 0.12, (0.7, 0.35, 0.35)))
    # Le falta un zapato: el pie en calcetín y el zapato tirado al lado
    shoe(p, ra, (0.42, 0.17, 1.19), down=(0, -0.6, 0.8))
    loft(p, 'sheet', [la, (-0.3, 0.05, 0.98), (-0.34, 0.045, 1.07)], [(0.046, 0.044), (0.044, 0.034), (0.048, 0.026)],
         sides=6, paint=Paint().add(la, 0.06, GRIME).add((-0.34, 0.03, 1.08), 0.05, OLD))
    shoe(p, (-0.52, 0.05, 0.82), (-0.46, 0.045, 0.98), Paint().add((-0.5, 0.06, 0.86), 0.08, GRIME))
    return p


def body_prone(Piece):
    """Boca abajo a lo largo de la pared, con la espalda abierta y la cara vuelta hacia fuera."""
    p = Piece('body_prone', floor=None)
    pool(p, 0.55, 0.42, 0.4, 0.31, seed=7)
    pool(p, 0.02, 0.5, 0.2, 0.2, seed=9, sides=14, y=0.009)
    drops(p, 0.4, 0.45, 0.6, 10, seed=8)
    pelvis, waist, chest, top = (-0.04, 0.1, 0.4), (0.15, 0.1, 0.4), (0.4, 0.12, 0.4), (0.55, 0.1, 0.4)
    fs, bs = (0.53, 0.09, 0.56), (0.53, 0.09, 0.24)
    fe, fw = (0.73, 0.055, 0.69), (0.92, 0.048, 0.61)
    be, bw = (0.27, 0.06, 0.13), (0.04, 0.05, 0.14)
    wound = Paint().add((0.3, 0.23, 0.42), 0.21).add((0.55, 0.14, 0.4), 0.09).add((0.1, 0.18, 0.36), 0.08, OLD)
    wound.add(fw, 0.08).add((0.5, 0.05, 0.55), 0.16, OLD)

    def jacket(bm):
        _capsules(bm, [(0.02, 0.1, 0.4), waist, chest, top], [(0.155, 0.1), (0.13, 0.085), (0.19, 0.11), (0.175, 0.078)],
                  (0, 1, 0), sides=12)
        limb_paths(bm, (0, 1, 0), ([top, fs, fe, fw], [0.085] + ARM), ([top, bs, be, bw], [0.085] + ARM))

    cloth = fused(jacket, 0.015, 335, wrinkle=0.01, freq=15)
    skin(p, 'cloth', cloth, wound)

    lk, la = (-0.45, 0.085, 0.25), (-0.83, 0.065, 0.2)
    rk, ra = (-0.43, 0.085, 0.59), (-0.77, 0.07, 0.56)

    def trousers(bm):
        _ball(bm, pelvis, (0.12, 0.11, 0.17))
        limb_paths(bm, (0, 1, 0), ([(-0.05, 0.1, 0.32), lk, la], LEG), ([(-0.05, 0.1, 0.48), rk, ra], LEG))

    legs = Paint().add((0.02, 0.18, 0.4), 0.17, OLD).add(rk, 0.07, GRIME).add(la, 0.06, GRIME)
    skin(p, 'cloth2', fused(trousers, 0.014, 250, wrinkle=0.008, freq=18), legs)

    neck(p, (0.55, 0.095, 0.4), (0.68, 0.085, 0.415), Paint().add((0.62, 0.1, 0.45), 0.06))
    head(p, (0.75, 0.094, 0.43), (1, 0.02, -0.12), (0.05, -0.12, 0.99), mouth=0.7,
         paint=Paint().add((0.76, 0.03, 0.5), 0.07).add((0.82, 0.12, 0.42), 0.05, OLD))
    hand(p, fw, (0.98, -0.03, -0.2), (0, -1, 0), curl=(0.45, 0.65, 0.75, 0.7), spread=1.7, paint=Paint().add(fw, 0.06))
    hand(p, bw, (-1, -0.02, 0.12), (0, 1, 0), curl=(0.3, 0.45, 0.55, 0.65), paint=Paint().add(bw, 0.05, OLD))
    # La espalda abierta: la columna a la vista y las costillas rotas
    hit = surface(cloth, (0.31, 1.0, 0.4), (0, -1, 0))
    if hit:
        c = hit[0]
        disc(p, 'gore', c, (0, 1, 0), 0.085, 0.125, seed=31, sides=13, jag=0.55, lift=0.006)
        disc(p, 'soak', c, (0, 1, 0), 0.05, 0.085, seed=32, sides=11, jag=0.7, lift=0.009)
        for i in range(5):
            x = c.x - 0.085 + i * 0.043
            loft(p, 'bonew', [(x - 0.012, c.y + 0.012, c.z), (x + 0.014, c.y + 0.02, c.z)], [0.017, 0.014], sides=5,
                 paint=Paint().add((x, c.y, c.z), 0.03, OLD))
        for x, side, rise in ((-0.05, 1, 0.075), (-0.005, -1, 0.06), (0.045, 1, 0.052), (0.05, -1, 0.085)):
            a = (c.x + x, c.y + 0.012, c.z + side * 0.02)
            b = (c.x + x + 0.008, c.y + 0.045, c.z + side * 0.075)
            d = (c.x + x + 0.018, c.y + rise, c.z + side * 0.105)
            loft(p, 'bonew', [a, b, d], [0.011, 0.009, 0.002], sides=4, paint=Paint().add(a, 0.05))
        for side in (-1, 1):  # la tela desgarrada, levantada a los lados
            for i in range(3):
                x = c.x - 0.09 + i * 0.075
                root0 = Vector((x, c.y - 0.004, c.z + side * 0.115))
                root1 = Vector((x + 0.065, c.y - 0.004, c.z + side * 0.11))
                tip = Vector((x + 0.02 + i * 0.012, c.y + 0.045 - i * 0.008, c.z + side * 0.175))
                tri(p, 'cloth', [root0, root1, tip], wound)
                tri(p, 'cloth', [root1, root0, tip], wound, k=0.6)
    for ankle, toe, down in ((la, (-0.96, 0.038, 0.13), (0, 0.4, -1)), (ra, (-0.89, 0.038, 0.66), (0, 0.4, 1))):
        shoe(p, ankle, toe, Paint().add(toe, 0.07, GRIME), down=down)
    return p


def body_curled(Piece):
    """Encogido de lado, tapándose la cara con las manos."""
    p = Piece('body_curled', floor=None)
    pool(p, 0.3, 0.45, 0.42, 0.3, seed=13)
    drops(p, 0.1, 0.55, 0.5, 9, seed=14)
    pelvis, waist, chest, top = (-0.24, 0.16, 0.3), (-0.08, 0.16, 0.27), (0.15, 0.18, 0.3), (0.3, 0.17, 0.35)
    us, ds = (0.3, 0.28, 0.36), (0.3, 0.08, 0.38)
    ue, uw = (0.24, 0.16, 0.62), (0.43, 0.15, 0.56)
    de, dw = (0.12, 0.055, 0.6), (0.38, 0.05, 0.62)
    wound = Paint().add((0.02, 0.18, 0.38), 0.16).add((0.3, 0.1, 0.45), 0.12, OLD).add(uw, 0.08)

    def jacket(bm):
        _capsules(bm, [(-0.18, 0.16, 0.29), waist, chest, top],
                  [(0.15, 0.1), (0.135, 0.09), (0.175, 0.11), (0.165, 0.08)], (0, 0, 1), sides=12)
        limb_paths(bm, (0, 0, 1), ([top, us, ue, uw], [0.085] + ARM), ([top, ds, de, dw], [0.085] + ARM))

    skin(p, 'cloth', fused(jacket, 0.015, 440, wrinkle=0.012, freq=15), wound)

    ak, aa = (0.02, 0.2, 0.63), (-0.42, 0.14, 0.62)
    bk, ba = (0.1, 0.07, 0.64), (-0.34, 0.06, 0.68)

    def trousers(bm):
        _ball(bm, pelvis, (0.12, 0.15, 0.11))
        limb_paths(bm, (0, 0, 1), ([(-0.25, 0.2, 0.34), ak, aa], LEG), ([(-0.25, 0.1, 0.34), bk, ba], LEG))

    skin(p, 'cloth2', fused(trousers, 0.014, 280, wrinkle=0.009, freq=18), Paint().add((-0.1, 0.12, 0.42), 0.14, OLD))
    neck(p, (0.3, 0.17, 0.37), (0.4, 0.13, 0.42))
    head(p, (0.47, 0.11, 0.44), (0.83, -0.02, 0.55), (-0.45, 0.14, 0.88), mouth=0.6,
         paint=Paint().add((0.5, 0.04, 0.5), 0.06))
    hand(p, uw, (0.75, 0.0, -0.45), (0, -0.2, -1), curl=(0.45, 0.55, 0.65, 0.75), spread=1.4,
         paint=Paint().add((0.46, 0.15, 0.55), 0.05))
    hand(p, dw, (0.98, 0.1, -0.15), (0, 1, -0.2), curl=(0.4, 0.55, 0.6, 0.7), paint=Paint().add(dw, 0.05, OLD))
    shoe(p, aa, (-0.54, 0.11, 0.66), Paint().add(aa, 0.08, GRIME), down=(0, -0.4, 1))
    bare_foot(p, ba, (-0.48, 0.05, 0.72), Paint().add((-0.44, 0.03, 0.72), 0.08, LIVID))
    return p


def body_torso(Piece):
    """Medio cuerpo que se arrastró hasta aquí."""
    p = Piece('body_torso', floor=None)
    pool(p, -0.02, 0.42, 0.32, 0.29, seed=17)
    pool(p, -0.45, 0.43, 0.42, 0.11, seed=18, sides=16, y=0.008, k=0.8)
    pool(p, -0.8, 0.46, 0.17, 0.08, seed=19, sides=12, y=0.009, k=0.8)
    drops(p, -0.3, 0.42, 0.55, 14, seed=20)
    waist, mid, chest, top = (0.04, 0.09, 0.4), (0.18, 0.11, 0.4), (0.34, 0.14, 0.4), (0.47, 0.16, 0.4)
    fs, bs = (0.46, 0.14, 0.56), (0.46, 0.14, 0.24)
    fe, fw = (0.62, 0.05, 0.7), (0.82, 0.048, 0.62)
    be, bw = (0.64, 0.05, 0.15), (0.86, 0.046, 0.22)
    wound = Paint().add((0.02, 0.1, 0.4), 0.19).add((0.45, 0.06, 0.4), 0.14, OLD).add(fw, 0.08).add((0.2, 0.2, 0.3), 0.07)

    def jacket(bm):
        _capsules(bm, [waist, mid, chest, top], [(0.13, 0.08), (0.135, 0.088), (0.19, 0.115), (0.17, 0.08)],
                  (0, 1, 0), sides=12)
        limb_paths(bm, (0, 1, 0), ([top, fs, fe, fw], [0.085] + ARM), ([top, bs, be, bw], [0.085] + ARM))

    skin(p, 'cloth', fused(jacket, 0.015, 380, wrinkle=0.012, freq=15), wound)
    torn(p, (0.0, 0.09, 0.4), (-1, -0.05, 0.02), 0.085, seed=5, bone=0.026, length=0.14, slot='cloth')
    entrails(p, [(0.0, 0.08, 0.37), (-0.14, 0.05, 0.3), (-0.26, 0.035, 0.45), (-0.4, 0.03, 0.34), (-0.52, 0.03, 0.46),
                 (-0.66, 0.03, 0.42)], radius=0.022, seed=5, paint=Paint().add((-0.3, 0.03, 0.4), 0.2, (0.72, 0.4, 0.4)))
    entrails(p, [(0.0, 0.07, 0.46), (-0.1, 0.035, 0.56), (-0.2, 0.03, 0.5), (-0.3, 0.03, 0.58)], radius=0.018, seed=9)
    collar(p, (0.53, 0.19, 0.42), (1, 0.25, 0), (0.0, 0.3, 1), wound)
    neck(p, (0.47, 0.16, 0.4), (0.6, 0.17, 0.42))
    # La cabeza, todavía levantada: mira a quien llega
    head(p, (0.67, 0.18, 0.43), (0.55, 0.83, -0.05), (0.35, -0.05, 0.93), mouth=1.0,
         paint=Paint().add((0.7, 0.1, 0.5), 0.05))
    hand(p, fw, (0.97, -0.05, -0.2), (0, -1, 0), curl=(0.55, 0.7, 0.8, 0.75), spread=1.8, paint=Paint().add(fw, 0.07))
    hand(p, bw, (0.98, -0.04, 0.2), (0, -1, 0), curl=(0.5, 0.75, 0.7, 0.8), spread=1.7, paint=Paint().add(bw, 0.07, OLD))
    return p


def body_covered(Piece):
    """Un cuerpo bajo una sábana que ha empapado; asoman los pies descalzos y una mano."""
    p = Piece('body_covered', floor=None)
    pool(p, 0.55, 0.45, 0.42, 0.33, seed=23)
    drops(p, 0.3, 0.5, 0.6, 8, seed=24)
    # Elipsoides del cuerpo boca arriba: (x, y, z, rx, ry, rz)
    body = (
        (0.74, 0.1, 0.45, 0.11, 0.115, 0.095), (0.77, 0.15, 0.45, 0.028, 0.085, 0.022),  # cabeza y nariz
        (0.59, 0.07, 0.45, 0.09, 0.08, 0.09), (0.4, 0.1, 0.45, 0.2, 0.15, 0.2), (0.14, 0.08, 0.45, 0.17, 0.11, 0.16),
        (-0.06, 0.08, 0.45, 0.14, 0.13, 0.19), (-0.26, 0.07, 0.36, 0.2, 0.1, 0.09), (-0.26, 0.07, 0.55, 0.2, 0.1, 0.09),
        (-0.43, 0.08, 0.35, 0.09, 0.11, 0.08), (-0.43, 0.08, 0.56, 0.09, 0.11, 0.08), (-0.58, 0.05, 0.35, 0.16, 0.07, 0.07),
        (-0.58, 0.05, 0.56, 0.16, 0.07, 0.07), (0.3, 0.06, 0.25, 0.22, 0.07, 0.07), (0.3, 0.06, 0.65, 0.22, 0.07, 0.07),
    )
    x0, x1, z0, z1, nx, nz = -0.68, 0.93, 0.13, 0.77, 31, 13

    def top(x, z):
        best = 0.0
        for cx, cy, cz, rx, ry, rz in body:
            q = 1 - ((x - cx) / rx) ** 2 - ((z - cz) / rz) ** 2
            if q > 0:
                best = max(best, cy + ry * math.sqrt(q))
        return best

    xs = [x0 + (x1 - x0) * i / (nx - 1) for i in range(nx)]
    zs = [z0 + (z1 - z0) * j / (nz - 1) for j in range(nz)]
    raw = [[top(x, z) for z in zs] for x in xs]
    h = []
    for i, x in enumerate(xs):  # la tela no baja en vertical: queda tensa entre bulto y bulto
        row = []
        for j, z in enumerate(zs):
            best = raw[i][j]
            for a in range(max(0, i - 3), min(nx, i + 4)):
                for b in range(max(0, j - 3), min(nz, j + 4)):
                    best = max(best, raw[a][b] - 1.55 * math.hypot(xs[a] - x, zs[b] - z))
            row.append(best)
        h.append(row)

    def point(i, j):
        x, z = xs[i], zs[j]
        fold = noise.noise(Vector((x * 9, z * 16, 0.3))) + 0.5 * noise.noise(Vector((x * 23, z * 31, 2.0)))
        y = h[i][j] + 0.022 * fold * min(1.0, h[i][j] * 12)
        ragged = noise.noise(Vector((x * 13, z * 13, 5.0))) * 0.035
        edge = j in (0, nz - 1) or i in (0, nx - 1)
        return Vector((x + (ragged if edge else 0), max(0.016, y), z + (ragged if edge else 0) + fold * 0.008))

    grid = [[point(i, j) for j in range(nz)] for i in range(nx)]
    normals, hollow = [], []
    for i in range(nx):
        nrow, hrow = [], []
        for j in range(nz):
            a, b = grid[max(0, i - 1)][j], grid[min(nx - 1, i + 1)][j]
            c, d = grid[i][max(0, j - 1)], grid[i][min(nz - 1, j + 1)]
            nrow.append((d - c).cross(b - a).normalized())
            hrow.append((a.y + b.y + c.y + d.y) / 4 - grid[i][j].y)
        normals.append(nrow)
        hollow.append(hrow)
    blood = Paint().add((0.78, 0.2, 0.47), 0.12).add((0.36, 0.23, 0.49), 0.15).add((0.25, 0.14, 0.62), 0.09)
    blood.line([(0.4, 0.2, 0.55), (0.46, 0.08, 0.7), (0.52, 0.02, 0.76)], 0.055)
    blood.add((0.7, 0.02, 0.62), 0.16, OLD).add((-0.3, 0.1, 0.4), 0.07, OLD).add((0.83, 0.1, 0.38), 0.06)
    for x, z in ((0.77, 0.415), (0.77, 0.485)):  # la sábana pegada a las cuencas
        blood.add((x, 0.22, z), 0.028, DARK)
    colors = [[_shade(grid[i][j], normals[i][j], blood, 1.0, hollow[i][j] * 0.6) for j in range(nz)] for i in range(nx)]
    for i in range(nx - 1):
        for j in range(nz - 1):
            corners = ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))
            if max(h[a][b] for a, b in corners) <= 0.0:
                continue  # fuera de la sábana: el suelo
            for f in ((0, 1, 2), (0, 2, 3)):
                pts = [grid[corners[t][0]][corners[t][1]] for t in f]
                p.faces.append(('sheet', [tuple(q) for q in pts], [(q.x * 3, q.z * 3) for q in pts],
                                [colors[corners[t][0]][corners[t][1]] for t in f]))
    cold = Paint().add((-0.82, 0.02, 0.45), 0.2, LIVID)
    bare_foot(p, (-0.64, 0.06, 0.355), (-0.79, 0.13, 0.31), cold, tag=True)
    bare_foot(p, (-0.64, 0.06, 0.555), (-0.8, 0.11, 0.62), cold)
    loft(p, 'flesh', [(0.14, 0.07, 0.6), (0.17, 0.045, 0.69), (0.19, 0.036, 0.75)], [0.045, 0.033, 0.028], sides=6,
         paint=Paint().add((0.19, 0.04, 0.76), 0.08, LIVID))
    hand(p, (0.19, 0.036, 0.75), (0.25, -0.06, 0.97), (0, 1, 0), curl=(0.25, 0.4, 0.55, 0.65),
         paint=Paint().add((0.22, 0.03, 0.83), 0.06).add((0.19, 0.04, 0.76), 0.05, LIVID))
    return p


def severed_arm(Piece):
    """Un brazo arrancado, con su charco."""
    p = Piece('severed_arm', floor=None)
    pool(p, -0.24, 0.02, 0.17, 0.14, seed=41, sides=16, zmin=-1)
    pool(p, -0.04, 0.0, 0.15, 0.055, seed=42, sides=12, y=0.009, zmin=-1)
    drops(p, -0.25, 0.3, 0.2, 9, seed=43)

    def sleeve(bm):
        _capsules(bm, [(-0.22, 0.066, 0.0), (-0.02, 0.055, 0.045), (0.11, 0.048, 0.02)],
                  [0.064, 0.052, 0.044], (0, 1, 0))

    skin(p, 'cloth', fused(sleeve, 0.011, 220, wrinkle=0.008, freq=22),
         Paint().add((-0.22, 0.07, 0.0), 0.13).add((0.0, 0.08, 0.05), 0.05, OLD))
    torn(p, (-0.255, 0.066, -0.002), (-1, 0, -0.08), 0.058, seed=2, bone=0.017, length=0.11, slot='cloth')
    loft(p, 'flesh', [(0.09, 0.047, 0.022), (0.17, 0.043, -0.002), (0.27, 0.036, -0.032)], [0.038, 0.035, 0.026],
         sides=7, paint=Paint().add((0.15, 0.06, 0.0), 0.05).add((0.27, 0.02, -0.03), 0.05, LIVID))
    hand(p, (0.27, 0.036, -0.032), (1, -0.02, -0.34), (0, 1, 0), curl=(0.2, 0.45, 0.7, 0.85), spread=1.3,
         paint=Paint().add((0.34, 0.03, -0.06), 0.045).add((0.3, 0.03, -0.03), 0.07, LIVID, 0.7))
    return p


def severed_leg(Piece):
    """Una pierna con su zapato, doblada como cayó."""
    p = Piece('severed_leg', floor=None)
    pool(p, -0.37, -0.01, 0.23, 0.19, seed=45, sides=18, zmin=-1)
    drops(p, -0.3, 0.32, 0.25, 10, seed=46)

    def leg(bm):
        _capsules(bm, [(-0.34, 0.095, 0.0), (-0.08, 0.075, 0.1), (0.28, 0.062, 0.0)], [0.093, 0.067, 0.045], (0, 1, 0))

    skin(p, 'cloth2', fused(leg, 0.013, 300, wrinkle=0.009, freq=20),
         Paint().add((-0.34, 0.1, 0.0), 0.2).add((-0.08, 0.13, 0.1), 0.06, GRIME).add((0.1, 0.1, 0.06), 0.06, OLD))
    torn(p, (-0.39, 0.095, -0.012), (-1, 0, -0.18), 0.087, seed=3, bone=0.026, length=0.13, slot='cloth2')
    shoe(p, (0.29, 0.06, 0.0), (0.43, 0.05, 0.09), Paint().add((0.36, 0.08, 0.05), 0.07, GRIME), down=(0, 0.2, -1))
    return p


def severed_head(Piece):
    """Una cabeza en el suelo, de lado, mirando hacia donde se llega."""
    p = Piece('severed_head', floor=None)
    pool(p, -0.11, 0.0, 0.17, 0.14, seed=49, sides=16, zmin=-1)
    drops(p, -0.1, 0.3, 0.18, 8, seed=50)
    head(p, (0.01, 0.092, 0.0), (1, 0.06, 0), (0, 0.12, 0.99), mouth=1.0, tris=360,
         paint=Paint().add((-0.08, 0.06, 0.0), 0.09).add((0.02, 0.14, 0.06), 0.035, OLD))
    loft(p, 'flesh', [(-0.05, 0.075, 0.002), (-0.12, 0.062, 0.0)], [0.05, 0.047], sides=8,
         paint=Paint().add((-0.12, 0.06, 0.0), 0.07), caps=(False, False))
    torn(p, (-0.118, 0.062, 0.0), (-1, -0.08, 0), 0.047, seed=6, bone=0.014, length=0.065)
    return p


# --- Restos antiguos --------------------------------------------------------------------------

def _long_bone(p, a, b, r, paint=None):
    """Hueso largo, con las cabezas más gruesas."""
    a, b = V(a), V(b)
    loft(p, 'bonew', [a, a.lerp(b, 0.14), a.lerp(b, 0.5), a.lerp(b, 0.86), b],
         [r * 1.55, r * 0.95, r * 0.72, r * 0.95, r * 1.5], sides=5, paint=paint)


def skeleton(Piece):
    """Restos antiguos, sentados contra la pared, con lo que queda de la ropa."""
    p = Piece('skeleton', floor=None)
    pool(p, 0.0, 0.38, 0.36, 0.26, seed=53, sides=18, y=0.009, k=0.45)
    grime = Paint().add((0.02, 0.12, 0.26), 0.2, GRIME).add((0.05, 0.6, 0.15), 0.12, GRIME)
    grime.add((0.1, 0.84, 0.2), 0.07, GRIME, 0.7).add((-0.2, 0.05, 0.9), 0.3, GRIME).add((0.25, 0.05, 0.9), 0.3, GRIME)

    c, u = Vector((0.12, 0.76, 0.21)), Vector((0.42, 0.9, 0.08)).normalized()
    f = Vector((0.05, -0.32, 0.95))
    f = (f - u * f.dot(u)).normalized()
    s = u.cross(f).normalized()

    def at(x, y, z):
        return c + s * x + u * y + f * z

    def build(bm):
        _ball(bm, at(0, 0.02, -0.01), (0.074, 0.078, 0.09), (s, u, f))
        _capsules(bm, [at(0, 0.0, 0.035), at(0, -0.04, 0.048)], [(0.05, 0.038), (0.032, 0.027)], f)
        for side in (-1, 1):
            _capsules(bm, [at(side * 0.052, -0.014, 0.052), at(side * 0.064, -0.01, 0.008)], [0.015, 0.012], f, sides=8)

    skull = fused(build, 0.0085, 240)
    sockets = Paint(*grime.spots)
    hits = []
    for side in (-1, 1):
        hit = surface(skull, at(side * 0.031, 0.004, 0.4), -f)
        if hit:
            hits.append(hit)
            sockets.add(hit[0], 0.033, DARK)
    skin(p, 'bonew', skull, sockets)
    for i, hit in enumerate(hits):
        disc(p, 'black', hit[0], hit[1] + f * 1.5, 0.021, 0.019, seed=61 + i, sides=8, jag=0.35, lift=0.004)
    nose = surface(skull, at(0, -0.024, 0.4), -f)
    if nose:
        n = (nose[1] + f * 1.5).normalized()
        o = nose[0] + n * 0.006
        tri(p, 'black', [o + u * 0.013, o - u * 0.008 - s * 0.01, o - u * 0.008 + s * 0.01])
        tri(p, 'black', [o + u * 0.013, o - u * 0.008 + s * 0.01, o - u * 0.008 - s * 0.01])
    for i in range(7):  # dientes de arriba
        x = (i - 3) * 0.0085
        a = at(x, -0.052, 0.07 - abs(i - 3) * 0.003)
        b = a - u * (0.014 - (i % 3) * 0.003)
        loft(p, 'bonew', [a, b], [0.0038, 0.0024], sides=3, caps=(False, True), k=1.05)
    # La mandíbula, descolgada
    jaw = [at(-0.052, -0.035, 0.004), at(-0.038, -0.098, 0.044), at(0, -0.112, 0.062), at(0.038, -0.098, 0.044),
           at(0.052, -0.035, 0.004)]
    loft(p, 'bonew', jaw, [0.011, 0.012, 0.014, 0.012, 0.011], sides=5, paint=grime)
    for i in range(5):
        x = (i - 2) * 0.0095
        a = at(x, -0.101, 0.064 - abs(i - 2) * 0.004)
        loft(p, 'bonew', [a, a + u * 0.012], [0.0035, 0.0022], sides=3, caps=(False, True))

    spine = [V(q) for q in ((0.0, 0.11, 0.26), (0.0, 0.24, 0.13), (0.015, 0.42, 0.1), (0.045, 0.57, 0.12),
                            (0.085, 0.69, 0.18))]
    for a, b in zip(spine, spine[1:]):
        for t in (0.05, 0.38, 0.71):
            q = a.lerp(b, t)
            loft(p, 'bonew', [q, a.lerp(b, t + 0.22)], [0.026, 0.022], sides=5, paint=grime)
    for i, (y, w) in enumerate(((0.575, 0.125), (0.52, 0.16), (0.465, 0.17), (0.41, 0.162), (0.355, 0.14), (0.3, 0.11))):
        for side in (-1, 1):
            broken = side > 0 and i == 3
            path = [(0.025, y + 0.018, 0.095), (0.025 + side * w * 0.82, y + 0.004, 0.13), (0.025 + side * w, y - 0.028, 0.2),
                    (0.025 + side * w * 0.72, y - 0.062, 0.275), (0.025 + side * 0.022, y - 0.072, 0.293 - i * 0.004)]
            if broken:
                path = path[:3] + [(0.025 + side * w * 1.05, y - 0.09, 0.25)]
            loft(p, 'bonew', path, [0.012, 0.011, 0.01, 0.008, 0.006][:len(path)], sides=4, paint=grime,
                 caps=(False, True))
    loft(p, 'bonew', [(0.025, 0.53, 0.292), (0.022, 0.33, 0.268)], [(0.022, 0.009), (0.013, 0.006)], sides=6, paint=grime)
    for side in (-1, 1):
        loft(p, 'bonew', [(0.03 + side * 0.02, 0.595, 0.22), (0.03 + side * 0.09, 0.61, 0.2), (0.03 + side * 0.175, 0.585, 0.145)],
             [0.012, 0.01, 0.014], sides=5, paint=grime)

    def pelvis(bm):
        _ball(bm, (0, 0.1, 0.25), (0.05, 0.07, 0.035))
        for side in (-1, 1):
            _ball(bm, (side * 0.085, 0.13, 0.27), (0.075, 0.085, 0.028), ((1, 0, side * 0.5), (0, 1, 0), (-side * 0.5, 0, 1)))
            _capsules(bm, [(side * 0.09, 0.08, 0.3), (side * 0.02, 0.05, 0.33)], [0.028, 0.02], (0, 1, 0), sides=8)

    skin(p, 'bonew', fused(pelvis, 0.012, 100), grime)
    for hip, knee, ankle, toe in (
        ((-0.095, 0.09, 0.31), (-0.23, 0.13, 0.67), (-0.19, 0.045, 1.02), (-0.27, 0.03, 1.16)),
        ((0.095, 0.09, 0.31), (0.2, 0.055, 0.69), (0.29, 0.04, 1.06), (0.3, 0.1, 1.17)),
    ):
        _long_bone(p, hip, knee, 0.023, grime)
        _long_bone(p, knee, ankle, 0.018, grime)
        d = (V(toe) - V(ankle))
        for off in (-0.022, -0.006, 0.01, 0.024):
            loft(p, 'bonew', [V(ankle) + Vector((off * 0.4, 0, 0)), V(ankle) + d + Vector((off * 1.5, 0, 0))],
                 [0.009, 0.0045], sides=3, paint=grime)
    for sh, elbow, wrist, way, palm in (
        ((-0.16, 0.575, 0.14), (-0.28, 0.33, 0.2), (-0.34, 0.06, 0.34), (-0.2, -0.05, 1), (0, 1, 0)),
        ((0.22, 0.565, 0.15), (0.31, 0.31, 0.23), (0.17, 0.19, 0.42), (-0.75, -0.3, 0.55), (0, -1, 0)),
    ):
        _long_bone(p, sh, elbow, 0.018, grime)
        _long_bone(p, elbow, wrist, 0.012, grime)
        d = V(way).normalized()
        side = d.cross(V(palm)).normalized()
        for off, length in ((-0.024, 0.11), (-0.008, 0.13), (0.008, 0.125), (0.024, 0.1)):
            base = V(wrist) + side * (off * 0.5)
            mid = V(wrist) + d * (length * 0.55) + side * (off * 1.3)
            tip = V(wrist) + d * length + side * (off * 1.7) + V(palm) * 0.02
            mid.y, tip.y = max(FLOOR, mid.y), max(FLOOR, tip.y)
            loft(p, 'bonew', [base, mid, tip], [0.0075, 0.006, 0.0035], sides=3, paint=grime)

    # Lo que queda de la ropa: la tela podrida sobre el regazo y una manga
    def rags(bm):
        _capsules(bm, [(-0.14, 0.13, 0.31), (0.02, 0.15, 0.36), (0.16, 0.11, 0.33)], [(0.07, 0.045)] * 3, (0, 1, 0))
        _capsules(bm, [(-0.16, 0.57, 0.14), (-0.24, 0.42, 0.18)], [0.052, 0.038], (0, 0, 1))

    def holes(q):
        return noise.noise(q * 24) > -0.22

    skin(p, 'cloth', fused(rags, 0.013, 130, wrinkle=0.014, freq=24, keep=holes), grime, k=0.85)
    for slot, x, z in (('cloth', -0.3, 0.55), ('cloth2', 0.26, 0.46)):  # jirones por el suelo
        pts = [(x - 0.09, 0.016, z + 0.07), (x + 0.08, 0.018, z + 0.1), (x + 0.12, 0.03, z - 0.05), (x - 0.02, 0.02, z - 0.02),
               (x - 0.08, 0.045, z - 0.09)]
        tri(p, slot, pts, grime)
    shoe(p, (0.29, 0.045, 1.06), (0.31, 0.13, 1.19), Paint().add((0.3, 0.08, 1.1), 0.2, GRIME), tris=80,
         down=(0, -0.5, 0.85))
    return p


def pieces(Piece):
    """Las piezas, como las espera `kit.py`: funciones sin argumentos."""
    makers = (body_sitting, body_prone, body_covered, body_curled, body_torso, severed_arm, severed_leg, severed_head,
              skeleton)
    return [lambda make=make: make(Piece) for make in makers]
