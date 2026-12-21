"""Convertir les objets statiques fournis avec OWB. Ne modifie jamais les placements .bin."""
import argparse
import math
import shutil
import base64
import json
from pathlib import Path
import re
import struct



def parse(data):
    if not data.startswith(b'@@b@'):
        raise ValueError('Not a binary PDX mesh')
    i = 4
    path = []
    while i < len(data):
        start = i
        if data[i] == 91:
            while data[i] == 91:
                i += 1
            end = data.index(b'\0', i)
            path = path[:i-start-1] + [data[i:end].decode('latin1')]
            i = end+1
            yield path, '', (), data[start:i]
        elif data[i] == 33:
            n = data[i+1]
            name = data[i+2:i+2+n].decode('ascii')
            i += n+2
            kind, count = struct.unpack_from('<cI', data, i)
            i += 5
            if kind == b's':
                assert count == 1
                size, = struct.unpack_from('<I', data, i)
                value = data[i+4:i+4+size].rstrip(b'\0').decode('latin1')
                i += 4+size
            else:
                assert kind in (b'f', b'i')
                value = struct.unpack_from('<%d%s' % (count, kind.decode()), data, i)
                i += 4*count
            yield path, name, value, data[start:i]
        else:
            raise ValueError((path, i, data[i:i+20]))


def definitions(src):
    result = {}
    for file in src.glob('*.gfx'):
        content = re.sub(r'#.*', '', file.read_text(encoding='utf-8-sig'))
        for body in re.findall(r'pdxmesh\s*=\s*\{((?:[^{}]|\{[^{}]*\})*)\}', content):
            path = re.search(r'file\s*=\s*"gfx/models/owbentity/map_objects/(.*?)"', body, re.I)
            if path:
                key = path[1].lower()
                settings = re.findall(r'meshsettings\s*=\s*\{([^}]*)\}', body)
                result[key] = [dict(re.findall(r'(\w+)\s*=\s*"?([^"\s}]+)', s)) for s in settings]
    return result


ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT/'in_game/gfx/models/owb_map_objects'
OBJECTS = ROOT/'in_game/gfx/map/map_objects'
NAMES = {
    'lucky38': 'lucky_38', 'goldengate': 'golden_gate', 'deviltower': 'devils_tower',
    'top_mesh': 'border_top', 'low_mesh': 'border_bottom', 'logo': 'border_logo',
    'theglow': 'the_glow', 'cathedralcrater': 'cathedral_crater',
    'darkpyramid': 'dark_pyramid', 'plaguewall': 'plague_wall',
}
# Conserver la profondeur des fondations sous le terrain.
SCALE = {
    'logo': 1, 'top_mesh': .4, 'low_mesh': .4, 'brahmin': .28,
    'bighorn': .6, 'rushmore': .55, 'dallas': .6, 'needle': .5,
    'black_mountain': .8, 'deviltower': .75, 'novac': .7, 'arroyo_head': .5,
    'junktown': 2.5, 'darkpyramid': 3, 'chichen_itza': 2,
    'nuclear_crater': 2, 'theglow': 2, 'halberd': .5,
    'mexico_house_1': .22, 'mexico_house_2': .22, 'mexico_house_3': .22,
}
TEX = {'diff': 'diffuse', 'n': 'normal', 'spec': 'specular'}


def prop(name, value):
    prefix = b'!' + bytes([len(name)]) + name.encode()
    if isinstance(value, str):
        raw = value.encode() + b'\0'
        return prefix + struct.pack('<cII', b's', 1, len(raw)) + raw
    return prefix + struct.pack('<cI%df' % len(value), b'f', len(value), *value)


def prepare(src, file, slots):
    stem = file.stem
    ident = 'owb_' + NAMES.get(stem, stem.removesuffix('_mesh'))
    parts = []
    for path, key, value, raw in parse(file.read_bytes()):
        if path[-1:] == ['mesh']:
            if not key:
                parts.append({'shape': path[1], 'data': {}, 'raw': {}})
            else:
                parts[-1]['data'][key] = value
                parts[-1]['raw'][key] = raw
    assert len(parts) == len(slots) and len({p['shape'] for p in parts}) == 1
    points = [x for part in parts for x in part['data']['p']]
    center = [(min(points[i::3])+max(points[i::3]))*.5 for i in range(3)]
    center[1] = min(points[1::3]) if stem == 'brahmin' else 0
    scale = SCALE.get(stem, 1)
    binary = bytearray(b'@@b@!\x08pdxasseti'+struct.pack('<III', 2, 1, 0))
    binary += b'[object\0[[' + parts[0]['shape'].encode() + b'\0'
    asset = [f'pdxmesh = {{\n\tname = "{ident}_mesh"\n\tfile = "{ident}.mesh"\n']
    textures = {}
    for index, part in enumerate(parts):
        slot = next(s for s in slots if int(s.get('index', 0)) == index)
        shape = part['shape']
        assert slot.get('name', shape) == shape
        data = part['data']
        pos = [(x-center[i%3])*scale for i,x in enumerate(data['p'])]
        data['p'] = pos
        verts = len(pos)//3
        assert all(math.isfinite(x) for arr in data.values() for x in arr)
        assert all(len(data[key]) == verts*n for key,n in [('p',3),('n',3),('ta',4),('u0',2)])
        assert len(data['tri'])%3 == 0 and min(data['tri']) >= 0 and max(data['tri']) < verts
        binary += b'[[[mesh\0' + prop('p', pos)
        for key in ('n','ta','u0','u1','tri'):
            binary += part['raw'].get(key, b'')
        lo = [min(pos[i::3]) for i in range(3)]
        hi = [max(pos[i::3]) for i in range(3)]
        mid = [(a+b)*.5 for a,b in zip(lo,hi)]
        radius = max(math.dist(mid, pos[i:i+3]) for i in range(0,len(pos),3))
        binary += prop('boundingsphere', mid+[radius])
        binary += b'[[[[aabb\0' + prop('min',lo) + prop('max',hi)
        binary += b'[[[[material\0' + prop('shader','standard')
        asset.append(f'\tmeshsettings = {{\n\t\tname = "{shape}"\n\t\tindex = {index}')
        for field, role in TEX.items():
            name = slot['texture_'+role]
            assert Path(name).name == name
            tex = file.parent/name
            if name in ('no_spec.dds','no_normal.dds') and not tex.exists():
                tex = src.parent/'infantry/itza_azt'/name
            with tex.open('rb') as stream:
                assert stream.read(4) == b'DDS ', tex
            textures[name] = tex
            if field == 'diff':
                part['texture'] = tex
            binary += prop(field,name)
            asset.append(f'\t\ttexture_{role} = "{name}"')
        asset.append('\t\tshader = "standard"\n\t\tshader_file = "gfx/FX/pdxmesh.shader"\n\t}')
    binary += b'[locator\0'
    asset.append(f'}}\n\nentity = {{\n\tname = "{ident}_entity"\n\tpdxmesh = "{ident}_mesh"\n}}\n')
    layer = 'cities_layer' if file.parent.name == 'city_meshes' else 'geographicalmonuments_layer'
    registry = f'''object={{
    name="{ident}"
    clamp_to_water_level=no
    render_under_water=no
    generated_content=no
    disable_transform_packing=no
    disable_instance_clearing=no
    layer="{layer}"
    pdxmesh="{ident}_mesh"
}}
'''
    return ident, binary, '\n'.join(asset), registry, textures, parts


def build(src):
    defs = definitions(src)
    meshes = sorted(src.rglob('*.mesh'))
    assert len(defs) == len(meshes) == 45
    files, textures, catalogue = {}, {}, {}
    for file in meshes:
        slots = defs[file.relative_to(src).as_posix().lower()]
        ident, binary, asset, registry, used, parts = prepare(src,file,slots)
        assert ident not in files
        files[ident] = (binary,asset,registry)
        for name,tex in used.items():
            assert textures.setdefault(name, tex) == tex
        catalogue[ident] = preview(parts)
    assert set(src.rglob('*.dds')) <= set(textures.values())
    MODELS.mkdir(parents=True, exist_ok=True)
    OBJECTS.mkdir(parents=True, exist_ok=True)
    for name,file in textures.items():
        shutil.copyfile(file, MODELS/name)
    for ident,(binary,asset,_) in files.items():
        (MODELS/(ident+'.mesh')).write_bytes(binary)
        (MODELS/(ident+'.asset')).write_text(asset, encoding='utf-8-sig')
    entries = ''.join(v[2] for v in files.values())
    (OBJECTS/'owb_map_objects.txt').write_text(entries, encoding='utf-8-sig')
    template = (ROOT/'tools/map-objects.template.html').read_text(encoding='utf-8')
    data = json.dumps(catalogue,separators=(',',':'))
    (ROOT/'tools/OBJETS_CARTE.html').write_text(template.replace('/*DATA*/{}', data),encoding='utf-8')
    print(len(files),'objets,',len(textures),'textures')


def preview(parts):
    # L'aperçu garde une couleur par triangle et ne touche pas aux textures DDS.
    from PIL import Image
    vertices, faces = [], bytearray()
    for part in parts:
        d = part['data']
        offset = len(vertices)//3
        vertices.extend(d['p'])
        uv = d['u0']
        with Image.open(part['texture']) as source:
            image = source.convert('RGB')
        w,h = image.size
        for i in range(0,len(d['tri']),3):
            tri = d['tri'][i:i+3]
            u,v = [(sum(uv[j*2+k] for j in tri)/3)%1 for k in (0,1)]
            color = image.getpixel((int(u*w)%w,int(v*h)%h))
            faces.extend(struct.pack('<3H3B', *(j+offset for j in tri), *color))
    dims = [max(vertices[k::3])-min(vertices[k::3]) for k in range(3)]
    center = [min(vertices[k::3])+dims[k]/2 for k in range(3)]
    unit = 60000/max(dims)
    points = [round((v-center[i%3])*unit) for i,v in enumerate(vertices)]
    content = struct.pack('<I%dh'%len(points),len(points)//3,*points) + faces
    return [[round(x,2) for x in dims],base64.b64encode(content).decode('ascii')]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('map_objects', type=Path)
    build(parser.parse_args().map_objects.resolve())
