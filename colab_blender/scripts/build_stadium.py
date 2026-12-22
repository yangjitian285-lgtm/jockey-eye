"""
Builds G1 Stadium Architecture GLB assets in Blender 4.x:
  1. assets/models/grandstand.glb   — JRA Tokyo/Hanshin-inspired 420m G1 Mega Grandstand
     (Cantilevered curved steel space-frame roof, 3 terraced seating bowls, VIP glass skyboxes,
      emerald/gold LED ribbon fascias, broadcast suites, roof floodlights, Cycles Vertex AO)
  2. assets/models/paddock_ring.glb — Luxury G1 Paddock Showcase Ring
     (Manicured circular stone-curbed ring, emerald/gold wrought-iron rails, overhead rig & lamps)
"""
import os
import sys
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common_utils import (
    clear_scene, configure_cycles, make_pbr_material, add_mesh_object,
    add_box, add_cylinder, bake_vertex_ao_to_color, export_glb, to_blender
)


def build_grandstand(out_path, bake_ao=True):
    """Build 420m G1 Mega Grandstand centered at origin (X=0 is front apron edge,
    facing -X toward the homestretch; Z spans -210m .. +210m)."""
    clear_scene()
    if bake_ao:
        configure_cycles(samples=16)

    m_concrete = make_pbr_material('Concrete', (0.68, 0.67, 0.63), metallic=0.0, roughness=0.82, noise_scale=6.0, noise_color_var=0.25, noise_bump=0.15)
    m_dark_conc = make_pbr_material('DarkConcrete', (0.28, 0.30, 0.32), metallic=0.0, roughness=0.86, noise_scale=8.0, noise_color_var=0.2)
    m_steel = make_pbr_material('SteelTruss', (0.76, 0.78, 0.81), metallic=0.72, roughness=0.34)
    m_dark_steel = make_pbr_material('DarkSteel', (0.14, 0.16, 0.19), metallic=0.80, roughness=0.38)
    m_glass = make_pbr_material('VIPGlass', (0.08, 0.16, 0.24), metallic=0.25, roughness=0.06, coat=1.0, coat_roughness=0.02)
    m_roof_panel = make_pbr_material('RoofPanel', (0.88, 0.90, 0.92), metallic=0.15, roughness=0.42, double_sided=True)
    m_emerald = make_pbr_material('JRAEmerald', (0.04, 0.24, 0.14), metallic=0.1, roughness=0.36, coat=0.4)
    m_gold = make_pbr_material('JRAGold', (0.85, 0.66, 0.24), metallic=0.88, roughness=0.22)
    m_led = make_pbr_material('LEDFascia', (0.08, 0.32, 0.20), emission=(0.95, 0.78, 0.35), emission_strength=2.2, roughness=0.2)
    m_roof_lamp = make_pbr_material('RoofLamp', (1.0, 0.96, 0.88), emission=(1.0, 0.95, 0.86), emission_strength=6.0, roughness=0.1)

    mats = [m_concrete, m_dark_conc, m_steel, m_dark_steel, m_glass, m_roof_panel, m_emerald, m_gold, m_led, m_roof_lamp]
    bm = bmesh.new()

    LEN = 420.0
    HALF = LEN * 0.5

    # 1. Lower podium concourse & apron steps
    add_box(bm, (4.0, 1.8, 0.0), (10.0, 3.6, LEN), mat_index=0)
    add_box(bm, (-0.5, 3.7, 0.0), (1.0, 0.45, LEN), mat_index=6)  # emerald front parapet
    add_box(bm, (-0.5, 4.02, 0.0), (1.05, 0.18, LEN), mat_index=7)  # gold trim rail

    # 2. Tier 1: Lower terraced seating bowl (14 concrete steps rising X: 3 -> 24, Y: 3.6 -> 15.6)
    n_steps1 = 14
    for i in range(n_steps1):
        t = i / n_steps1
        x = 3.5 + t * 20.5
        y = 4.0 + t * 11.5
        add_box(bm, (x, y, 0.0), (1.75, 0.85, LEN - 4.0), mat_index=1)
        # Subtle seat-row color strip
        if i % 2 == 0:
            add_box(bm, (x - 0.55, y + 0.52, 0.0), (0.5, 0.22, LEN - 8.0), mat_index=6)

    # Concrete aisle dividers along Tier 1
    for z in range(-190, 200, 38):
        add_box(bm, (13.5, 9.8, float(z)), (21.0, 1.0, 1.8), rot_euler_blender=Euler((0, -0.50, 0)), mat_index=0)

    # 3. Tier 2: Club Mezzanine & Glowing LED Ribbon Fascia (Y = 16.5..22.5)
    add_box(bm, (22.0, 17.6, 0.0), (14.0, 1.4, LEN), mat_index=0)
    add_box(bm, (15.1, 18.2, 0.0), (0.6, 1.4, LEN + 2.0), mat_index=6)  # emerald fascia backing
    add_box(bm, (14.75, 18.2, 0.0), (0.18, 0.65, LEN), mat_index=8)     # glowing gold-green LED ribbon
    add_box(bm, (14.78, 19.0, 0.0), (0.3, 0.16, LEN + 2.0), mat_index=7)

    # Glass VIP Skybox Curtain Wall behind Club Tier (X = 24..34, Y = 18.5..24.8)
    add_box(bm, (28.5, 21.8, 0.0), (10.0, 6.2, LEN - 6.0), mat_index=4)
    # Horizontal & vertical metallic window mullions
    for y_m in (18.8, 21.8, 24.7):
        add_box(bm, (23.4, y_m, 0.0), (0.35, 0.25, LEN - 4.0), mat_index=3)
    for z in range(-204, 208, 12):
        add_box(bm, (23.4, 21.8, float(z)), (0.35, 6.2, 0.24), mat_index=3)

    # Central Press / Broadcast Tower Box protruding slightly at finish line (Z = 60..140)
    add_box(bm, (21.0, 26.8, 100.0), (9.0, 5.2, 82.0), mat_index=4)
    add_box(bm, (16.4, 24.3, 100.0), (0.6, 0.5, 84.0), mat_index=7)
    add_box(bm, (16.4, 29.4, 100.0), (0.6, 0.5, 84.0), mat_index=7)
    for z in range(60, 144, 10):
        add_box(bm, (16.4, 26.8, float(z)), (0.4, 5.2, 0.25), mat_index=3)

    # 4. Tier 3: Upper Seating Bowl (X = 22 -> 38, Y = 25.0 -> 34.0)
    n_steps2 = 9
    for i in range(n_steps2):
        t = i / n_steps2
        x = 22.5 + t * 15.5
        y = 25.2 + t * 8.2
        add_box(bm, (x, y, 0.0), (1.9, 0.9, LEN - 10.0), mat_index=1)
    add_box(bm, (21.5, 25.2, 0.0), (0.5, 1.3, LEN - 6.0), mat_index=0)
    add_box(bm, (21.2, 25.2, 0.0), (0.16, 0.5, LEN - 8.0), mat_index=8)

    # 5. Rear Architectural Concrete & Glass Tower Facade (X = 39..52, Y = 0..42)
    add_box(bm, (45.0, 21.0, 0.0), (13.0, 42.0, LEN + 4.0), mat_index=0)
    # Recessed dark glass bands on rear tower
    for y_band in (12.0, 22.0, 32.0):
        add_box(bm, (38.4, y_band, 0.0), (0.6, 3.6, LEN - 8.0), mat_index=4)
    # Bold vertical architectural pilasters every 20m
    for z in range(-200, 205, 20):
        add_box(bm, (38.0, 21.0, float(z)), (2.2, 43.0, 1.8), mat_index=0)

    # 6. Sweeping Cantilevered Steel Space-Frame Roof (22 arched ribs spanning X = -4 -> 48, Y = 37 -> 44)
    n_ribs = 22
    for ir in range(n_ribs):
        z = -HALF + (ir / (n_ribs - 1)) * LEN
        # Rear mega column supporting roof cantilever
        add_cylinder(bm, (38.5, 0.0, z), (38.5, 42.0, z), 0.75, 0.65, segments=10, mat_index=2)
        # Main lower & upper curved truss chords
        pts_lo = []
        pts_hi = []
        n_seg = 10
        for s in range(n_seg + 1):
            u = s / n_seg  # 0 = rear (X=48), 1 = front cantilever tip (X=-5)
            x = 48.0 - u * 53.0
            # Graceful upward arch toward front tip
            y_lo = 36.8 + math.sin(u * math.pi * 0.78) * 5.2 + u * 2.2
            thick = 2.6 * (1.0 - 0.65 * u) + 0.55
            y_hi = y_lo + thick
            pts_lo.append((x, y_lo, z))
            pts_hi.append((x, y_hi, z))
        for s in range(n_seg):
            add_cylinder(bm, pts_lo[s], pts_lo[s + 1], 0.34, 0.34, segments=8, mat_index=2)
            add_cylinder(bm, pts_hi[s], pts_hi[s + 1], 0.30, 0.30, segments=8, mat_index=2)
            # Diagonal web strut
            add_cylinder(bm, pts_lo[s], pts_hi[s + 1], 0.16, 0.16, segments=6, mat_index=3)
            add_cylinder(bm, pts_lo[s], pts_hi[s], 0.16, 0.16, segments=6, mat_index=3)

        # Diagonal tension back-stay rod to rear tower
        add_cylinder(bm, (46.0, 44.5, z), (14.0, 42.8, z), 0.18, 0.18, segments=6, mat_index=3)

    # Longitudinal roof purlins & continuous aerodynamic canopy deck
    for s in range(1, 10):
        u = s / 10.0
        x = 48.0 - u * 53.0
        y_lo = 36.8 + math.sin(u * math.pi * 0.78) * 5.2 + u * 2.2
        thick = 2.6 * (1.0 - 0.65 * u) + 0.55
        y_hi = y_lo + thick
        add_box(bm, (x, y_hi + 0.15, 0.0), (5.5, 0.25, LEN + 10.0), mat_index=5)
        if s in (2, 5, 8):
            add_box(bm, (x, y_lo - 0.1, 0.0), (0.45, 0.45, LEN + 6.0), mat_index=2)

    # Front nose aerodynamic fascia lip & underside stadium floodlight bar
    add_box(bm, (-5.2, 42.3, 0.0), (1.4, 1.0, LEN + 12.0), mat_index=6)
    add_box(bm, (-5.9, 42.3, 0.0), (0.25, 0.35, LEN + 12.0), mat_index=7)
    # Emissive underside roof lighting pods (every 20m)
    for z in range(-190, 200, 20):
        add_box(bm, (-3.8, 41.5, float(z)), (1.1, 0.28, 4.5), mat_index=9)

    obj = add_mesh_object('Grandstand', bm, mats, smooth=False)
    if bake_ao:
        bake_vertex_ao_to_color(obj, samples=16)

    export_glb(out_path)


def build_paddock_ring(out_path, bake_ao=True):
    """Build a luxury G1 Paddock Ring Arena centered at (0, 0, 0) for horse creation & showcase."""
    clear_scene()
    if bake_ao:
        configure_cycles(samples=24)

    m_turf = make_pbr_material('PaddockTurf', (0.12, 0.32, 0.10), roughness=0.92, noise_scale=20.0, noise_color_var=0.28, noise_bump=0.25)
    m_sand = make_pbr_material('PaddockSand', (0.42, 0.35, 0.26), roughness=0.95, noise_scale=30.0, noise_color_var=0.22, noise_bump=0.22)
    m_stone = make_pbr_material('CurbStone', (0.72, 0.70, 0.65), roughness=0.72, noise_scale=12.0, noise_color_var=0.18, noise_bump=0.12)
    m_emerald = make_pbr_material('RailEmerald', (0.03, 0.20, 0.12), metallic=0.25, roughness=0.35, coat=0.5)
    m_gold = make_pbr_material('OrnamentGold', (0.88, 0.68, 0.25), metallic=0.92, roughness=0.18)
    m_hedge = make_pbr_material('BoxwoodHedge', (0.06, 0.22, 0.06), roughness=0.88, noise_scale=18.0, noise_color_var=0.32, noise_bump=0.35)
    m_steel = make_pbr_material('RigSteel', (0.12, 0.14, 0.16), metallic=0.85, roughness=0.35)
    m_lamp = make_pbr_material('SpotGlow', (1.0, 0.94, 0.80), emission=(1.0, 0.92, 0.76), emission_strength=8.0)

    mats = [m_turf, m_sand, m_stone, m_emerald, m_gold, m_hedge, m_steel, m_lamp]
    bm = bmesh.new()

    N = 64
    # 1. Inner stone curb ring (R = 5.4m) + outer parade path (R = 5.4..8.6m) + outer stone wall (R = 8.8m)
    def add_ring_strip(r_in, r_out, y0, y1, mat_idx):
        for i in range(N):
            a0 = (i / N) * math.tau
            a1 = ((i + 1) / N) * math.tau
            c0, s0 = math.cos(a0), math.sin(a0)
            c1, s1 = math.cos(a1), math.sin(a1)
            v0 = bm.verts.new(to_blender(c0 * r_in, y1, s0 * r_in))
            v1 = bm.verts.new(to_blender(c1 * r_in, y1, s1 * r_in))
            v2 = bm.verts.new(to_blender(c1 * r_out, y1, s1 * r_out))
            v3 = bm.verts.new(to_blender(c0 * r_out, y1, s0 * r_out))
            f = bm.faces.new((v0, v1, v2, v3))
            f.material_index = mat_idx
            if y1 > y0 + 1e-4:
                b0 = bm.verts.new(to_blender(c0 * r_in, y0, s0 * r_in))
                b1 = bm.verts.new(to_blender(c1 * r_in, y0, s1 * r_in))
                b2 = bm.verts.new(to_blender(c1 * r_out, y0, s1 * r_out))
                b3 = bm.verts.new(to_blender(c0 * r_out, y0, s0 * r_out))
                for quad in ((b0, b1, v1, v0), (v3, v2, b2, b3)):
                    qf = bm.faces.new(quad)
                    qf.material_index = mat_idx

    # Center presentation disc (sand/turf medallion)
    add_cylinder(bm, (0, -0.05, 0), (0, 0.0, 0), 5.3, 5.3, segments=N, mat_index=1)
    add_ring_strip(5.25, 5.65, 0.0, 0.16, 2)   # inner stone curb
    add_ring_strip(5.65, 8.6, 0.0, 0.02, 0)    # lush turf ring
    add_ring_strip(8.6, 9.25, 0.0, 0.65, 2)    # outer stone parapet wall
    add_ring_strip(9.25, 11.4, 0.0, 0.85, 5)   # manicured boxwood hedge perimeter
    add_ring_strip(11.4, 18.0, 0.0, -0.02, 1)  # outer apron

    # 2. Ornamental emerald & gold paddock fence around R = 8.9m
    n_posts = 32
    for i in range(n_posts):
        a0 = (i / n_posts) * math.tau
        a1 = ((i + 1) / n_posts) * math.tau
        x0, z0 = math.cos(a0) * 8.9, math.sin(a0) * 8.9
        x1, z1 = math.cos(a1) * 8.9, math.sin(a1) * 8.9
        add_cylinder(bm, (x0, 0.65, z0), (x0, 1.55, z0), 0.055, 0.048, segments=8, mat_index=3)
        add_cylinder(bm, (x0, 1.55, z0), (x0, 1.68, z0), 0.075, 0.02, segments=8, mat_index=4)  # gold finial
        add_cylinder(bm, (x0, 1.45, z0), (x1, 1.45, z1), 0.032, 0.032, segments=6, mat_index=4)  # top gold rail
        add_cylinder(bm, (x0, 1.05, z0), (x1, 1.05, z1), 0.024, 0.024, segments=6, mat_index=3)  # mid rail

    # 3. Overhead circular stadium lighting truss (R = 8.5m, Y = 7.2m) + 12 studio spotlights
    n_rig = 24
    for i in range(n_rig):
        a0 = (i / n_rig) * math.tau
        a1 = ((i + 1) / n_rig) * math.tau
        for r_off, y_off in ((8.2, 7.2), (8.8, 7.2), (8.5, 7.75)):
            add_cylinder(
                bm,
                (math.cos(a0) * r_off, y_off, math.sin(a0) * r_off),
                (math.cos(a1) * r_off, y_off, math.sin(a1) * r_off),
                0.055, 0.055, segments=6, mat_index=6
            )
        if i % 2 == 0:
            sx, sz = math.cos(a0) * 8.2, math.sin(a0) * 8.2
            add_cylinder(bm, (sx, 7.1, sz), (sx * 0.92, 6.75, sz * 0.92), 0.16, 0.22, segments=10, mat_index=6)
            add_cylinder(bm, (sx * 0.92, 6.75, sz * 0.92), (sx * 0.90, 6.70, sz * 0.90), 0.19, 0.19, segments=10, mat_index=7)

    # 4 vertical truss columns supporting the overhead ring
    for i in range(4):
        a = (i / 4.0) * math.tau + math.pi * 0.25
        cx, cz = math.cos(a) * 9.0, math.sin(a) * 9.0
        add_cylinder(bm, (cx, 0.0, cz), (cx, 7.6, cz), 0.16, 0.14, segments=10, mat_index=6)

    obj = add_mesh_object('PaddockRing', bm, mats, smooth=False)
    if bake_ao:
        bake_vertex_ao_to_color(obj, samples=16)

    export_glb(out_path)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    models_dir = argv[0] if len(argv) > 0 else 'assets/models'
    bake = (argv[1].lower() != 'false') if len(argv) > 1 else True
    build_grandstand(os.path.join(models_dir, 'grandstand.glb'), bake_ao=bake)
    build_paddock_ring(os.path.join(models_dir, 'paddock_ring.glb'), bake_ao=bake)
