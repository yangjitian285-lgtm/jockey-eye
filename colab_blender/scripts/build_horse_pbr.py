"""
Builds Cycles-baked 2K PBR detail maps directly onto JOCKEY EYE's existing rigged horse GLB UV!
Outputs:
  assets/horse_pbr/horse_normal.png     (2048x2048 Tangent-Space Muscle + Tendon + Vein + Coat Fur Normal)
  assets/horse_pbr/horse_ao.png         (2048x2048 Raytraced Cycles Ambient Occlusion)
  assets/horse_pbr/horse_roughness.png  (2048x2048 Spatially Varying Coat Roughness)
  assets/horse_pbr/horse_cavity.png     (2048x2048 Curvature / Muscle-Ridge Mask for real-time sweat & sheen)
  previews/preview_horse_pbr.png        (Studio Cycles render preview)
"""
import os
import sys
import math
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common_utils import clear_scene, configure_cycles, set_bsdf_input, save_image


def build_horse_detail_shader(mat):
    """Construct an anatomically-guided procedural coat/muscle/vein/tendon Cycles shader
    that bakes into ultra-detailed normal, roughness, and cavity maps."""
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    out.location = (1100, 0)
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (750, 0)
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # Coordinates
    tc = nt.nodes.new('ShaderNodeTexCoord')
    tc.location = (-1200, 0)
    geom = nt.nodes.new('ShaderNodeNewGeometry')
    geom.location = (-1200, 320)

    # 1. Fine directional brushed hair micro-grain (stretched along horse length)
    map_fur = nt.nodes.new('ShaderNodeMapping')
    map_fur.location = (-950, -80)
    map_fur.inputs['Scale'].default_value = (14.0, 4.5, 14.0)
    nt.links.new(tc.outputs['Object'], map_fur.inputs['Vector'])

    noise_fur = nt.nodes.new('ShaderNodeTexNoise')
    noise_fur.location = (-720, -80)
    noise_fur.inputs['Scale'].default_value = 28.0
    noise_fur.inputs['Detail'].default_value = 10.0
    noise_fur.inputs['Roughness'].default_value = 0.65
    nt.links.new(map_fur.outputs['Vector'], noise_fur.inputs['Vector'])

    # 2. Muscle group / rib / shoulder / croup broad organic relief
    map_mus = nt.nodes.new('ShaderNodeMapping')
    map_mus.location = (-950, -340)
    map_mus.inputs['Scale'].default_value = (2.8, 1.4, 2.2)
    nt.links.new(tc.outputs['Object'], map_mus.inputs['Vector'])

    noise_mus = nt.nodes.new('ShaderNodeTexNoise')
    noise_mus.location = (-720, -340)
    noise_mus.inputs['Scale'].default_value = 3.2
    noise_mus.inputs['Detail'].default_value = 4.0
    noise_mus.inputs['Roughness'].default_value = 0.45
    noise_mus.inputs['Distortion'].default_value = 0.65
    nt.links.new(map_mus.outputs['Vector'], noise_mus.inputs['Vector'])

    # 3. Subcutaneous vein ridges (Voronoi Distance-to-Edge inverted -> raised thin veins)
    vor_vein = nt.nodes.new('ShaderNodeTexVoronoi')
    vor_vein.location = (-720, -600)
    vor_vein.feature = 'DISTANCE_TO_EDGE'
    vor_vein.inputs['Scale'].default_value = 14.0
    nt.links.new(tc.outputs['Object'], vor_vein.inputs['Vector'])

    vein_ramp = nt.nodes.new('ShaderNodeValToRGB')
    vein_ramp.location = (-460, -600)
    vein_ramp.color_ramp.elements[0].position = 0.0
    vein_ramp.color_ramp.elements[0].color = (1.0, 1.0, 1.0, 1.0)
    vein_ramp.color_ramp.elements[1].position = 0.045
    vein_ramp.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
    nt.links.new(vor_vein.outputs['Distance'], vein_ramp.inputs['Fac'])

    # Mask veins slightly so they cluster organically (flanks, neck, forearms)
    vein_mask = nt.nodes.new('ShaderNodeTexNoise')
    vein_mask.location = (-720, -820)
    vein_mask.inputs['Scale'].default_value = 2.5
    vein_mask.inputs['Detail'].default_value = 2.0
    nt.links.new(tc.outputs['Object'], vein_mask.inputs['Vector'])

    vein_mul = nt.nodes.new('ShaderNodeMath')
    vein_mul.operation = 'MULTIPLY'
    vein_mul.location = (-200, -620)
    nt.links.new(vein_ramp.outputs['Color'], vein_mul.inputs[0])
    nt.links.new(vein_mask.outputs['Fac'], vein_mul.inputs[1])

    # Combine Bump layers: broad muscle -> veins -> fine directional hair coat
    bump_mus = nt.nodes.new('ShaderNodeBump')
    bump_mus.location = (60, -300)
    bump_mus.inputs['Strength'].default_value = 0.24
    bump_mus.inputs['Distance'].default_value = 0.015
    nt.links.new(noise_mus.outputs['Fac'], bump_mus.inputs['Height'])

    bump_vein = nt.nodes.new('ShaderNodeBump')
    bump_vein.location = (280, -340)
    bump_vein.inputs['Strength'].default_value = 0.14
    bump_vein.inputs['Distance'].default_value = 0.004
    nt.links.new(vein_mul.outputs['Value'], bump_vein.inputs['Height'])
    nt.links.new(bump_mus.outputs['Normal'], bump_vein.inputs['Normal'])

    bump_fur = nt.nodes.new('ShaderNodeBump')
    bump_fur.location = (500, -260)
    bump_fur.inputs['Strength'].default_value = 0.28
    bump_fur.inputs['Distance'].default_value = 0.0025
    nt.links.new(noise_fur.outputs['Fac'], bump_fur.inputs['Height'])
    nt.links.new(bump_vein.outputs['Normal'], bump_fur.inputs['Normal'])
    nt.links.new(bump_fur.outputs['Normal'], bsdf.inputs['Normal'])

    # Spatially varying roughness (glossy musculature vs slightly rougher flanks/lower legs)
    r_map = nt.nodes.new('ShaderNodeMapRange')
    r_map.location = (220, -40)
    r_map.inputs['From Min'].default_value = 0.25
    r_map.inputs['From Max'].default_value = 0.75
    r_map.inputs['To Min'].default_value = 0.34
    r_map.inputs['To Max'].default_value = 0.58
    nt.links.new(noise_fur.outputs['Fac'], r_map.inputs['Value'])
    nt.links.new(r_map.outputs['Result'], bsdf.inputs['Roughness'])

    # Curvature / Pointiness for cavity map (muscle ridges bright, creases dark)
    cav_ramp = nt.nodes.new('ShaderNodeValToRGB')
    cav_ramp.location = (-220, 320)
    cav_ramp.color_ramp.elements[0].position = 0.44
    cav_ramp.color_ramp.elements[0].color = (0.05, 0.05, 0.05, 1.0)
    cav_ramp.color_ramp.elements[1].position = 0.56
    cav_ramp.color_ramp.elements[1].color = (0.95, 0.95, 0.95, 1.0)
    nt.links.new(geom.outputs['Pointiness'], cav_ramp.inputs['Fac'])

    # Blend subtle muscle noise into cavity mask
    cav_mix = nt.nodes.new('ShaderNodeMix')
    cav_mix.data_type = 'RGBA'
    cav_mix.location = (120, 280)
    cav_mix.inputs['Factor'].default_value = 0.35
    nt.links.new(cav_ramp.outputs['Color'], cav_mix.inputs[6])
    nt.links.new(noise_mus.outputs['Fac'], cav_mix.inputs[7])

    # Default base color (rich bay chestnut for preview render)
    set_bsdf_input(bsdf, 'Base Color', (0.28, 0.11, 0.04, 1.0))
    set_bsdf_input(bsdf, ('Coat Weight', 'Clearcoat'), 0.25)
    set_bsdf_input(bsdf, ('Coat Roughness', 'Clearcoat Roughness'), 0.32)

    return nt, bsdf, out, cav_mix


def bake_map(obj, img_name, size, bake_type, colorspace='Non-Color', samples=32):
    """Bake a single Cycles pass into a new image bound on all materials of obj."""
    scene = bpy.context.scene
    scene.cycles.samples = samples
    img = bpy.data.images.new(img_name, width=size, height=size, alpha=False)
    img.colorspace_settings.name = colorspace

    # Attach active image texture node to EVERY material on the mesh so Cycles bakes all UV islands
    bake_nodes = []
    for mat in obj.data.materials:
        if not mat or not mat.use_nodes:
            continue
        nt = mat.node_tree
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = img
        tex.location = (900, -450)
        for n in nt.nodes:
            n.select = False
        tex.select = True
        nt.nodes.active = tex
        bake_nodes.append((nt, tex))

    bpy.context.view_layer.objects.active = obj
    for o in bpy.context.selected_objects:
        o.select_set(False)
    obj.select_set(True)

    scene.render.bake.target = 'IMAGE_TEXTURES'
    scene.render.bake.margin = 16
    scene.render.bake.use_clear = True
    if bake_type == 'NORMAL':
        scene.render.bake.normal_space = 'TANGENT'

    bpy.ops.object.bake(type=bake_type)

    # Clean up temporary bake target nodes
    for nt, tex in bake_nodes:
        nt.nodes.remove(tex)
    return img


def render_horse_preview(horse_obj, out_path):
    """Render a dramatic studioCycles preview of the baked horse."""
    scene = bpy.context.scene
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 640
    scene.cycles.samples = 48

    # World dark studio
    world = bpy.data.worlds.new('HorseStudio')
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs['Color'].default_value = (0.015, 0.02, 0.028, 1.0)
        bg.inputs['Strength'].default_value = 0.8
    scene.world = world

    # Compute bounding box in world space
    bpy.context.view_layer.update()
    pts = [horse_obj.matrix_world @ Vector(c) for c in horse_obj.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    ctr = (mn + mx) * 0.5
    rad = (mx - mn).length * 0.5

    # Studio 3-point lighting
    def add_light(name, ltype, loc, energy, color, size=2.0):
        ld = bpy.data.lights.new(name, type=ltype)
        ld.energy = energy
        ld.color = color
        if ltype == 'AREA':
            ld.size = size
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = loc
        direction = ctr - lo.location
        lo.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        return lo

    add_light('Key', 'AREA', ctr + Vector((rad * 2.2, -rad * 1.8, rad * 1.6)), 350 * rad, (1.0, 0.92, 0.82), rad * 1.2)
    add_light('Rim', 'AREA', ctr + Vector((-rad * 2.0, rad * 1.6, rad * 1.4)), 240 * rad, (0.65, 0.82, 1.0), rad * 1.0)
    add_light('Kicker', 'AREA', ctr + Vector((rad * 1.5, rad * 2.0, rad * 0.4)), 140 * rad, (1.0, 0.8, 0.55), rad * 0.8)

    cam_d = bpy.data.cameras.new('PreviewCam')
    cam_d.lens = 55
    cam = bpy.data.objects.new('PreviewCam', cam_d)
    bpy.context.collection.objects.link(cam)
    cam.location = ctr + Vector((rad * 2.1, -rad * 1.15, rad * 0.25))
    cam.rotation_euler = (ctr - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print(f"[Preview] Horse PBR preview -> {out_path}")


def main(horse_glb_path, out_dir, preview_dir=None, tex_size=2048, quality='ULTRA'):
    if not os.path.exists(horse_glb_path):
        print(f"[Skip] horse_base.glb not found at {horse_glb_path}")
        return False

    clear_scene()
    configure_cycles(samples=64 if quality == 'ULTRA' else 24)

    print(f"[HorsePBR] Importing {horse_glb_path} ...")
    bpy.ops.import_scene.gltf(filepath=horse_glb_path)

    horse_obj = None
    for obj in bpy.data.objects:
        if obj.type == 'MESH' and len(obj.data.polygons) > 1000:
            horse_obj = obj
            break
    if horse_obj is None:
        print("[Error] No horse mesh found in GLB!")
        return False

    print(f"[HorsePBR] Target mesh: {horse_obj.name} ({len(horse_obj.data.polygons)} tris)")
    # Reset armature to rest pose so AO and normal baking are symmetric & clean
    for obj in bpy.data.objects:
        if obj.type == 'ARMATURE':
            obj.data.pose_position = 'REST'
    bpy.context.view_layer.update()

    # Replace body shader with our Cycles muscle+vein+fur detail graph
    body_mat = None
    cav_nodes = []
    for mat in horse_obj.data.materials:
        if mat and ('body' in mat.name.lower() or len(horse_obj.data.materials) == 1):
            body_mat = mat
            nt, bsdf, out, cav_mix = build_horse_detail_shader(mat)
            cav_nodes.append((nt, bsdf, out, cav_mix))

    if body_mat is None and horse_obj.data.materials:
        nt, bsdf, out, cav_mix = build_horse_detail_shader(horse_obj.data.materials[0])
        cav_nodes.append((nt, bsdf, out, cav_mix))

    os.makedirs(out_dir, exist_ok=True)
    ao_samples = 64 if quality == 'ULTRA' else 24

    # 1. Bake Normal Map (Tangent Space)
    print(f"[HorsePBR] Baking {tex_size}x{tex_size} Normal Map ...")
    img_nrm = bake_map(horse_obj, 'horse_normal', tex_size, 'NORMAL', 'Non-Color', samples=16)
    save_image(img_nrm, os.path.join(out_dir, 'horse_normal.png'), 'PNG')

    # 2. Bake Raytraced Cycles Ambient Occlusion
    print(f"[HorsePBR] Baking {tex_size}x{tex_size} Cycles AO ({ao_samples} samples) ...")
    img_ao = bake_map(horse_obj, 'horse_ao', tex_size, 'AO', 'Non-Color', samples=ao_samples)
    save_image(img_ao, os.path.join(out_dir, 'horse_ao.png'), 'PNG')

    # 3. Bake Roughness Map
    print(f"[HorsePBR] Baking {tex_size}x{tex_size} Roughness Map ...")
    img_rgh = bake_map(horse_obj, 'horse_roughness', tex_size, 'ROUGHNESS', 'Non-Color', samples=8)
    save_image(img_rgh, os.path.join(out_dir, 'horse_roughness.png'), 'PNG')

    # 4. Bake Cavity / Muscle-Ridge Mask via Emit pass
    print(f"[HorsePBR] Baking {tex_size}x{tex_size} Cavity / Muscle Mask ...")
    emit_links = []
    for nt, bsdf, out, cav_mix in cav_nodes:
        em = nt.nodes.new('ShaderNodeEmission')
        em.location = (800, 260)
        nt.links.new(cav_mix.outputs[2], em.inputs['Color'])
        nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
        emit_links.append((nt, bsdf, out, em))

    img_cav = bake_map(horse_obj, 'horse_cavity', tex_size, 'EMIT', 'Non-Color', samples=8)
    save_image(img_cav, os.path.join(out_dir, 'horse_cavity.png'), 'PNG')

    # Restore BSDF for studio preview render
    for nt, bsdf, out, em in emit_links:
        nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
        nt.nodes.remove(em)

    if preview_dir:
        render_horse_preview(horse_obj, os.path.join(preview_dir, 'preview_horse_pbr.png'))

    return True


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    glb_in = argv[0] if len(argv) > 0 else 'horse_base.glb'
    out_dir = argv[1] if len(argv) > 1 else 'assets/horse_pbr'
    prev_dir = argv[2] if len(argv) > 2 else 'previews'
    size = int(argv[3]) if len(argv) > 3 else 2048
    qual = argv[4] if len(argv) > 4 else 'ULTRA'
    main(glb_in, out_dir, prev_dir, size, qual)
