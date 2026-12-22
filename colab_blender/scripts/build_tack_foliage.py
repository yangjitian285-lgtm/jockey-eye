"""
Builds Sculpted Thoroughbred Racing Tack, Botanical Stadium Trees, and Stadium Floodlight Towers:
  1. assets/models/racing_tack.glb   — Separate `SaddleGroup` (saddle, flaps, girth, overgirth,
     stirrup leathers, chrome stirrup irons, breastplate) & `BridleGroup` (headstall, browband,
     cheekpieces, noseband, stainless snaffle bit rings) matching horse2.js exact coordinates!
  2. assets/models/stadium_trees.glb — 3 botanical stadium tree species (`Tree_Green`, `Tree_Gold`,
     `Tree_Russet`) with branching trunks and multi-layered organic foliage crowns.
  3. assets/models/light_tower.glb   — 42m Stadium Night Floodlight Pylon with steel lattice head
     and named `LampMesh` emissive floodlight array.
"""
import os
import sys
import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common_utils import (
    clear_scene, configure_cycles, make_pbr_material, add_mesh_object,
    add_box, add_cylinder, bake_vertex_ao_to_color, export_glb, to_blender
)


def add_tube_along_points(bm, pts_three, radius, segments=8, mat_index=0, closed=False):
    """Sweep a smooth tube along a list of Three.js (x,y,z) points."""
    n = len(pts_three)
    if n < 2:
        return
    rings = []
    pts_b = [to_blender(*p) for p in pts_three]
    for i, p in enumerate(pts_b):
        if closed:
            t = (pts_b[(i + 1) % n] - pts_b[(i - 1) % n]).normalized()
        elif i == 0:
            t = (pts_b[1] - pts_b[0]).normalized()
        elif i == n - 1:
            t = (pts_b[-1] - pts_b[-2]).normalized()
        else:
            t = (pts_b[i + 1] - pts_b[i - 1]).normalized()
        up = Vector((0, 0, 1)) if abs(t.z) < 0.92 else Vector((1, 0, 0))
        u = t.cross(up).normalized()
        v = t.cross(u).normalized()
        ring = []
        for s in range(segments):
            a = (s / segments) * math.tau
            pos = p + (u * math.cos(a) + v * math.sin(a)) * radius
            ring.append(bm.verts.new(pos))
        rings.append(ring)

    count = n if closed else n - 1
    for i in range(count):
        r0 = rings[i]
        r1 = rings[(i + 1) % n]
        for s in range(segments):
            s1 = (s + 1) % segments
            f = bm.faces.new((r0[s], r0[s1], r1[s1], r1[s]))
            f.material_index = mat_index


def build_racing_tack(out_path):
    """Build detailed Thoroughbred racing tack matched to game.js `fit` & `B.head` coordinates."""
    clear_scene()

    m_leather = make_pbr_material('RacingLeather', (0.07, 0.04, 0.025), roughness=0.34, coat=0.35, coat_roughness=0.25, noise_scale=35.0, noise_bump=0.08)
    m_suede = make_pbr_material('SaddleSeat', (0.04, 0.03, 0.025), roughness=0.62, noise_scale=45.0, noise_bump=0.10)
    m_girth = make_pbr_material('ElasticGirth', (0.90, 0.89, 0.85), roughness=0.78)
    m_chrome = make_pbr_material('StainlessTack', (0.86, 0.88, 0.90), metallic=0.96, roughness=0.12)
    m_brass = make_pbr_material('BrassBuckle', (0.88, 0.68, 0.24), metallic=0.94, roughness=0.18)

    mats = [m_leather, m_suede, m_girth, m_chrome, m_brass]

    # ---------- 1. SaddleGroup (fitted onto game.js `fit` barrel: center y=1.236, ry=0.395, rx=0.307) ----------
    bm_s = bmesh.new()

    # Sculpted contoured flat-racing saddle seat & skirts over the barrel
    NU, NV = 18, 12
    saddle_verts = []
    for i in range(NU + 1):
        row = []
        u = (i / NU) * 2.0 - 1.0  # -1..+1 across width
        for j in range(NV + 1):
            v = j / NV            # 0 (cantle rear) .. 1 (pommel front)
            z = -0.17 + v * 0.44
            # Slight concave racing dip in seat, raised pommel & cantle
            dip = -0.028 * math.sin(v * math.pi) + 0.022 * ((v - 0.5) * 2.0) ** 2
            # Taper width toward pommel
            half_ang = 0.68 - 0.16 * v + 0.28 * math.exp(-((v - 0.62) / 0.28) ** 2)  # forward racing knee-flap!
            ph = u * half_ang
            rx = 0.312
            ry = 0.398
            x = rx * math.sin(ph)
            y = 1.236 + ry * math.cos(ph) + 0.028 + dip * math.cos(ph)
            row.append(bm_s.verts.new(to_blender(x, y, z)))
        saddle_verts.append(row)

    for i in range(NU):
        for j in range(NV):
            f = bm_s.faces.new((
                saddle_verts[i][j], saddle_verts[i + 1][j],
                saddle_verts[i + 1][j + 1], saddle_verts[i][j + 1]
            ))
            # Center seat is matte grip suede, outer flaps are polished racing leather
            u_mid = abs(((i + 0.5) / NU) * 2.0 - 1.0)
            f.material_index = 1 if u_mid < 0.45 else 0

    # Extrude slight thickness on saddle
    bmesh.ops.solidify(bm_s, geom=list(bm_s.faces), thickness=0.016)

    # Elastic white racing overgirth + dark leather girth wrapping the barrel
    for z_g, r_off, rad, m_i in ((0.27, 0.016, 0.018, 0), (0.14, 0.024, 0.015, 2)):
        pts = []
        for k in range(36):
            a = (k / 36.0) * math.tau
            pts.append(((0.305 + r_off) * math.sin(a), 1.236 + (0.395 + r_off) * math.cos(a), z_g))
        add_tube_along_points(bm_s, pts, rad, segments=8, mat_index=m_i, closed=True)

    # Stirrup leathers + chrome racing fillis stirrup irons (hanging at jockey foot height)
    for sgn in (-1.0, 1.0):
        # Leather strap down from saddle bar
        strap_pts = [
            (sgn * 0.23, 1.56, 0.14),
            (sgn * 0.31, 1.44, 0.16),
            (sgn * 0.33, 1.30, 0.19),
            (sgn * 0.33, 1.22, 0.21),
        ]
        add_tube_along_points(bm_s, strap_pts, 0.011, segments=6, mat_index=0)
        # Chrome stirrup iron loop (inverted D shape)
        ix, iy, iz = sgn * 0.33, 1.15, 0.21
        iron_pts = []
        for k in range(16):
            a = (k / 16.0) * math.tau
            # Flatten bottom tread
            dx = math.cos(a) * 0.055
            dy = math.sin(a) * 0.068
            if dy < -0.042:
                dy = -0.042
            iron_pts.append((ix, iy + dy, iz + dx))
        add_tube_along_points(bm_s, iron_pts, 0.0085, segments=8, mat_index=3, closed=True)
        # Brass buckle near top of strap
        add_box(bm_s, (sgn * 0.27, 1.50, 0.15), (0.022, 0.032, 0.028), mat_index=4)

    # Racing leather breastplate (V-strap across chest to girth)
    for sgn in (-1.0, 1.0):
        bp_pts = [
            (sgn * 0.17, 1.54, 0.26),
            (sgn * 0.21, 1.38, 0.44),
            (sgn * 0.08, 1.16, 0.56),
            (0.0, 1.08, 0.58),
        ]
        add_tube_along_points(bm_s, bp_pts, 0.012, segments=6, mat_index=0)
    # Center martingale strap down between forelegs to girth
    add_tube_along_points(bm_s, [(0.0, 1.08, 0.58), (0.0, 0.87, 0.44), (0.0, 0.84, 0.27)], 0.012, segments=6, mat_index=0)
    # Brass chest ring
    chest_ring = [(0.022 * math.cos(k / 12 * math.tau), 1.08 + 0.022 * math.sin(k / 12 * math.tau), 0.585) for k in range(12)]
    add_tube_along_points(bm_s, chest_ring, 0.005, segments=6, mat_index=4, closed=True)

    add_mesh_object('SaddleGroup', bm_s, mats, smooth=True)

    # ---------- 2. BridleGroup (local space of B.head anchor, origin at eye center) ----------
    # In horse2.js: eye is at (0, 0, 0) in B.head local space; noseband around (0, -0.25, +0.26)
    bm_b = bmesh.new()

    # Cavesson noseband loop around muzzle
    nb_pts = []
    for k in range(20):
        a = (k / 20.0) * math.tau
        x = 0.095 * math.sin(a)
        y = -0.23 + 0.105 * math.cos(a) * math.cos(0.75)
        z = 0.26 + 0.105 * math.cos(a) * math.sin(0.75)
        nb_pts.append((x, y, z))
    add_tube_along_points(bm_b, nb_pts, 0.011, segments=8, mat_index=0, closed=True)

    # Cheekpieces running from poll behind ears down to bit rings
    for sgn in (-1.0, 1.0):
        cheek_pts = [
            (sgn * 0.06, 0.18, -0.10),   # crownpiece behind ears
            (sgn * 0.105, 0.06, -0.02),  # temple
            (sgn * 0.105, -0.14, 0.14),  # cheek
            (sgn * 0.092, -0.32, 0.30),  # mouth / bit ring
        ]
        add_tube_along_points(bm_b, cheek_pts, 0.0095, segments=6, mat_index=0)
        # Stainless steel snaffle bit ring at each corner of mouth
        bx, by, bz = sgn * 0.098, -0.34, 0.32
        bit_pts = [(bx, by + 0.038 * math.sin(k / 14 * math.tau), bz + 0.038 * math.cos(k / 14 * math.tau)) for k in range(14)]
        add_tube_along_points(bm_b, bit_pts, 0.006, segments=6, mat_index=3, closed=True)
        # Brass cheek buckle
        add_box(bm_b, (sgn * 0.108, -0.06, 0.07), (0.016, 0.026, 0.018), mat_index=4)

    # Crownpiece connecting L/R behind ears
    crown_pts = [(-0.06, 0.18, -0.10), (-0.03, 0.21, -0.11), (0.03, 0.21, -0.11), (0.06, 0.18, -0.10)]
    add_tube_along_points(bm_b, crown_pts, 0.011, segments=6, mat_index=0)

    # Browband across forehead with gold clincher accent
    brow_pts = [(-0.105, 0.07, -0.02), (-0.06, 0.10, 0.06), (0.0, 0.11, 0.085), (0.06, 0.10, 0.06), (0.105, 0.07, -0.02)]
    add_tube_along_points(bm_b, brow_pts, 0.010, segments=6, mat_index=0)
    for k in range(-2, 3):
        add_box(bm_b, (k * 0.024, 0.108 - abs(k) * 0.005, 0.088 - abs(k) * 0.01), (0.012, 0.010, 0.010), mat_index=4)

    # Throat-latch loop under jaw
    tl_pts = [(-0.09, 0.08, -0.07), (-0.11, -0.08, -0.09), (0.0, -0.15, -0.08), (0.11, -0.08, -0.09), (0.09, 0.08, -0.07)]
    add_tube_along_points(bm_b, tl_pts, 0.0075, segments=6, mat_index=0)

    add_mesh_object('BridleGroup', bm_b, mats, smooth=True)

    export_glb(out_path)


def build_stadium_trees(out_path, bake_ao=True):
    """Build 3 distinct botanical stadium tree variants (Green Keyaki, Golden Ginkgo, Russet Maple)
    with branching limbs and sculpted layered foliage clusters."""
    clear_scene()
    if bake_ao:
        configure_cycles(samples=12)

    m_bark = make_pbr_material('TreeBark', (0.18, 0.13, 0.09), roughness=0.92, noise_scale=14.0, noise_color_var=0.35, noise_bump=0.35)
    variants = [
        ('Tree_Green', (0.13, 0.28, 0.10), (0.20, 0.38, 0.12), 101),
        ('Tree_Gold',  (0.56, 0.42, 0.08), (0.72, 0.56, 0.12), 202),
        ('Tree_Russet', (0.44, 0.16, 0.07), (0.58, 0.24, 0.09), 303),
    ]

    for name, col_lo, col_hi, seed in variants:
        rng = random.Random(seed)
        m_leaf1 = make_pbr_material(name + '_LeafA', col_lo, roughness=0.78, noise_scale=10.0, noise_color_var=0.30, noise_bump=0.28)
        m_leaf2 = make_pbr_material(name + '_LeafB', col_hi, roughness=0.72, noise_scale=12.0, noise_color_var=0.25, noise_bump=0.22)
        mats = [m_bark, m_leaf1, m_leaf2]

        bm = bmesh.new()
        # Flared root buttress + gently curved trunk
        trunk_h = 4.4
        add_cylinder(bm, (0, 0.0, 0), (0.08, 1.8, 0.04), 0.52, 0.34, segments=9, mat_index=0)
        add_cylinder(bm, (0.08, 1.8, 0.04), (0.0, trunk_h, 0.0), 0.34, 0.24, segments=8, mat_index=0)

        # 6 major boughs fanning out like Japanese Keyaki / Zelkova trees
        canopy_centers = [(0.0, trunk_h + 2.8, 0.0, 2.3)]
        for b in range(6):
            ang = (b / 6.0) * math.tau + rng.uniform(-0.25, 0.25)
            reach = rng.uniform(2.0, 3.1)
            bh = trunk_h + rng.uniform(1.6, 3.0)
            tip = (math.cos(ang) * reach, bh, math.sin(ang) * reach)
            mid = (math.cos(ang) * reach * 0.52, trunk_h + (bh - trunk_h) * 0.45, math.sin(ang) * reach * 0.52)
            add_cylinder(bm, (0.0, trunk_h - 0.3, 0.0), mid, 0.18, 0.11, segments=6, mat_index=0)
            add_cylinder(bm, mid, tip, 0.11, 0.05, segments=6, mat_index=0)
            canopy_centers.append((tip[0], tip[1] + 0.55, tip[2], rng.uniform(1.45, 2.15)))
            # Secondary sub-cluster
            ang2 = ang + rng.uniform(-0.5, 0.5)
            canopy_centers.append((
                tip[0] + math.cos(ang2) * 0.9,
                tip[1] + rng.uniform(-0.3, 1.1),
                tip[2] + math.sin(ang2) * 0.9,
                rng.uniform(1.1, 1.65)
            ))

        # Sculpted organic layered foliage clusters
        for idx_c, (cx, cy, cz, rad) in enumerate(canopy_centers):
            res = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=rad)
            verts = res['verts']
            for v in verts:
                p = v.co
                # Multi-frequency organic botanical clumping + slightly flattened crown
                n = (
                    0.18 * math.sin(p.x * 2.4 + seed) * math.cos(p.y * 2.1 - p.z * 1.8)
                    + 0.11 * math.sin(p.x * 5.2 + p.z * 4.7)
                )
                v.co = Vector((p.x * (1.0 + n), p.y * (1.0 + n), p.z * (0.76 + n * 0.7))) + to_blender(cx, cy, cz)
            mi = 2 if (cy > trunk_h + 2.2 or idx_c % 3 == 0) else 1
            for f in {f for v in verts for f in v.link_faces}:
                f.material_index = mi

        obj = add_mesh_object(name, bm, mats, smooth=True)
        if bake_ao:
            bake_vertex_ao_to_color(obj, samples=10)

    export_glb(out_path)


def build_light_tower(out_path, bake_ao=True):
    """Build 42m Stadium Floodlight Tower with lattice head and named `LampMesh`."""
    clear_scene()
    if bake_ao:
        configure_cycles(samples=12)

    m_steel = make_pbr_material('TowerSteel', (0.58, 0.60, 0.63), metallic=0.80, roughness=0.38)
    m_dark = make_pbr_material('TowerDark', (0.14, 0.15, 0.17), metallic=0.75, roughness=0.45)
    m_lamp = make_pbr_material('FloodLamp', (0.98, 0.96, 0.90), emission=(1.0, 0.97, 0.88), emission_strength=0.0, roughness=0.08)

    mats = [m_steel, m_dark]
    bm = bmesh.new()

    # Concrete footing & tapered octagonal steel mast (Y = 0..38.5m)
    add_cylinder(bm, (0, 0.0, 0), (0, 1.8, 0), 1.35, 1.15, segments=8, mat_index=1)
    add_cylinder(bm, (0, 1.8, 0), (0, 38.5, 0), 0.88, 0.42, segments=8, mat_index=0)
    # Maintenance ladder spine & rungs along rear (-Z)
    add_cylinder(bm, (-0.25, 2.0, -0.78), (-0.25, 38.5, -0.45), 0.03, 0.03, segments=6, mat_index=1)
    add_cylinder(bm, (0.25, 2.0, -0.78), (0.25, 38.5, -0.45), 0.03, 0.03, segments=6, mat_index=1)

    # Catwalk platform at Y = 38.2m
    add_box(bm, (0.0, 38.3, 0.2), (10.2, 0.25, 2.2), mat_index=1)
    add_cylinder(bm, (-5.0, 39.4, -0.8), (5.0, 39.4, -0.8), 0.04, 0.04, segments=6, mat_index=0)

    # Steel lattice light rack frame (3 rows x 6 cols, tilted forward toward +Z)
    for row, (ry, rz) in enumerate(((39.4, 0.55), (41.0, 0.72), (42.6, 0.88))):
        add_cylinder(bm, (-5.0, ry, rz - 0.35), (5.0, ry, rz - 0.35), 0.08, 0.08, segments=8, mat_index=0)
        for col in range(6):
            lx = -4.2 + col * 1.68
            # Individual lamp reflector housing
            add_box(bm, (lx, ry, rz - 0.12), (1.15, 0.82, 0.45), rot_euler_blender=Euler((-0.26, 0, 0)), mat_index=1, bevel=0.03)
    for lx in (-4.8, -1.6, 1.6, 4.8):
        add_cylinder(bm, (lx, 38.3, 0.2), (lx, 43.0, 0.55), 0.09, 0.09, segments=8, mat_index=0)

    frame_obj = add_mesh_object('TowerFrame', bm, mats, smooth=False)
    if bake_ao:
        bake_vertex_ao_to_color(frame_obj, samples=12)

    # Separate LampMesh for emissive control (facing +Z so lookAt(0,0,0) aims lamps directly at track)
    lbm = bmesh.new()
    for ry, rz in ((39.4, 0.55), (41.0, 0.72), (42.6, 0.88)):
        for col in range(6):
            lx = -4.2 + col * 1.68
            add_box(lbm, (lx, ry - 0.04, rz + 0.14), (0.98, 0.66, 0.08), rot_euler_blender=Euler((-0.26, 0, 0)), mat_index=0)
    add_mesh_object('LampMesh', lbm, m_lamp, smooth=False)

    export_glb(out_path)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    models_dir = argv[0] if len(argv) > 0 else 'assets/models'
    bake = (argv[1].lower() != 'false') if len(argv) > 1 else True
    build_racing_tack(os.path.join(models_dir, 'racing_tack.glb'))
    build_stadium_trees(os.path.join(models_dir, 'stadium_trees.glb'), bake_ao=bake)
    build_light_tower(os.path.join(models_dir, 'light_tower.glb'), bake_ao=bake)
