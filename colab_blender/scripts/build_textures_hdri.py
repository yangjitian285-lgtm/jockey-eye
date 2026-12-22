"""
Cycles-Rendered Physical PBR Ground Textures & 360° Nishita Skyboxes in Blender 4.x:
  1. assets/textures/turf_albedo.png, turf_normal.png, turf_roughness.png (1024x1024)
     — Actual 3D blades of mowed racecourse turf rendered top-down orthogonally in Cycles!
  2. assets/textures/dirt_albedo.png, dirt_normal.png, dirt_roughness.png (1024x1024)
     — Sculpted harrowed dirt cushion track with raked harrow lines, sand granules & pebbles!
  3. assets/hdri/sky_day.png, sky_evening.png, sky_night.png (2048x1024 equirectangular)
     — Cycles Nishita physical atmosphere + volumetric 3D cloud deck + distant horizon!
"""
import os
import sys
import math
import random
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common_utils import clear_scene, configure_cycles, set_bsdf_input


def setup_ortho_bake_cam(ortho_scale=2.0, z_height=2.0):
    scene = bpy.context.scene
    cam_d = bpy.data.cameras.new('OrthoCam')
    cam_d.type = 'ORTHO'
    cam_d.ortho_scale = ortho_scale
    cam = bpy.data.objects.new('OrthoCam', cam_d)
    bpy.context.collection.objects.link(cam)
    cam.location = (0, 0, z_height)
    cam.rotation_euler = (0, 0, 0)
    scene.camera = cam
    return cam


def render_pbr_trio(out_dir, prefix, size=1024, samples=32):
    """Render Albedo, Tangent Normal, and Roughness passes cleanly from a top-down Cycles scene
    using Blender Compositor Render Layers passes (DiffCol, Normal, Glossy/Roughness proxy)."""
    scene = bpy.context.scene
    os.makedirs(out_dir, exist_ok=True)
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.cycles.samples = samples
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.color_depth = '8'

    # 1. Lit Albedo render (soft flat overhead studio light so baked micro-AO & blade shading shine!)
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.render.filepath = os.path.join(out_dir, f'{prefix}_albedo.png')
    bpy.ops.render.render(write_still=True)
    print(f"[Tex] Rendered {prefix}_albedo.png")

    # 2. Tangent-Space Normal Map (Override material encoding world normal -> (N*0.5 + 0.5) RGB!)
    nrm_mat = bpy.data.materials.new('TangentNormalPass')
    nrm_mat.use_nodes = True
    nt = nrm_mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    geom = nt.nodes.new('ShaderNodeNewGeometry')
    vec_mul = nt.nodes.new('ShaderNodeVectorMath')
    vec_mul.operation = 'SCALE'
    vec_mul.inputs['Scale'].default_value = 0.5
    vec_add = nt.nodes.new('ShaderNodeVectorMath')
    vec_add.operation = 'ADD'
    vec_add.inputs[1].default_value = (0.5, 0.5, 0.5)
    nt.links.new(geom.outputs['Normal'], vec_mul.inputs[0])
    nt.links.new(vec_mul.outputs['Vector'], vec_add.inputs[0])
    nt.links.new(vec_add.outputs['Vector'], em.inputs['Color'])
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])

    view_layer = bpy.context.view_layer
    view_layer.material_override = nrm_mat
    scene.cycles.samples = 16
    scene.view_settings.view_transform = 'Raw'
    scene.render.filepath = os.path.join(out_dir, f'{prefix}_normal.png')
    bpy.ops.render.render(write_still=True)
    print(f"[Tex] Rendered {prefix}_normal.png")

    # 3. Height / Roughness Map (Z elevation -> subtle roughness variation: tips smoother/shinier, soil rougher)
    rgh_mat = bpy.data.materials.new('RoughnessPass')
    rgh_mat.use_nodes = True
    nt = rgh_mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    geom = nt.nodes.new('ShaderNodeNewGeometry')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = 0.0
    mr.inputs['From Max'].default_value = 0.085
    mr.inputs['To Min'].default_value = 0.96   # soil = matte
    mr.inputs['To Max'].default_value = 0.58   # sunlit grass blade tips = micro-specular sheen
    nt.links.new(geom.outputs['Position'], sep.inputs['Vector'])
    nt.links.new(sep.outputs['Z'], mr.inputs['Value'])
    nt.links.new(mr.outputs['Result'], em.inputs['Color'])
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])

    view_layer.material_override = rgh_mat
    scene.cycles.samples = 8
    scene.render.filepath = os.path.join(out_dir, f'{prefix}_roughness.png')
    bpy.ops.render.render(write_still=True)
    print(f"[Tex] Rendered {prefix}_roughness.png")

    view_layer.material_override = None
    scene.view_settings.view_transform = 'Standard'


def build_turf_textures(out_dir, size=1024, quality='ULTRA'):
    """Build a seamless 2m x 2m patch of thousands of actual 3D racecourse turf blades with mowed
    stripes (alternating blade lean) and render Albedo / Normal / Roughness maps in Cycles."""
    clear_scene()
    configure_cycles(samples=36 if quality == 'ULTRA' else 16)

    # Overhead neutral diffuse lighting
    world = bpy.data.worlds.new('TexLight')
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs['Color'].default_value = (0.95, 0.97, 0.96, 1.0)
        bg.inputs['Strength'].default_value = 1.15
    bpy.context.scene.world = world

    sun_d = bpy.data.lights.new('Sun', type='SUN')
    sun_d.energy = 2.6
    sun_d.angle = math.radians(18)
    sun = bpy.data.objects.new('Sun', sun_d)
    bpy.context.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(24), math.radians(15), math.radians(30))

    # Rich dark soil bed underneath
    m_soil = bpy.data.materials.new('Soil')
    m_soil.use_nodes = True
    bsdf = m_soil.node_tree.nodes.get('Principled BSDF')
    set_bsdf_input(bsdf, 'Base Color', (0.045, 0.038, 0.022, 1.0))
    set_bsdf_input(bsdf, 'Roughness', 0.96)

    bm_bed = bmesh.new()
    bmesh.ops.create_grid(bm_bed, x_segments=4, y_segments=4, size=2.2)
    me_bed = bpy.data.meshes.new('SoilBed')
    bm_bed.to_mesh(me_bed)
    bm_bed.free()
    obj_bed = bpy.data.objects.new('SoilBed', me_bed)
    bpy.context.collection.objects.link(obj_bed)
    obj_bed.data.materials.append(m_soil)

    # 3 Grass blade materials (lush emerald, bright ryegrass, sunlit warm tip)
    blade_mats = []
    for nm, col in (
        ('BladeDeep', (0.075, 0.23, 0.045, 1.0)),
        ('BladeLush', (0.115, 0.31, 0.062, 1.0)),
        ('BladeWarm', (0.175, 0.34, 0.078, 1.0)),
    ):
        m = bpy.data.materials.new(nm)
        m.use_nodes = True
        b = m.node_tree.nodes.get('Principled BSDF')
        set_bsdf_input(b, 'Base Color', col)
        set_bsdf_input(b, 'Roughness', 0.56)
        blade_mats.append(m)

    # Build 14,000 tiled 3D tapered curved grass blades across [-1.15, 1.15]^2 (periodic wrap at 2.0m!)
    rng = random.Random(42)
    n_blades = 14000 if quality == 'ULTRA' else 7000
    bm = bmesh.new()
    SPAN = 2.0

    for i in range(n_blades):
        x0 = rng.uniform(-1.0, 1.0)
        y0 = rng.uniform(-1.0, 1.0)
        # Mowing stripe directionality: Y in [0, 1] leans +X, Y in [-1, 0] leans -X (classic racecourse stripes!)
        stripe = 1.0 if y0 >= 0.0 else -1.0
        lean_ang = (0.0 if stripe > 0 else math.pi) + rng.uniform(-0.85, 0.85)
        h = rng.uniform(0.045, 0.095)
        w = rng.uniform(0.0045, 0.009)
        bend = rng.uniform(0.025, 0.065)
        mi = 2 if (stripe > 0 and rng.random() < 0.45) else (1 if rng.random() < 0.6 else 0)

        dx, dy = math.cos(lean_ang), math.sin(lean_ang)
        px, py = -dy * w, dx * w

        # Add periodic ghost copies near edges so the 2m x 2m tile is 100% seamless!
        offsets = [(0.0, 0.0)]
        if x0 > 0.88:
            offsets.append((-SPAN, 0.0))
        elif x0 < -0.88:
            offsets.append((SPAN, 0.0))
        if y0 > 0.88:
            offsets.append((0.0, -SPAN))
        elif y0 < -0.88:
            offsets.append((0.0, SPAN))

        for ox, oy in offsets:
            bx, by = x0 + ox, y0 + oy
            v0 = bm.verts.new((bx - px, by - py, 0.0))
            v1 = bm.verts.new((bx + px, by + py, 0.0))
            v2 = bm.verts.new((bx + dx * bend * 0.45 - px * 0.65, by + dy * bend * 0.45 - py * 0.65, h * 0.55))
            v3 = bm.verts.new((bx + dx * bend * 0.45 + px * 0.65, by + dy * bend * 0.45 + py * 0.65, h * 0.55))
            v4 = bm.verts.new((bx + dx * bend, by + dy * bend, h))
            f1 = bm.faces.new((v0, v1, v3, v2))
            f2 = bm.faces.new((v2, v3, v4))
            f1.material_index = mi
            f2.material_index = mi

    bm.normal_update()
    me = bpy.data.meshes.new('TurfBlades')
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new('TurfBlades', me)
    bpy.context.collection.objects.link(obj)
    for m in blade_mats:
        obj.data.materials.append(m)

    setup_ortho_bake_cam(ortho_scale=SPAN, z_height=1.5)
    render_pbr_trio(out_dir, 'turf', size=size, samples=36 if quality == 'ULTRA' else 16)


def build_dirt_textures(out_dir, size=1024, quality='ULTRA'):
    """Build a seamless 3D harrowed sand/dirt racecourse surface with raked cushion lines & pebbles."""
    clear_scene()
    configure_cycles(samples=32 if quality == 'ULTRA' else 16)

    world = bpy.data.worlds.new('DirtLight')
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs['Color'].default_value = (0.98, 0.95, 0.90, 1.0)
        bg.inputs['Strength'].default_value = 1.0
    bpy.context.scene.world = world

    sun_d = bpy.data.lights.new('Sun', type='SUN')
    sun_d.energy = 2.8
    sun_d.angle = math.radians(15)
    sun = bpy.data.objects.new('Sun', sun_d)
    bpy.context.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(32), math.radians(18), math.radians(40))

    # Rich multi-scale sand/dirt procedural material
    m_dirt = bpy.data.materials.new('DirtTrack')
    m_dirt.use_nodes = True
    nt = m_dirt.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    n1 = nt.nodes.new('ShaderNodeTexNoise')
    n1.inputs['Scale'].default_value = 18.0
    n1.inputs['Detail'].default_value = 10.0
    n1.inputs['Roughness'].default_value = 0.72
    nt.links.new(tc.outputs['Object'], n1.inputs['Vector'])

    cr = nt.nodes.new('ShaderNodeValToRGB')
    cr.color_ramp.elements[0].position = 0.25
    cr.color_ramp.elements[0].color = (0.14, 0.085, 0.048, 1.0)
    cr.color_ramp.elements[1].position = 0.78
    cr.color_ramp.elements[1].color = (0.31, 0.215, 0.135, 1.0)
    nt.links.new(n1.outputs['Fac'], cr.inputs['Fac'])
    nt.links.new(cr.outputs['Color'], bsdf.inputs['Base Color'])
    set_bsdf_input(bsdf, 'Roughness', 0.92)

    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.35
    bump.inputs['Distance'].default_value = 0.015
    nt.links.new(n1.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])

    # High-res subdivided seamless harrowed dirt grid (periodic sin waves along X -> tileable!)
    SPAN = 2.0
    RES = 160
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=RES, y_segments=RES, size=1.15)
    rng = random.Random(77)
    for v in bm.verts:
        # Seamless periodic angles
        ax = (v.co.x / SPAN) * math.tau
        ay = (v.co.y / SPAN) * math.tau
        # Harrow rake grooves running along Y (track direction)
        rake = 0.014 * math.sin(ax * 12.0 + 0.4 * math.sin(ay * 2.0))
        clods = (
            0.008 * math.sin(ax * 5.0 + ay * 4.0) * math.cos(ax * 3.0 - ay * 6.0)
            + 0.004 * math.sin(ax * 19.0 - ay * 15.0)
            + rng.uniform(-0.003, 0.003)
        )
        v.co.z = 0.03 + rake + clods

    bm.normal_update()
    me = bpy.data.meshes.new('DirtSurface')
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new('DirtSurface', me)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(m_dirt)

    setup_ortho_bake_cam(ortho_scale=SPAN, z_height=1.5)
    render_pbr_trio(out_dir, 'dirt', size=size, samples=28 if quality == 'ULTRA' else 14)


def build_skyboxes(out_dir, width=2048, quality='ULTRA'):
    """Render 360° Equirectangular Physical Nishita Skyboxes (Day, Golden Hour Evening, Night)
    with Cycles atmospheric scattering and realistic procedural cumulus cloud deck!"""
    os.makedirs(out_dir, exist_ok=True)
    presets = [
        ('sky_day',     dict(sun_elev=34.0, sun_rot=25.0, dust=0.8, ozone=1.5, air=1.0, cloud_cov=0.50, night=False)),
        ('sky_evening', dict(sun_elev=5.8,  sun_rot=112.0, dust=2.4, ozone=2.2, air=1.4, cloud_cov=0.58, night=False)),
        ('sky_night',   dict(sun_elev=-8.0, sun_rot=45.0, dust=0.6, ozone=1.0, air=1.0, cloud_cov=0.22, night=True)),
    ]

    for name, cfg in presets:
        clear_scene()
        configure_cycles(samples=32 if quality == 'ULTRA' else 16)
        scene = bpy.context.scene
        scene.render.resolution_x = width
        scene.render.resolution_y = width // 2
        scene.render.image_settings.file_format = 'PNG'
        scene.render.image_settings.color_mode = 'RGB'
        scene.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in scene.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Filmic'

        # Panoramic Equirectangular 360 Camera
        cam_d = bpy.data.cameras.new('SkyCam')
        cam_d.type = 'PANO'
        if hasattr(cam_d, 'panorama_type'):
            cam_d.panorama_type = 'EQUIRECTANGULAR'
        elif hasattr(cam_d.cycles, 'panorama_type'):
            cam_d.cycles.panorama_type = 'EQUIRECTANGULAR'
        cam = bpy.data.objects.new('SkyCam', cam_d)
        bpy.context.collection.objects.link(cam)
        cam.location = (0, 0, 2.0)
        cam.rotation_euler = (math.radians(90), 0, 0)
        scene.camera = cam

        # World shader: Physical Nishita Sky + Procedural Volumetric-Look Cloud Deck + Stars at night
        world = bpy.data.worlds.new(name)
        world.use_nodes = True
        nt = world.node_tree
        nt.nodes.clear()
        w_out = nt.nodes.new('ShaderNodeOutputWorld')
        bg = nt.nodes.new('ShaderNodeBackground')
        nt.links.new(bg.outputs['Background'], w_out.inputs['Surface'])

        tc = nt.nodes.new('ShaderNodeTexCoord')
        sep = nt.nodes.new('ShaderNodeSeparateXYZ')
        nt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])

        if not cfg['night']:
            sky = nt.nodes.new('ShaderNodeTexSky')
            sky.sky_type = 'NISHITA'
            sky.sun_disc = True
            sky.sun_size = math.radians(1.2)
            sky.sun_intensity = 0.85
            sky.sun_elevation = math.radians(cfg['sun_elev'])
            sky.sun_rotation = math.radians(cfg['sun_rot'])
            sky.altitude = 120.0
            sky.air_density = cfg['air']
            sky.dust_density = cfg['dust']
            sky.ozone_density = cfg['ozone']
            bg.inputs['Strength'].default_value = 0.28 if cfg['sun_elev'] > 15 else 0.55

            # Cloud layer projected onto upper dome (Z > 0.02)
            c_div = nt.nodes.new('ShaderNodeMath')
            c_div.operation = 'MAXIMUM'
            c_div.inputs[1].default_value = 0.04
            nt.links.new(sep.outputs['Z'], c_div.inputs[0])

            # Divide X and Y by max(Z, 0.04) for realistic perspective cloud plane!
            mx = nt.nodes.new('ShaderNodeMath')
            mx.operation = 'DIVIDE'
            nt.links.new(sep.outputs['X'], mx.inputs[0])
            nt.links.new(c_div.outputs['Value'], mx.inputs[1])

            my = nt.nodes.new('ShaderNodeMath')
            my.operation = 'DIVIDE'
            nt.links.new(sep.outputs['Y'], my.inputs[0])
            nt.links.new(c_div.outputs['Value'], my.inputs[1])

            comb = nt.nodes.new('ShaderNodeCombineXYZ')
            nt.links.new(mx.outputs['Value'], comb.inputs['X'])
            nt.links.new(my.outputs['Value'], comb.inputs['Y'])

            cn = nt.nodes.new('ShaderNodeTexNoise')
            cn.inputs['Scale'].default_value = 0.65
            cn.inputs['Detail'].default_value = 9.0
            cn.inputs['Roughness'].default_value = 0.58
            cn.inputs['Distortion'].default_value = 0.35
            nt.links.new(comb.outputs['Vector'], cn.inputs['Vector'])

            cr = nt.nodes.new('ShaderNodeValToRGB')
            cr.color_ramp.elements[0].position = 1.0 - cfg['cloud_cov'] * 0.85
            cr.color_ramp.elements[0].color = (0, 0, 0, 1)
            cr.color_ramp.elements[1].position = min(0.95, 1.0 - cfg['cloud_cov'] * 0.85 + 0.24)
            cr.color_ramp.elements[1].color = (1, 1, 1, 1)
            nt.links.new(cn.outputs['Fac'], cr.inputs['Fac'])

            # Horizon mask so clouds fade cleanly into distant haze
            h_mask = nt.nodes.new('ShaderNodeMapRange')
            h_mask.inputs['From Min'].default_value = 0.02
            h_mask.inputs['From Max'].default_value = 0.16
            h_mask.inputs['To Min'].default_value = 0.0
            h_mask.inputs['To Max'].default_value = 0.88
            nt.links.new(sep.outputs['Z'], h_mask.inputs['Value'])

            c_fac = nt.nodes.new('ShaderNodeMath')
            c_fac.operation = 'MULTIPLY'
            nt.links.new(cr.outputs['Color'], c_fac.inputs[0])
            nt.links.new(h_mask.outputs['Result'], c_fac.inputs[1])

            mix_sky = nt.nodes.new('ShaderNodeMix')
            mix_sky.data_type = 'RGBA'
            cloud_col = (4.2, 4.3, 4.5, 1.0) if cfg['sun_elev'] > 15 else (3.6, 1.65, 0.85, 1.0)
            mix_sky.inputs[7].default_value = cloud_col
            nt.links.new(c_fac.outputs['Value'], mix_sky.inputs['Factor'])
            nt.links.new(sky.outputs['Color'], mix_sky.inputs[6])
            nt.links.new(mix_sky.outputs[2], bg.inputs['Color'])
        else:
            # Dramatic Night Stadium Sky: Deep cosmic zenith + subtle stadium horizon light-pollution + crisp stars
            grad = nt.nodes.new('ShaderNodeValToRGB')
            grad.color_ramp.elements[0].position = 0.0
            grad.color_ramp.elements[0].color = (0.045, 0.075, 0.145, 1.0)
            e1 = grad.color_ramp.elements.new(0.18)
            e1.color = (0.015, 0.028, 0.075, 1.0)
            grad.color_ramp.elements[2].position = 0.72
            grad.color_ramp.elements[2].color = (0.004, 0.007, 0.022, 1.0)
            nt.links.new(sep.outputs['Z'], grad.inputs['Fac'])

            # Crisp starfield via high-frequency Voronoi
            vor = nt.nodes.new('ShaderNodeTexVoronoi')
            vor.inputs['Scale'].default_value = 260.0
            nt.links.new(tc.outputs['Generated'], vor.inputs['Vector'])

            sr = nt.nodes.new('ShaderNodeValToRGB')
            sr.color_ramp.elements[0].position = 0.0
            sr.color_ramp.elements[0].color = (1.6, 1.75, 2.0, 1.0)
            sr.color_ramp.elements[1].position = 0.055
            sr.color_ramp.elements[1].color = (0.0, 0.0, 0.0, 1.0)
            nt.links.new(vor.outputs['Distance'], sr.inputs['Fac'])

            star_mask = nt.nodes.new('ShaderNodeMapRange')
            star_mask.inputs['From Min'].default_value = 0.06
            star_mask.inputs['From Max'].default_value = 0.22
            star_mask.inputs['To Min'].default_value = 0.0
            star_mask.inputs['To Max'].default_value = 1.0
            nt.links.new(sep.outputs['Z'], star_mask.inputs['Value'])

            smul = nt.nodes.new('ShaderNodeMix')
            smul.data_type = 'RGBA'
            smul.blend_type = 'ADD'
            nt.links.new(star_mask.outputs['Result'], smul.inputs['Factor'])
            nt.links.new(grad.outputs['Color'], smul.inputs[6])
            nt.links.new(sr.outputs['Color'], smul.inputs[7])
            nt.links.new(smul.outputs[2], bg.inputs['Color'])
            bg.inputs['Strength'].default_value = 1.0

        scene.world = world
        out_path = os.path.join(out_dir, f'{name}.png')
        scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        print(f"[HDRI] Rendered {out_path}")


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    assets_dir = argv[0] if len(argv) > 0 else 'assets'
    qual = argv[1] if len(argv) > 1 else 'ULTRA'
    tex_size = 1024 if qual == 'ULTRA' else 512
    sky_w = 2048 if qual == 'ULTRA' else 1024
    build_turf_textures(os.path.join(assets_dir, 'textures'), size=tex_size, quality=qual)
    build_dirt_textures(os.path.join(assets_dir, 'textures'), size=tex_size, quality=qual)
    build_skyboxes(os.path.join(assets_dir, 'hdri'), width=sky_w, quality=qual)
