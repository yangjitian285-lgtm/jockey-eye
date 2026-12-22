"""
Builds Track Hero Structures in Blender 4.x:
  1. assets/models/starting_gate.glb — JRA 12-Stall Hydraulic Starting Gate
     (Exact game.js dimensions: x0=0.4, stall W=1.5m, H=3.1m, D=3.4m, +Z forward, +X outward.
      Named door hinge objects Door_01_L/R .. Door_12_L/R for live gate-opening animation!)
  2. assets/models/goal_tower.glb    — Iconic G1 Finish Monument (inner rail) + Photo-Finish Mirror Booth (outer rail)
  3. assets/models/jumbotron.glb     — Giant Stadium Turf Vision with dedicated UV-mapped `ScreenMesh` node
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


def build_starting_gate(out_path, n_stalls=12, bake_ao=True):
    """Build JRA-style 12-stall hydraulic starting gate matching game.js exact coordinates."""
    clear_scene()
    if bake_ao:
        configure_cycles(samples=16)

    m_green = make_pbr_material('GateEmerald', (0.06, 0.34, 0.16), metallic=0.35, roughness=0.34, coat=0.4)
    m_steel = make_pbr_material('GateSteel', (0.76, 0.78, 0.80), metallic=0.85, roughness=0.28)
    m_pad = make_pbr_material('StallPadding', (0.09, 0.08, 0.08), roughness=0.72, noise_scale=25.0, noise_bump=0.12)
    m_white = make_pbr_material('GateWhite', (0.92, 0.92, 0.90), metallic=0.1, roughness=0.35)
    m_rubber = make_pbr_material('TireRubber', (0.04, 0.04, 0.045), roughness=0.88)
    m_gold = make_pbr_material('GateGold', (0.90, 0.72, 0.22), metallic=0.8, roughness=0.25)
    m_lightbox = make_pbr_material('NumberBox', (0.96, 0.96, 0.92), emission=(1.0, 0.98, 0.90), emission_strength=1.4, roughness=0.2)

    mats = [m_green, m_steel, m_pad, m_white, m_rubber, m_gold, m_lightbox]

    W = 1.5
    H = 3.1
    Dp = 3.4
    x0 = 0.4
    total_w = n_stalls * W

    bm = bmesh.new()

    # Overhead hydraulic box gantry truss (spanning full width + side outriggers)
    add_box(bm, (x0 + total_w * 0.5, H + 0.32, -Dp * 0.5), (total_w + 1.4, 0.62, Dp + 0.4), mat_index=0, bevel=0.04)
    add_box(bm, (x0 + total_w * 0.5, H + 0.66, -Dp * 0.5), (total_w + 1.5, 0.10, Dp + 0.45), mat_index=5)
    # Front decorative fascia bar & rear hydraulic cylinders
    add_box(bm, (x0 + total_w * 0.5, H + 0.32, 0.22), (total_w + 1.2, 0.52, 0.08), mat_index=0)
    # Rear catwalk for gate attendants
    add_box(bm, (x0 + total_w * 0.5, 0.55, -Dp - 0.35), (total_w + 0.8, 0.10, 0.65), mat_index=1)
    add_cylinder(bm, (x0 - 0.3, 1.45, -Dp - 0.65), (x0 + total_w + 0.3, 1.45, -Dp - 0.65), 0.03, 0.03, segments=8, mat_index=1)

    # Stall dividers (n_stalls + 1)
    for i in range(n_stalls + 1):
        x = x0 + i * W
        # Front & rear vertical steel posts
        add_cylinder(bm, (x, 0.0, 0.0), (x, H + 0.1, 0.0), 0.055, 0.055, segments=8, mat_index=0)
        add_cylinder(bm, (x, 0.0, -Dp), (x, H + 0.1, -Dp), 0.055, 0.055, segments=8, mat_index=0)
        add_cylinder(bm, (x, 0.0, -Dp * 0.5), (x, H + 0.1, -Dp * 0.5), 0.04, 0.04, segments=8, mat_index=0)
        # Top & bottom horizontal rails
        add_cylinder(bm, (x, H - 0.08, 0.0), (x, H - 0.08, -Dp), 0.045, 0.045, segments=8, mat_index=0)
        add_cylinder(bm, (x, 0.45, 0.0), (x, 0.45, -Dp), 0.04, 0.04, segments=8, mat_index=0)
        # Quilted dark leather stall side padding cushions (waist to shoulder height)
        add_box(bm, (x, 1.38, -Dp * 0.5), (0.14, 1.15, Dp - 0.25), mat_index=2, bevel=0.04)
        # Upper protective mesh bars
        for yb in (2.15, 2.45, 2.75):
            add_cylinder(bm, (x, yb, -0.08), (x, yb, -Dp + 0.08), 0.018, 0.018, segments=6, mat_index=1)

    # Per-stall lightbox housing on top front + rear gate bar
    for i in range(n_stalls):
        cx = x0 + (i + 0.5) * W
        add_box(bm, (cx, H + 0.34, 0.29), (0.68, 0.48, 0.06), mat_index=6)
        add_cylinder(bm, (cx - W * 0.44, 1.15, -Dp), (cx + W * 0.44, 1.15, -Dp), 0.025, 0.025, segments=6, mat_index=3)

    # Heavy pneumatic wheel bogies on both sides of the starting gate
    for side_x in (x0 - 0.65, x0 + total_w + 0.65):
        add_box(bm, (side_x, 0.55, -Dp * 0.5), (0.55, 0.35, Dp + 0.8), mat_index=0)
        add_cylinder(bm, (side_x, 0.6, -Dp * 0.5), (side_x, H + 0.2, -Dp * 0.5), 0.12, 0.10, segments=10, mat_index=0)
        for wz in (-0.4, -Dp + 0.4):
            # Rubber tire
            add_cylinder(bm, (side_x - 0.22, 0.44, wz), (side_x + 0.22, 0.44, wz), 0.44, 0.44, segments=16, mat_index=4)
            # Steel hub
            add_cylinder(bm, (side_x - 0.25, 0.44, wz), (side_x + 0.25, 0.44, wz), 0.20, 0.20, segments=12, mat_index=1)

    frame_obj = add_mesh_object('GateFrame', bm, mats, smooth=False)
    if bake_ao:
        bake_vertex_ao_to_color(frame_obj, samples=12)

    # 24 individually pivoted hinged doors (named Door_01_L .. Door_12_R)
    # Each door's object origin sits at its hinge axis so game.js simply rotates `door.rotation.y`!
    for i in range(n_stalls):
        x_left = x0 + i * W
        for sgn, suffix in ((0, 'L'), (1, 'R')):
            hinge_x = x_left + (W if sgn else 0.0)
            dir_x = -1.0 if sgn else 1.0
            dw = W * 0.5 - 0.05

            dbm = bmesh.new()
            # Outer white/steel tubular door leaf frame (built in local space relative to hinge at 0,0,0)
            add_cylinder(dbm, (dir_x * 0.03, 0.45, 0.0), (dir_x * 0.03, 2.25, 0.0), 0.032, 0.032, segments=8, mat_index=3)
            add_cylinder(dbm, (dir_x * dw, 0.45, 0.0), (dir_x * dw, 2.25, 0.0), 0.032, 0.032, segments=8, mat_index=3)
            for yb in (0.48, 0.92, 1.36, 1.80, 2.22):
                add_cylinder(dbm, (dir_x * 0.03, yb, 0.0), (dir_x * dw, yb, 0.0), 0.026, 0.026, segments=6, mat_index=3)
            # Padded bumper strip on inner edge
            add_box(dbm, (dir_x * (dw - 0.04), 1.35, 0.0), (0.06, 1.72, 0.08), mat_index=2, bevel=0.015)
            # Diagonal brace
            add_cylinder(dbm, (dir_x * 0.05, 0.52, 0.0), (dir_x * (dw - 0.04), 2.18, 0.0), 0.018, 0.018, segments=6, mat_index=1)

            d_name = f"Door_{i + 1:02d}_{suffix}"
            d_obj = add_mesh_object(d_name, dbm, mats, smooth=False)
            d_obj.location = to_blender(hinge_x, 0.0, 0.0)

    export_glb(out_path)


def build_goal_tower(out_path, track_width=26.0, bake_ao=True):
    """Build Iconic G1 Finish Line Monument (at X=0, inner rail) and Photo-Finish Mirror Tower (at X=track_width+2.6)."""
    clear_scene()
    if bake_ao:
        configure_cycles(samples=16)

    m_white = make_pbr_material('GoalWhite', (0.94, 0.94, 0.92), roughness=0.28, coat=0.4)
    m_crimson = make_pbr_material('GoalCrimson', (0.76, 0.07, 0.09), metallic=0.15, roughness=0.26, coat=0.6)
    m_gold = make_pbr_material('GoalGold', (0.92, 0.72, 0.22), metallic=0.92, roughness=0.18)
    m_mirror = make_pbr_material('FinishMirror', (0.85, 0.92, 0.98), metallic=0.98, roughness=0.03)
    m_glass = make_pbr_material('BoothGlass', (0.06, 0.12, 0.18), metallic=0.3, roughness=0.05, coat=1.0)
    m_emerald = make_pbr_material('GoalEmerald', (0.04, 0.26, 0.14), roughness=0.38)
    m_flower = make_pbr_material('GoalFlowers', (0.86, 0.20, 0.28), roughness=0.75, noise_scale=16.0, noise_color_var=0.4)

    mats = [m_white, m_crimson, m_gold, m_mirror, m_glass, m_emerald, m_flower]
    bm = bmesh.new()

    # 1. Inner Rail Iconic G1 Finish Monument (at X = 0, Z = 0)
    # Tiered white stone & floral pedestal base
    add_cylinder(bm, (0, 0.0, 0), (0, 0.45, 0), 0.95, 0.85, segments=24, mat_index=0)
    add_cylinder(bm, (0, 0.45, 0), (0, 0.65, 0), 0.78, 0.68, segments=20, mat_index=6)  # flower ring
    # Sculpted twin fluted goal post + gold collars
    add_cylinder(bm, (0, 0.5, 0), (0, 4.6, 0), 0.18, 0.14, segments=16, mat_index=0)
    for yc in (1.2, 2.6, 4.1):
        add_cylinder(bm, (0, yc, 0), (0, yc + 0.16, 0), 0.22, 0.22, segments=16, mat_index=2)
    # Iconic Crimson & Gold Finish Disc (facing along track Z)
    add_cylinder(bm, (-0.16, 5.25, 0), (0.16, 5.25, 0), 1.18, 1.18, segments=32, mat_index=2)  # outer gold ring
    add_cylinder(bm, (-0.19, 5.25, 0), (0.19, 5.25, 0), 1.02, 1.02, segments=32, mat_index=1)  # crimson core
    add_cylinder(bm, (-0.21, 5.25, 0), (0.21, 5.25, 0), 0.34, 0.34, segments=20, mat_index=2)  # inner gold emblem
    # Crown spire on top
    add_cylinder(bm, (0, 6.4, 0), (0, 7.1, 0), 0.14, 0.02, segments=12, mat_index=2)

    # 2. Outer Rail Photo-Finish Mirror & Slit-Camera Tower (at X = track_width + 2.6)
    ox = track_width + 2.6
    # Sleek architectural base column
    add_box(bm, (ox, 2.6, 0.0), (1.3, 5.2, 1.5), mat_index=0, bevel=0.06)
    add_box(bm, (ox, 0.35, 0.0), (1.7, 0.7, 2.0), mat_index=5, bevel=0.05)
    # Upper judge camera cabin
    add_box(bm, (ox + 0.25, 6.2, 0.0), (2.2, 2.4, 2.6), mat_index=0, bevel=0.06)
    add_box(bm, (ox - 0.82, 6.2, 0.0), (0.12, 1.5, 2.1), mat_index=4)  # panoramic tinted camera window
    add_box(bm, (ox + 0.25, 7.52, 0.0), (2.5, 0.24, 2.9), mat_index=5, bevel=0.04)
    add_box(bm, (ox + 0.25, 7.68, 0.0), (2.55, 0.10, 2.95), mat_index=2)
    # Official Finish Mirror housing aimed across the line
    add_box(bm, (ox - 0.85, 4.1, 0.0), (0.28, 1.85, 1.55), mat_index=0, bevel=0.03)
    add_box(bm, (ox - 1.00, 4.1, 0.0), (0.06, 1.65, 1.35), mat_index=3)  # mirror face

    obj = add_mesh_object('GoalTower', bm, mats, smooth=False)
    if bake_ao:
        bake_vertex_ao_to_color(obj, samples=16)

    export_glb(out_path)


def build_jumbotron(out_path, bake_ao=True):
    """Build Giant Turf Vision / Stadium Jumbotron with dedicated UV-mapped ScreenMesh (43m x 24.2m)."""
    clear_scene()
    if bake_ao:
        configure_cycles(samples=16)

    m_frame = make_pbr_material('JumboCarbon', (0.08, 0.09, 0.11), metallic=0.65, roughness=0.42)
    m_steel = make_pbr_material('JumboSteel', (0.38, 0.40, 0.44), metallic=0.82, roughness=0.35)
    m_emerald = make_pbr_material('JumboEmerald', (0.04, 0.24, 0.14), metallic=0.2, roughness=0.36)
    m_gold = make_pbr_material('JumboGold', (0.90, 0.70, 0.24), metallic=0.9, roughness=0.20)
    m_screen = make_pbr_material('JumboScreen', (0.05, 0.08, 0.10), emission=(0.2, 0.35, 0.25), emission_strength=0.5, roughness=0.15)

    mats = [m_frame, m_steel, m_emerald, m_gold]
    bm = bmesh.new()

    # Twin lattice steel support towers (X = -15, +15, Y = 0..10)
    for sx in (-15.0, 15.0):
        for dx, dz in ((-1.1, -1.1), (1.1, -1.1), (-1.1, 1.1), (1.1, 1.1)):
            add_cylinder(bm, (sx + dx, 0.0, dz), (sx + dx, 11.0, dz), 0.26, 0.24, segments=8, mat_index=1)
        for y in (2.5, 5.5, 8.5):
            add_cylinder(bm, (sx - 1.1, y, -1.1), (sx + 1.1, y, -1.1), 0.14, 0.14, segments=6, mat_index=1)
            add_cylinder(bm, (sx - 1.1, y, 1.1), (sx + 1.1, y, 1.1), 0.14, 0.14, segments=6, mat_index=1)
            add_cylinder(bm, (sx - 1.1, y, -1.1), (sx - 1.1, y, 1.1), 0.14, 0.14, segments=6, mat_index=1)
            add_cylinder(bm, (sx + 1.1, y, -1.1), (sx + 1.1, y, 1.1), 0.14, 0.14, segments=6, mat_index=1)
            add_cylinder(bm, (sx - 1.1, y - 2.5, 1.1), (sx + 1.1, y, 1.1), 0.12, 0.12, segments=6, mat_index=1)
        # Concrete footing plinth
        add_box(bm, (sx, 0.4, 0.0), (3.4, 0.8, 3.4), mat_index=1, bevel=0.06)

    # Sculpted main LED cabinet housing (48m wide x 28m tall, centered at Y=23)
    add_box(bm, (0.0, 23.0, -0.4), (48.0, 28.0, 2.2), mat_index=0, bevel=0.18)
    # Recessed bezel border
    add_box(bm, (0.0, 36.6, 0.65), (48.4, 1.4, 0.7), mat_index=2)
    add_box(bm, (0.0, 9.4, 0.65), (48.4, 1.4, 0.7), mat_index=2)
    add_box(bm, (-23.4, 23.0, 0.65), (1.8, 28.4, 0.7), mat_index=0)
    add_box(bm, (23.4, 23.0, 0.65), (1.8, 28.4, 0.7), mat_index=0)
    # Gold crown arch & scoreboard header atop the Jumbotron
    add_box(bm, (0.0, 38.2, 0.2), (32.0, 2.2, 1.6), mat_index=2, bevel=0.08)
    add_box(bm, (0.0, 39.4, 0.25), (33.0, 0.35, 1.7), mat_index=3)
    add_box(bm, (0.0, 37.2, 0.95), (48.6, 0.22, 0.22), mat_index=3)
    # Maintenance catwalk under screen
    add_box(bm, (0.0, 8.6, 1.2), (46.0, 0.15, 1.2), mat_index=1)

    body_obj = add_mesh_object('JumbotronFrame', bm, mats, smooth=False)
    if bake_ao:
        bake_vertex_ao_to_color(body_obj, samples=12)

    # Separate cleanly UV-mapped ScreenMesh (43m x 24.2m at Y=23, Z=0.82 facing +Z)
    sbm = bmesh.new()
    uv_layer = sbm.loops.layers.uv.new('UVMap')
    w2, h2 = 21.5, 12.1
    yc, zf = 23.0, 0.85
    v0 = sbm.verts.new(to_blender(-w2, yc - h2, zf))
    v1 = sbm.verts.new(to_blender(w2, yc - h2, zf))
    v2 = sbm.verts.new(to_blender(w2, yc + h2, zf))
    v3 = sbm.verts.new(to_blender(-w2, yc + h2, zf))
    face = sbm.faces.new((v0, v1, v2, v3))
    uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv
    add_mesh_object('ScreenMesh', sbm, m_screen, smooth=False)

    export_glb(out_path)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    models_dir = argv[0] if len(argv) > 0 else 'assets/models'
    bake = (argv[1].lower() != 'false') if len(argv) > 1 else True
    build_starting_gate(os.path.join(models_dir, 'starting_gate.glb'), bake_ao=bake)
    build_goal_tower(os.path.join(models_dir, 'goal_tower.glb'), bake_ao=bake)
    build_jumbotron(os.path.join(models_dir, 'jumbotron.glb'), bake_ao=bake)
