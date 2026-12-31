"""O que todos os scripts de arte usam: cena vazia, foto de conferência e exportação.

Uso: blender -b --python arte/scripts/<script>.py -- <argumentos>
Eixos no Blender: Z para cima e o corpo olha para -Y. O exportador entrega Y para cima e +Z à frente.
"""
import math
import os
import sys

import bpy
import mathutils

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
EXPORTADOS = os.path.join(RAIZ, 'arte', 'exportados')


def argumentos():
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def limpar():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def cor(hexa, a=1.0):
    """'#rrggbb' em cor linear."""
    h = hexa.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [a]


def _luz(cena, nome, giro, forca, tom, angulo=0.2):
    dado = bpy.data.lights.new(nome, 'SUN')
    dado.energy, dado.color, dado.angle = forca, tom, angulo
    o = bpy.data.objects.new(nome, dado)
    o.rotation_euler = [math.radians(x) for x in giro]
    cena.collection.objects.link(o)


def fotografar(caminho, alvo, distancia, azimute=20, altura=5, lente=60, tamanho=(640, 640), amostras=24):
    """Uma foto do que está na cena. Azimute 0 é de frente; positivo gira para a esquerda da personagem."""
    cena = bpy.context.scene
    if not cena.world:
        cena.world = bpy.data.worlds.new('fundo')
        cena.world.use_nodes = True
        cena.world.node_tree.nodes['Background'].inputs[0].default_value = (0.33, 0.38, 0.42, 1)
        cena.world.node_tree.nodes['Background'].inputs[1].default_value = 0.75
        _luz(cena, 'principal', (48, 0, 38), 3.2, (1.0, 0.93, 0.82))
        _luz(cena, 'recorte', (62, 0, 205), 1.6, (0.7, 0.83, 1.0))
    a, h = math.radians(azimute), math.radians(altura)
    alvo = mathutils.Vector(alvo)
    lugar = alvo + distancia * mathutils.Vector((math.sin(a) * math.cos(h), -math.cos(a) * math.cos(h), math.sin(h)))
    dado = bpy.data.cameras.new('camera')
    dado.lens, dado.clip_start = lente, 0.01
    camera = bpy.data.objects.new('camera', dado)
    camera.location = lugar
    camera.rotation_euler = (alvo - lugar).to_track_quat('-Z', 'Y').to_euler()
    cena.collection.objects.link(camera)
    cena.camera = camera
    cena.render.engine = 'CYCLES'
    cena.cycles.device = 'CPU'
    cena.cycles.samples = amostras
    cena.cycles.use_denoising = True
    cena.cycles.max_bounces = 3
    cena.view_settings.view_transform = 'Standard'
    cena.render.resolution_x, cena.render.resolution_y = tamanho
    cena.render.filepath = caminho
    os.makedirs(os.path.dirname(caminho), exist_ok=True)
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(camera)


def exportar(objetos, caminho, **opcoes):
    """GLB sem compressão: a base comum ao jogo e ao Godot."""
    os.makedirs(os.path.dirname(caminho), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objetos:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objetos[0]
    bpy.ops.export_scene.gltf(
        filepath=caminho, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
        **{'export_animations': False, 'export_cameras': False, 'export_lights': False, **opcoes})
    print(f'exportado {os.path.relpath(caminho, RAIZ)} {os.path.getsize(caminho) / 1024:.0f} KB')
