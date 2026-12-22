"""
Shared Blender 4.x utilities for JOCKEY EYE — Colab × Blender Asset Factory.
Handles Cycles GPU/CPU setup, coordinate conversion (Three.js Y-up <-> Blender Z-up),
procedural PBR materials, Cycles AO baking, and glTF 2.0 (.glb) export.
"""
import os
import math
import time
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler


def to_blender(tx, ty, tz):
    """Convert Three.js (X-right, Y-up, Z-forward) to Blender (X-right, Y-back, Z-up).
    Blender's glTF exporter (export_yup=True) maps (bx, by, bz) -> (bx, bz, -by),
    so (tx, -tz, ty) exports back to exact (tx, ty, tz) in Three.js!"""
    return Vector((tx, -tz, ty))


def clear_scene():
    """Reset Blender to a clean empty scene."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1.0
    return scene


def configure_cycles(samples=48, use_denoising=True):
    """Configure Cycles render engine, automatically enabling CUDA/OptiX on Colab GPU if available."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = use_denoising
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3

    device_used = 'CPU'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for compute_type in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
            try:
                prefs.compute_device_type = compute_type
                prefs.get_devices()
                gpu_devices = [d for d in prefs.devices if d.type == compute_type]
                if gpu_devices:
                    for d in prefs.devices:
                        d.use = (d.type == compute_type)
                    scene.cycles.device = 'GPU'
                    device_used = f'GPU ({compute_type}: {gpu_devices[0].name})'
                    break
            except Exception:
                continue
        if device_used == 'CPU':
            scene.cycles.device = 'CPU'
    except Exception:
        scene.cycles.device = 'CPU'

    print(f"[Cycles] Configured device: {device_used}, samples={samples}")
    return device_used


def set_bsdf_input(bsdf, names, value):
    """Version-safe Principled BSDF socket setter for Blender 4.0 - 4.4."""
    if isinstance(names, str):
        names = (names,)
    for n in names:
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return True
    return False


def make_pbr_material(
    name,
    base_color=(0.8, 0.8, 0.8, 1.0),
    metallic=0.0,
    roughness=0.5,
    coat=0.0,
    coat_roughness=0.1,
    emission=None,
    emission_strength=0.0,
    noise_scale=0.0,
    noise_bump=0.0,
    noise_rough_var=0.0,
    noise_color_var=0.0,
    alpha=1.0,
    double_sided=False,
):
    """Create a rich procedural Principled BSDF material that exports cleanly to glTF 2.0."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    out.location = (600, 0)
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.location = (250, 0)
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    if len(base_color) == 3:
        base_color = (*base_color, 1.0)
    set_bsdf_input(bsdf, 'Base Color', base_color)
    set_bsdf_input(bsdf, 'Metallic', metallic)
    set_bsdf_input(bsdf, 'Roughness', roughness)
    if coat > 0.0:
        set_bsdf_input(bsdf, ('Coat Weight', 'Clearcoat'), coat)
        set_bsdf_input(bsdf, ('Coat Roughness', 'Clearcoat Roughness'), coat_roughness)
    if emission is not None and emission_strength > 0.0:
        if len(emission) == 3:
            emission = (*emission, 1.0)
        set_bsdf_input(bsdf, ('Emission Color', 'Emission'), emission)
        set_bsdf_input(bsdf, 'Emission Strength', emission_strength)
    if alpha < 1.0:
        set_bsdf_input(bsdf, 'Alpha', alpha)
        mat.blend_method = 'BLEND'

    if noise_scale > 0.0 and (noise_bump > 0.0 or noise_rough_var > 0.0 or noise_color_var > 0.0):
        tc = nt.nodes.new('ShaderNodeTexCoord')
        tc.location = (-600, 0)
        noise = nt.nodes.new('ShaderNodeTexNoise')
        noise.location = (-380, 0)
        noise.inputs['Scale'].default_value = noise_scale
        noise.inputs['Detail'].default_value = 6.0
        noise.inputs['Roughness'].default_value = 0.6
        nt.links.new(tc.outputs['Object'], noise.inputs['Vector'])

        if noise_color_var > 0.0:
            mix = nt.nodes.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            mix.location = (-80, 180)
            mix.inputs['Factor'].default_value = noise_color_var
            c_dark = tuple(max(0.0, c * 0.78) for c in base_color[:3]) + (1.0,)
            c_light = tuple(min(1.0, c * 1.15) for c in base_color[:3]) + (1.0,)
            mix.inputs[6].default_value = c_dark
            mix.inputs[7].default_value = c_light
            nt.links.new(noise.outputs['Fac'], mix.inputs['Factor'])
            nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])

        if noise_rough_var > 0.0:
            mr = nt.nodes.new('ShaderNodeMapRange')
            mr.location = (-80, -40)
            mr.inputs['To Min'].default_value = max(0.04, roughness - noise_rough_var)
            mr.inputs['To Max'].default_value = min(0.98, roughness + noise_rough_var)
            nt.links.new(noise.outputs['Fac'], mr.inputs['Value'])
            nt.links.new(mr.outputs['Result'], bsdf.inputs['Roughness'])

        if noise_bump > 0.0:
            bump = nt.nodes.new('ShaderNodeBump')
            bump.location = (-40, -240)
            bump.inputs['Strength'].default_value = noise_bump
            bump.inputs['Distance'].default_value = 0.02
            nt.links.new(noise.outputs['Fac'], bump.inputs['Height'])
            nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])

    return mat


def add_mesh_object(name, bm, material=None, parent=None, smooth=False):
    """Create a Blender object from a bmesh, assign material & shading, and link to scene."""
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()

    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if material is not None:
        if isinstance(material, list):
            for m in material:
                obj.data.materials.append(m)
        else:
            obj.data.materials.append(material)
    if parent is not None:
        obj.parent = parent
    return obj


def add_box(bm, center_three, size_three, rot_euler_blender=None, mat_index=0, bevel=0.0):
    """Add a box positioned in Three.js coordinates (cx, cy, cz) with size (sx, sy, sz)."""
    c = to_blender(*center_three)
    sx, sy, sz = size_three[0], size_three[2], size_three[1]
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res['verts']
    mat = Matrix.Diagonal((sx, sy, sz, 1.0))
    if rot_euler_blender is not None:
        mat = rot_euler_blender.to_matrix().to_4x4() @ mat
    mat = Matrix.Translation(c) @ mat
    bmesh.ops.transform(bm, matrix=mat, verts=verts)

    faces = list({f for v in verts for f in v.link_faces})
    for f in faces:
        f.material_index = mat_index

    if bevel > 0.0:
        edges = list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    return verts


def add_cylinder(bm, p0_three, p1_three, r0, r1=None, segments=12, mat_index=0, cap_ends=True):
    """Add a cylinder spanning between two Three.js world points."""
    if r1 is None:
        r1 = r0
    a = to_blender(*p0_three)
    b = to_blender(*p1_three)
    dv = b - a
    length = dv.length
    if length < 1e-5:
        return []
    mid = (a + b) * 0.5
    q = Vector((0, 0, 1)).rotation_difference(dv.normalized())
    res = bmesh.ops.create_cone(
        bm,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=segments,
        radius1=r0,
        radius2=r1,
        depth=length,
    )
    verts = res['verts']
    mat = Matrix.Translation(mid) @ q.to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=mat, verts=verts)
    for f in {f for v in verts for f in v.link_faces}:
        f.material_index = mat_index
    return verts


def bake_vertex_ao_to_color(obj, samples=16):
    """Fast Cycles raytraced Ambient Occlusion baked directly into Vertex Colors (COLOR_0)
    so architectural GLBs carry real Cycles soft contact shadows with zero extra texture overhead!"""
    if obj.type != 'MESH' or not obj.data.polygons:
        return
    scene = bpy.context.scene
    old_samples = scene.cycles.samples
    scene.cycles.samples = samples
    bpy.context.view_layer.objects.active = obj
    for o in bpy.context.selected_objects:
        o.select_set(False)
    obj.select_set(True)

    # Create ByteColor attribute named Col
    ca = obj.data.color_attributes.new(name='Col', type='BYTE_COLOR', domain='CORNER')
    obj.data.color_attributes.active_color = ca

    scene.render.bake.target = 'VERTEX_COLORS'
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = False
    try:
        bpy.ops.object.bake(type='AO')
    except Exception as e:
        print(f"[Warn] Vertex AO bake skipped for {obj.name}: {e}")
    scene.cycles.samples = old_samples


def export_glb(filepath, export_textures=True, selected_only=False):
    """Export current scene (or selection) as Y-up glTF 2.0 binary (.glb)."""
    os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)
    kwargs = dict(
        filepath=filepath,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        use_selection=selected_only,
    )
    # Blender 4.2+ uses export_vertex_color='ACTIVE' instead of export_colors
    try:
        bpy.ops.export_scene.gltf(**kwargs, export_vertex_color='ACTIVE')
    except TypeError:
        bpy.ops.export_scene.gltf(**kwargs)
    sz = os.path.getsize(filepath) if os.path.exists(filepath) else 0
    print(f"[Export] {filepath} ({sz / 1024:.1f} KB)")
    return filepath


def save_image(img, filepath, file_format='PNG', quality=90):
    """Save a Blender Image datablock reliably to disk."""
    os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)
    scene = bpy.context.scene
    scene.render.image_settings.file_format = file_format
    scene.render.image_settings.quality = quality
    if file_format == 'PNG':
        scene.render.image_settings.color_mode = 'RGB'
        scene.render.image_settings.color_depth = '8'
    img.filepath_raw = filepath
    img.file_format = file_format
    img.save_render(filepath, scene=scene)
    print(f"[Image] Saved {filepath} ({os.path.getsize(filepath) / 1024:.1f} KB)")
