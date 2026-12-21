"""Import silencieux des médias utilisateur pour EU5 1.4.10, banque Wwise 172."""
from pathlib import Path
import sys, struct, json, re, subprocess, importlib.util, xml.etree.ElementTree as ET
import hashlib, uuid

MOD = Path(__file__).resolve().parents[1]
GAME = Path('D:/SteamLibrary/steamapps/common/Europa Universalis V/game')
SOURCE = Path('D:/Utilisateurs/Utilisateur/Desktop/1Content')
BANK = Path('loading_screen/sound/banks/windows')
PYTHON = sys.executable
spec = importlib.util.spec_from_file_location('converter', MOD/'tools/vendor/eu5_music_player_generator/deploy_music.py')
converter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(converter)
u32 = lambda n: struct.pack('<I', n)
fid = converter.make_id

def write(rel, data):
    dest=MOD/rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(data,str): data=data.encode('utf-8-sig')
    if not dest.exists() or dest.read_bytes()!=data: dest.write_bytes(data)

def field(o, name):
    result=o.find('.//field[@name="'+name+'"]')
    assert result is not None, (o.get('name'),name)
    return result

def val(o,name): return int(field(o,name).get('value'))
source_bank=(GAME/BANK/'sb_music_logic.bnk').read_bytes()
cache=MOD/'tools/music-source.xml'
if not cache.exists() or cache.stat().st_mtime < (GAME/BANK/'sb_music_logic.bnk').stat().st_mtime:
    subprocess.run([PYTHON,str(MOD/'tools/vendor/wwiser/wwiser.py'),'-d','xml','-dn',
        str(MOD/'tools/music-source'),str(GAME/BANK/'sb_music_logic.bnk')],check=True,
        capture_output=True,creationflags=subprocess.CREATE_NO_WINDOW)
root=ET.parse(MOD/'tools/music-source.xml')
assert root.getroot().get('version')=='172'
objects=root.findall('.//list[@name="listLoadedItem"]/object')
byid={val(o,'ulID'):o for o in objects}

def raw(o):
    start=int(field(o,'eHircType').get('offset'))
    return bytearray(source_bank[start:start+5+val(o,'dwSectionSize')])

def patch(o, changes):
    result=raw(o)
    start=int(field(o,'eHircType').get('offset'))
    for name,value in changes.items():
        for f in o.findall('.//field[@name="'+name+'"]'):
            pos=int(f.get('offset'))-start
            data=struct.pack('<d',value) if f.get('type')=='d64' else u32(value)
            result[pos:pos+len(data)]=data
    return result

def record(typ, ident, content): return bytes([typ])+u32(4+len(content))+u32(ident)+content
def event(ident, actions):
    assert len(actions)<128
    return record(4,ident,b'\0'*7+bytes([len(actions)])+b''.join(u32(a) for a in actions))

def prepare_vorbis(wem, media_id, key):
    """Normalise les métadonnées des WEM issus d'OggToWem, sans toucher aux paquets."""
    assert wem[:4]==b'RIFF' and wem[8:16]==b'WAVEfmt '
    assert struct.unpack_from('<IHH',wem,16)==(66,0xffff,2)
    assert wem[84:86]==bytes([8,11]) and media_id!=0
    data=12
    while wem[data:data+4]!=b'data':
        length=struct.unpack_from('<I',wem,data+4)[0]
        data+=8+length+(length%2)
        assert data+8<=len(wem)
    data+=8
    setup,audio=struct.unpack_from('<II',wem,60)
    assert setup<audio and data+audio<len(wem)
    assert setup+2+struct.unpack_from('<H',wem,data+setup)[0]==audio
    # Le convertisseur alloue 8/16 Kio même aux configurations stéréo qui
    # dépassent 19 Kio dans EU5. Prévoir de la marge et isoler les décodeurs.
    fixed=bytearray(wem)
    struct.pack_into('<III',fixed,72,32768,32768,media_id)
    # EU5 reprend le GUID du bloc hash pour CachePath et son premier mot
    # pour les deux cacheID de la source Wwise. Exclure ce bloc du calcul.
    assert fixed[86:94]==b'hash'+u32(16)
    fingerprint=hashlib.sha256(memoryview(fixed)[data:]).hexdigest()
    guid=uuid.uuid5(uuid.NAMESPACE_URL,'old_war_blues/music/'+key+'/'+fingerprint)
    fixed[94:110]=guid.bytes_le
    # La table de recherche et les paramètres Vorbis doivent tenir en mémoire.
    # Finir sur un paquet complet, avec au moins quatre paquets disponibles.
    end=data+audio
    packets=0
    while end<8192 or packets<4:
        n=struct.unpack_from('<H',wem,end)[0]
        end+=2+n
        assert end<=len(wem)
        packets+=1
    return bytes(fixed),end,guid

tracks=[]
used=set(byid)
cache_ids={0,0xffffffff}
for obj in objects:
    cache_ids.update(int(f.get('value')) for f in obj.findall('.//field[@name="cacheID"]'))
for source in sorted((SOURCE/'music').rglob('*.ogg')):
    rel=source.relative_to(SOURCE/'music').as_posix()
    key='owb_music_'+re.sub('[^a-z0-9_]+','_',rel[:-4].lower())
    ids={k:fid(key+k) for k in ('','_wem','_track','_seg','_play','_setup')}
    assert not used.intersection(ids.values()), key
    used.update(ids.values())
    dest=MOD/BANK/'Media'/f'{ids["_wem"]}.wem'
    dest.parent.mkdir(parents=True,exist_ok=True)
    if not dest.exists() or dest.stat().st_size<128:
        try:
            converter.ogg_to_wem(source,dest)
        except RuntimeError as err:
            if 'Codebook' not in str(err): raise
            ffmpeg=next((MOD/'tools/vendor/python/imageio_ffmpeg/binaries').glob('*.exe'))
            temporary=MOD/'tools/music-cache'/f'{ids["_wem"]}.ogg'
            temporary.parent.mkdir(parents=True,exist_ok=True)
            subprocess.run([str(ffmpeg),'-v','error','-nostdin','-y','-i',str(source),
                '-map','0:a:0','-c:a','libvorbis','-ar','44100','-ac','2','-q:a','4',str(temporary)],
                check=True,capture_output=True,creationflags=subprocess.CREATE_NO_WINDOW)
            converter.ogg_to_wem(temporary,dest)
    wem=dest.read_bytes()
    repaired,prefetch,guid=prepare_vorbis(wem,ids['_wem'],key)
    assert guid.time_low not in cache_ids,key
    cache_ids.add(guid.time_low)
    if repaired!=wem:
        temp=dest.with_suffix('.wem.owb-tmp')
        with temp.open('xb') as handle: handle.write(repaired)
        temp.replace(dest)
    wem=repaired
    duration=converter.wem_duration(wem)
    assert 5<duration<3600,(source,duration)
    title=re.sub(r'^\d+_','',source.stem)
    title=re.sub(r'([a-z])([A-Z])',r'\1 \2',title).replace('_',' ').strip()
    title=title[:1].upper()+title[1:]
    tracks.append(dict(source=rel,key=key,title=title,ids=ids,duration=duration,size=len(wem),
                       prefetch=prefetch,cache_guid=str(guid).upper(),cache_id=guid.time_low))
    if len(tracks)%25==0: print('Convertis',len(tracks),flush=True)

pool=byid[995813412]
seg=byid[44209411]
track=byid[605547846]
stop=569466241  # Arrêt du bus Music uniquement, utilisé par le lecteur vanilla.
# Pour un clic, reprendre les deux actions de l'événement natif qui lit ce
# segment. L'action de lecture automatique reste réservée à la playlist.
manual_event=byid[832616276]
setup_template,play_template=[byid[int(f.get('value'))] for f in manual_event.findall('.//field[@name="ulActionID"]')]
assert val(setup_template,'idExt')==3704444327 and val(play_template,'idExt')==val(seg,'ulID')
auto_action=fid('owb_music_autoplay_action')
assert auto_action not in used
play_pool=patch(byid[911856065],{'ulID':auto_action,'idExt':995813412})

# Un seul morceau par tirage. Le marqueur de fin appelle mus_player_next_all.
p=raw(pool)
start=int(field(pool,'eHircType').get('offset'))
children=int(field(pool,'ulNumChilds').get('offset'))-start
old_end=children+4+4*val(pool,'ulNumChilds')
playlist=int(field(pool,'numPlaylistItems').get('offset'))-start
node=lambda sid,pid,n,kind,loop: struct.pack('<IIIIhhhIHBB',sid,pid,n,kind,loop,0,0,50000,8 if n else 0,1,1 if n else 0)
newlist=u32(len(tracks)+1)+node(0,fid('owb_music_playlist'),len(tracks),3,1)
for t in tracks: newlist+=node(t['ids']['_seg'],fid(t['key']+'_item'),0,0xffffffff,1)
p=p[:children]+u32(len(tracks))+b''.join(u32(t['ids']['_seg']) for t in tracks)+p[old_end:playlist]+newlist
p[1:5]=u32(len(p)-5)

events={481652823:[auto_action],3561993834:[stop,auto_action],3378130980:[stop,auto_action],
        167283764:[341671270],884061005:[209010078],3704444327:[stop],905463613:[stop]}
records=[]
for o in objects:
    oid=val(o,'ulID')
    if o.get('name')=='CAkEvent': records.append(event(oid,events.get(oid,[])))
    elif oid==995813412: records.append(p)
    else: records.append(raw(o))
records.append(play_pool)
audio_nodes=[]
for t in tracks:
    ids=t['ids']; ms=t['duration']*1000
    tr=patch(track,{'ulID':ids['_track'],'DirectParentID':ids['_seg'],'uInMemoryMediaSize':t['prefetch']})
    # Le second élément de playlist est le signal de fin, avec sourceID nul.
    base=int(field(track,'eHircType').get('offset'))
    for f in track.findall('.//field'):
        name=f.get('name'); off=f.get('offset')
        if off is None: continue
        at=int(off)-base
        if name=='sourceID' and int(f.get('value')): tr[at:at+4]=u32(ids['_wem'])
        elif name=='cacheID' and int(f.get('value')): tr[at:at+4]=u32(t['cache_id'])
        elif name=='fSrcDuration' and float(f.get('value')): tr[at:at+8]=struct.pack('<d',ms)
        elif name=='fPlayAt' and float(f.get('value')): tr[at:at+8]=struct.pack('<d',max(0,ms-1))
    sg=patch(seg,{'ulID':ids['_seg'],'ulChildID':ids['_track'],'fDuration':ms})
    base=int(field(seg,'eHircType').get('offset'))
    for f in seg.findall('.//field[@name="fPosition"]'):
        if float(f.get('value')):
            at=int(f.get('offset'))-base; sg[at:at+8]=struct.pack('<d',ms)
    audio_nodes.extend([tr,sg])
    records.extend([patch(setup_template,{'ulID':ids['_setup']}),
                    patch(play_template,{'ulID':ids['_play'],'idExt':ids['_seg']}),
                    event(ids[''],[ids['_setup'],ids['_play']])])
# Wwise résout les enfants du conteneur pendant sa lecture. Charger d’abord
# les pistes, puis leurs segments, le conteneur, les actions et les événements.
records[records.index(p):records.index(p)]=audio_nodes
records.sort(key=lambda r:r[0]==4)

# Conserver les chunks de la version installée et remplacer la hiérarchie.
result=bytearray(); pos=0
while pos<len(source_bank):
    tag=source_bank[pos:pos+4]; size=struct.unpack_from('<I',source_bank,pos+4)[0]
    data=source_bank[pos+8:pos+8+size]
    if tag==b'HIRC': data=u32(len(records))+b''.join(records)
    result+=tag+u32(len(data))+data; pos+=8+size
write(BANK/'sb_music_logic.bnk',result)

# Le démarrage et le changement de piste sont également enregistrés par
# sb_logic. Garder les mêmes commandes quel que soit l'ordre de chargement.
startup=(GAME/BANK/'sb_logic.bnk').read_bytes()
result=bytearray(); pos=0
shared={481652823,905463613,2817961853,3561993834}
while pos<len(startup):
    tag=startup[pos:pos+4]
    size=struct.unpack_from('<I',startup,pos+4)[0]
    data=startup[pos+8:pos+8+size]
    if tag==b'HIRC':
        kept=[]; found=set(); off=4
        for _ in range(struct.unpack_from('<I',data)[0]):
            kind,length,oid=struct.unpack_from('<BII',data,off)
            assert oid not in (stop,auto_action)
            if kind==4 and oid in shared: found.add(oid)
            else: kept.append(data[off:off+length+5])
            off+=length+5
        assert found==shared and off==len(data)
        kept.extend([raw(byid[stop]),play_pool])
        kept.extend(event(oid,events.get(oid,[])) for oid in sorted(shared))
        data=u32(len(kept))+b''.join(kept)
    result+=tag+u32(len(data))+data; pos+=8+size
write(BANK/'sb_logic.bnk',result)
entries=[]
for t in tracks:
    wid=t['ids']['_wem']
    with (MOD/BANK/'Media'/f'{wid}.wem').open('rb') as f:
        entries.append((wid,f.read(t['prefetch'])))
mediaid=converter.bank_crc32('owb_music_media')
write(BANK/'owb_music_media.bnk',converter.build_media_bank(172,mediaid,entries,'owb_music'))

# Garder l'index des effets et ambiances. Ajouter les médias et événements OWB.
info=json.loads((GAME/BANK/'SoundbanksInfo.json').read_text('utf-8-sig'))
banks=info['SoundBanksInfo']['SoundBanks']
logic=next(b for b in banks if b['ShortName']=='sb_music_logic')
picker=next(e['ActionPostEvent'] for e in logic['Events'] if int(e['Id'])==val(manual_event,'ulID'))
for t in tracks:
    logic.setdefault('Events',[]).append({'Id':str(t['ids']['']),'Name':t['key'],'DurationType':'OneShot',
        'ActionPostEvent':picker,
        'DurationMin':str(t['duration']),'DurationMax':str(t['duration']),'MediaRefs':[{'Id':str(t['ids']['_wem'])}]})
media=[{'Id':str(t['ids']['_wem']),'ShortName':str(t['ids']['_wem'])+'.wem','Path':'Media/'+str(t['ids']['_wem'])+'.wem','Streaming':'true',
        'CachePath':t['cache_guid'][:2]+'/{'+t['cache_guid']+'}.wem',
        'Language':'SFX','Location':'Memory','ContainsPrefetch':'true','PrefetchSize':str(t['prefetch'])} for t in tracks]
banks.append({'Id':str(mediaid),'Language':'SFX','ShortName':'owb_music_media','Path':'owb_music_media.bnk','Media':media})
logic.setdefault('Media',[]).extend(dict(m,Location='OtherBank',ContainsPrefetch='false') for m in media)
write(BANK/'SoundbanksInfo.json',json.dumps(info,ensure_ascii=False,indent=1).encode('utf-8'))
for base in [GAME,*sorted((GAME/'dlc').iterdir())]:
    folder=base/'in_game/common/music_player_tracks'
    if folder.exists():
        for f in folder.glob('*.txt'): write(Path('in_game/common/music_player_tracks')/f.name,'# OWB — Musiques vanilla désactivées.\n')
write('in_game/common/music_player_tracks/owb_music.txt','\n'.join(t['key']+' = {}' for t in tracks)+'\n')
for language in ('french','english'):
    text='l_'+language+':\n'+''.join(' '+t['key']+': "'+t['title'].replace('"','\\"')+'"\n' for t in tracks)
    write(f'main_menu/localization/{language}/owb_music_l_{language}.yml',text)

capsule=(SOURCE/'gfx/interface/bottle_cap.dds').read_bytes()
assert capsule[:4]==b'DDS '
icons=['resources/gold.dds','text_icons/gold.dds','sort/gold.dds','flat_icons/gold.dds','treaty_type/gold.dds']
for icon in icons:
    rel=Path('main_menu/gfx/interface/icons')/icon
    assert (GAME/rel).exists()
    write(rel,capsule)
write('tools/music-manifest.json',json.dumps(tracks,ensure_ascii=False,indent=2).encode('utf-8'))
print('Intégration terminée',len(tracks),'morceaux et',len(icons),'icônes.',flush=True)
