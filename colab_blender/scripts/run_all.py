"""
Master Orchestrator for JOCKEY EYE — Colab × Blender 4.x Asset Factory.
Run inside Blender headless:
  blender --background --python run_all.py -- <work_dir> <quality: ULTRA|FAST>

Generates:
  assets/manifest.json
  assets/horse_pbr/{horse_normal,horse_ao,horse_roughness,horse_cavity}.png
  assets/models/{grandstand,paddock_ring,starting_gate,goal_tower,jumbotron,racing_tack,stadium_trees,light_tower}.glb
  assets/textures/{turf,dirt}_{albedo,normal,roughness}.png
  assets/hdri/{sky_day,sky_evening,sky_night}.png
  previews/preview_stadium.png
  previews/preview_horse_pbr.png
  jockey_eye_assets.zip
"""
import os
import sys
import json
import time
import math
import zipfile
import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, SCRIPT_DIR)

import common_utils
import build_horse_pbr
import build_stadium
import build_gate_goal
import build_tack_foliage
import build_textures_hdri


def render_stadium_preview(models_dir, out_path):
    """Import freshly exported Grandstand + Starting Gate + Goal Tower + Trees and render a
    golden-hour Cycles beauty shot so the user can inspect the stadium quality directly in Colab!"""
    common_utils.clear_scene()
    common_utils.configure_cycles(samples=48)
    scene = bpy.context.scene
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = 'PNG'

    # Nishita golden-hour sky
    world = bpy.data.worlds.new('PreviewSky')
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    sky = nt.nodes.new('ShaderNodeTexSky')
    sky.sky_type = 'NISHITA'
    sky.sun_elevation = math.radians(14.0)
    sky.sun_rotation = math.radians(135.0)
    bg.inputs['Strength'].default_value = 0.45
    nt.links.new(sky.outputs['Color'], bg.inputs['Color'])
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])
    scene.world = world

    # Green turf ground plane
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, -0.05))
    gnd = bpy.context.active_object
    gnd.data.materials.append(common_utils.make_pbr_material('PrevTurf', (0.12, 0.30, 0.08), roughness=0.92))

    # Import Grandstand shifted to X=+30
    gs_path = os.path.join(models_dir, 'grandstand.glb')
    if os.path.exists(gs_path):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=gs_path)
        for o in set(bpy.data.objects) - before:
            if o.parent is None:
                o.location.x += 34.0

    # Import Goal Tower at X=0, Y=-40
    gt_path = os.path.join(models_dir, 'goal_tower.glb')
    if os.path.exists(gt_path):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=gt_path)
        for o in set(bpy.data.objects) - before:
            if o.parent is None:
                o.location.x -= 2.0
                o.location.y -= 20.0

    # Import Starting Gate at X=2, Y=+35
    sg_path = os.path.join(models_dir, 'starting_gate.glb')
    if os.path.exists(sg_path):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=sg_path)
        for o in set(bpy.data.objects) - before:
            if o.parent is None:
                o.location.x += 2.0
                o.location.y += 32.0

    cam_d = bpy.data.cameras.new('HeroCam')
    cam_d.lens = 32
    cam = bpy.data.objects.new('HeroCam', cam_d)
    bpy.context.collection.objects.link(cam)
    cam.location = (-36.0, -78.0, 16.0)
    cam.rotation_euler = (Vector((26.0, 20.0, 14.0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print(f"[Preview] Stadium Cycles render -> {out_path}")


def write_manifest(assets_dir, quality, elapsed_sec):
    """Scan assets/ and write assets/manifest.json for the game's automatic asset loader."""
    manifest = {
        "generator": "JOCKEY EYE Colab × Blender 4.x Asset Factory",
        "blender_version": bpy.app.version_string,
        "quality": quality,
        "build_seconds": round(elapsed_sec, 1),
        "models": {},
        "horse_pbr": {},
        "textures": {},
        "hdri": {},
    }
    for sub in ("models", "horse_pbr", "textures", "hdri"):
        d = os.path.join(assets_dir, sub)
        if not os.path.isdir(d):
            continue
        for fn in sorted(os.listdir(d)):
            fp = os.path.join(d, fn)
            if os.path.isfile(fp) and os.path.getsize(fp) > 0:
                key = os.path.splitext(fn)[0]
                manifest[sub][key] = f"assets/{sub}/{fn}"
    mp = os.path.join(assets_dir, "manifest.json")
    with open(mp, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
    print(f"[Manifest] Wrote {mp}")
    return manifest


def package_zip(assets_dir, zip_path):
    """Zip the entire assets/ folder ready for 1-click unzip into the game directory."""
    count = 0
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for root, _, files in os.walk(assets_dir):
            for fn in sorted(files):
                full = os.path.join(root, fn)
                rel = os.path.relpath(full, os.path.dirname(assets_dir))
                zf.write(full, rel)
                count += 1
    mb = os.path.getsize(zip_path) / (1024 * 1024)
    print(f"[Zip] Packaged {count} files -> {zip_path} ({mb:.2f} MB)")


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    work_dir = os.path.abspath(argv[0]) if len(argv) > 0 else os.getcwd()
    quality = (argv[1] if len(argv) > 1 else 'ULTRA').upper()

    assets_dir = os.path.join(work_dir, 'assets')
    models_dir = os.path.join(assets_dir, 'models')
    horse_pbr_dir = os.path.join(assets_dir, 'horse_pbr')
    textures_dir = os.path.join(assets_dir, 'textures')
    hdri_dir = os.path.join(assets_dir, 'hdri')
    preview_dir = os.path.join(work_dir, 'previews')
    horse_glb = os.path.join(work_dir, 'horse_base.glb')

    for d in (models_dir, horse_pbr_dir, textures_dir, hdri_dir, preview_dir):
        os.makedirs(d, exist_ok=True)

    t0 = time.time()
    print("=" * 68)
    print(f" JOCKEY EYE — Colab × Blender {bpy.app.version_string} Asset Factory")
    print(f" Quality: {quality} | WorkDir: {work_dir}")
    print("=" * 68)

    bake_ao = True

    # 1. Horse 2K PBR Cycles Bake (Normal + AO + Roughness + Cavity)
    print("\n[1/6] Baking 2K Horse Muscle/Vein/Fur PBR Maps ...")
    tex_horse = 2048 if quality == 'ULTRA' else 1024
    build_horse_pbr.main(horse_glb, horse_pbr_dir, preview_dir, tex_size=tex_horse, quality=quality)

    # 2. G1 Mega Grandstand & Luxury Paddock Ring
    print("\n[2/6] Building G1 Mega Grandstand & Paddock Ring GLBs ...")
    build_stadium.build_grandstand(os.path.join(models_dir, 'grandstand.glb'), bake_ao=bake_ao)
    build_stadium.build_paddock_ring(os.path.join(models_dir, 'paddock_ring.glb'), bake_ao=bake_ao)

    # 3. Starting Gate, Iconic G1 Finish Monument & Turf Vision Jumbotron
    print("\n[3/6] Building Starting Gate, Goal Tower & Jumbotron GLBs ...")
    build_gate_goal.build_starting_gate(os.path.join(models_dir, 'starting_gate.glb'), bake_ao=bake_ao)
    build_gate_goal.build_goal_tower(os.path.join(models_dir, 'goal_tower.glb'), bake_ao=bake_ao)
    build_gate_goal.build_jumbotron(os.path.join(models_dir, 'jumbotron.glb'), bake_ao=bake_ao)

    # 4. Sculpted Racing Tack, Botanical Trees & Stadium Night Floodlight Tower
    print("\n[4/6] Building Racing Tack, Botanical Trees & Floodlight Tower GLBs ...")
    build_tack_foliage.build_racing_tack(os.path.join(models_dir, 'racing_tack.glb'))
    build_tack_foliage.build_stadium_trees(os.path.join(models_dir, 'stadium_trees.glb'), bake_ao=bake_ao)
    build_tack_foliage.build_light_tower(os.path.join(models_dir, 'light_tower.glb'), bake_ao=bake_ao)

    # 5. Cycles 3D-Blade Turf PBR, Harrowed Dirt PBR & 360° Nishita Skyboxes
    print("\n[5/6] Rendering Cycles Turf/Dirt PBR Textures & 360° Skyboxes ...")
    tex_ground = 1024 if quality == 'ULTRA' else 512
    sky_w = 2048 if quality == 'ULTRA' else 1024
    build_textures_hdri.build_turf_textures(textures_dir, size=tex_ground, quality=quality)
    build_textures_hdri.build_dirt_textures(textures_dir, size=tex_ground, quality=quality)
    build_textures_hdri.build_skyboxes(hdri_dir, width=sky_w, quality=quality)

    # 6. Hero Preview Render + Manifest + Zip
    print("\n[6/6] Rendering Stadium Preview & Packaging jockey_eye_assets.zip ...")
    render_stadium_preview(models_dir, os.path.join(preview_dir, 'preview_stadium.png'))

    elapsed = time.time() - t0
    manifest = write_manifest(assets_dir, quality, elapsed)
    zip_path = os.path.join(work_dir, 'jockey_eye_assets.zip')
    package_zip(assets_dir, zip_path)

    print("\n" + "=" * 68)
    print(f" COMPLETE in {elapsed:.1f}s! Assets ready: {zip_path}")
    print(f" Models: {len(manifest['models'])} | Horse PBR: {len(manifest['horse_pbr'])} | Textures: {len(manifest['textures'])} | HDRI: {len(manifest['hdri'])}")
    print("=" * 68)


if __name__ == '__main__':
    main()
