"""Vérification silencieuse des banques et décodage intégral sans sortie audio."""
from pathlib import Path
import json, struct, subprocess, sys, concurrent.futures, uuid
import xml.etree.ElementTree as ET
MOD=Path(__file__).resolve().parents[1]
BANK=MOD/'loading_screen/sound/banks/windows'
manifest=json.loads((MOD/'tools/music-manifest.json').read_text('utf-8'))
assert len(manifest)==232
source=Path('D:/Utilisateurs/Utilisateur/Desktop/1Content/music')
assert {t['source'] for t in manifest}=={p.relative_to(source).as_posix() for p in source.rglob('*.ogg')}

def chunks(data):
    pos=0
    while pos<len(data):
        tag=data[pos:pos+4]; n=struct.unpack_from('<I',data,pos+4)[0]
        assert pos+8+n<=len(data)
        yield tag,data[pos+8:pos+8+n]
        pos+=8+n
    assert pos==len(data)

bank=dict(chunks((BANK/'sb_music_logic.bnk').read_bytes()))
assert struct.unpack_from('<I',bank[b'BKHD'])[0]==172
hirc=bank[b'HIRC']; pos=4; records={}
for _ in range(struct.unpack_from('<I',hirc)[0]):
    typ=hirc[pos]; size,oid=struct.unpack_from('<II',hirc,pos+1)
    assert oid not in records
    records[oid]=(typ,hirc[pos+9:pos+5+size])
    pos+=5+size
assert pos==len(hirc)
events={key:body[7:] for key,(typ,body) in records.items() if typ==4}
custom={t['ids'][''] for t in manifest}
controls={481652823,3561993834,3378130980,167283764,884061005,3704444327,905463613}
assert all(body==b'\0' for key,body in events.items() if key not in custom|controls)
for body in events.values():
    assert len(body)==1+body[0]*4
    for i in range(body[0]): assert records[struct.unpack_from('<I',body,1+i*4)[0]][0]==3

parsed_result=subprocess.run([sys.executable,str(MOD/'tools/vendor/wwiser/wwiser.py'),'-d','xml','-dn',
    str(MOD/'tools/music-verified'),str(BANK/'sb_music_logic.bnk')],
    check=True,capture_output=True,creationflags=subprocess.CREATE_NO_WINDOW)
assert b'error' not in parsed_result.stderr.lower() and b'dumper: done' in parsed_result.stderr, parsed_result.stderr
dump=(MOD/'tools/music-verified.xml').read_text('utf-8')
assert '<error' not in dump and 'name="gap"' not in dump
media=dict(chunks((BANK/'owb_music_media.bnk').read_bytes()))
indices=list(struct.iter_unpack('<III',media[b'DIDX']))
assert len(indices)==len(manifest)
sizes={t['ids']['_wem']:t['prefetch'] for t in manifest}
catalogue={t['ids']['_wem']:t for t in manifest}
assert len(catalogue)==len(custom)==len(manifest)
assert len({t['cache_id'] for t in manifest})==len(manifest)
assert not {0,0xffffffff}.intersection(t['cache_id'] for t in manifest)
assert set(sizes)=={wid for wid,_,_ in indices}
info=json.loads((BANK/'SoundbanksInfo.json').read_bytes())['SoundBanksInfo']['SoundBanks']
for name,prefetched in [('owb_music_media','true'),('sb_music_logic','false')]:
    records_info=next(b['Media'] for b in info if b['ShortName']==name)
    chosen=[item for item in records_info if int(item['Id']) in sizes]
    assert len(chosen)==len(sizes)
    assert all(int(item['PrefetchSize'])==sizes[int(item['Id'])] and item['ContainsPrefetch']==prefetched for item in chosen)
    for item in chosen:
        guid=catalogue[int(item['Id'])]['cache_guid']
        assert item['CachePath']==guid[:2]+'/{'+guid+'}.wem'
        assert item['Path']=='Media/'+item['Id']+'.wem'
for wid,start,size in indices:
    with (BANK/'Media'/f'{wid}.wem').open('rb') as f:
        header=f.read(size)
    assert start%16==0 and size==sizes[wid] and len(header)==size
    assert media[b'DATA'][start:start+size]==header
    assert header[86:94]==b'hash\x10\0\0\0'
    guid=uuid.UUID(bytes_le=header[94:110])
    assert str(guid).upper()==catalogue[wid]['cache_guid']
    assert guid.time_low==catalogue[wid]['cache_id']
    assert struct.unpack_from('<IHH',header,16)==(66,0xffff,2)
    x86,x64,setup_id=struct.unpack_from('<III',header,72)
    assert min(x86,x64)>=32768 and setup_id==wid!=0
    first=header.index(b'data',86)+8
    setup,audio=struct.unpack_from('<II',header,60)
    assert setup+2+struct.unpack_from('<H',header,first+setup)[0]==audio
    cursor=first+audio
    packets=0
    while cursor+2<=size:
        cursor+=2+struct.unpack_from('<H',header,cursor)[0]
        packets+=1
    assert cursor==size and packets>=4,(wid,packets,cursor,size)
parsed=ET.fromstring(dump)
objects=parsed.findall('.//list[@name="listLoadedItem"]/object')
byid={int(o.find('field[@name="ulID"]').get('value')):o for o in objects}
pool=byid[995813412]
order={oid:i for i,oid in enumerate(byid)}
for t in manifest:
    ids=t['ids']
    assert order[ids['_track']] < order[ids['_seg']] < order[995813412] < order[ids['_play']] < order[ids['']]
for oid,obj in byid.items():
    for key in ['ulChildID','ulActionID']:
        for child in obj.findall('.//field[@name="'+key+'"]'):
            assert order[int(child.get('value'))]<order[oid],(oid,key)
def items(file):
    body=dict(chunks(file.read_bytes()))[b'HIRC']; pos=4
    result={}
    for _ in range(struct.unpack_from('<I',body)[0]):
        kind,size,oid=struct.unpack_from('<BII',body,pos)
        assert oid not in result
        result[oid]=(kind,body[pos+9:pos+size+5])
        pos+=size+5
    assert pos==len(body)
    return result
startup=items(BANK/'sb_logic.bnk')
original=items(Path('D:/SteamLibrary/steamapps/common/Europa Universalis V/game/loading_screen/sound/banks/windows/sb_logic.bnk'))
shared={481652823,905463613,2817961853,3561993834}
for key in shared:
    assert startup[key]==records[key]
for key in original.keys()-shared:
    assert startup[key]==original[key]
auto=struct.unpack_from('<I',events[481652823],1)[0]
assert int(byid[auto].find('.//field[@name="idExt"]').get('value'))==995813412
assert startup.keys()-original.keys()=={569466241,auto}
for key in (auto,569466241): assert startup[key]==records[key]
assert {int(f.get('value')) for f in pool.findall('.//field[@name="SegmentID"]') if f.get('value')!='0'}=={t['ids']['_seg'] for t in manifest}
def fields(oid,tag):
    return [int(f.get('value')) for f in byid[oid].findall('.//field[@name="'+tag+'"]')]
lookup={e['Name']:e for b in info if b['ShortName']=='sb_music_logic' for e in b['Events']}
assert fields(3704444327,'ulActionID')==[569466241]
assert fields(569466241,'idExt')==[3991942870]
assert fields(3378130980,'ulActionID')==[569466241,auto]
assert fields(3561993834,'ulActionID')==[569466241,auto]
for t in manifest:
    ids=t['ids']
    # Suivre le clic depuis la clé du lecteur jusqu'au média, sans tirage aléatoire.
    entry=lookup[t['key']]
    assert int(entry['Id'])==ids['']
    assert entry['MediaRefs']==[{'Id':str(ids['_wem'])}]
    assert [int(e['Id']) for e in entry['ActionPostEvent']]==[3704444327]
    assert fields(ids[''],'ulActionID')==[ids['_setup'],ids['_play']]
    assert byid[ids['_setup']].get('name')=='CAkActionPlayEvent'
    assert fields(ids['_setup'],'idExt')==[3704444327]
    assert byid[ids['_play']].get('name')=='CAkActionPlay'
    assert fields(ids['_play'],'idExt')==[ids['_seg']]
    assert fields(ids['_seg'],'ulChildID')==[ids['_track']]
    assert fields(ids['_track'],'DirectParentID')==[ids['_seg']]
    assert fields(ids['_track'],'sourceID')==[ids['_wem'],ids['_wem'],0]
    assert fields(ids['_track'],'cacheID')==[t['cache_id'],t['cache_id'],0]
    assert fields(ids['_track'],'eventID')==[0,3378130980]
    track=byid[ids['_track']]
    assert int(track.find('.//field[@name="uInMemoryMediaSize"]').get('value'))==t['prefetch']
    assert {int(f.get('value')) for f in track.findall('.//field[@name="sourceID"]') if f.get('value')!='0'}=={t['ids']['_wem']}
    durations=[float(f.get('value')) for f in track.findall('.//field[@name="fSrcDuration"]') if float(f.get('value'))]
    assert durations==[t['duration']*1000]
    assert float(track.findall('.//field[@name="fPlayAt"]')[-1].get('value'))==t['duration']*1000-1

text=(MOD/'in_game/common/music_player_tracks/owb_music.txt').read_text('utf-8-sig')
for t in manifest: assert t['key']+' = {}' in text
for lang in ['french','english']:
    loc=(MOD/f'main_menu/localization/{lang}/owb_music_l_{lang}.yml').read_text('utf-8-sig')
    assert all(t['key']+': "'+t['title']+'"' in loc for t in manifest)
for p in (MOD/'in_game/common/music_player_tracks').glob('*.txt'):
    if p.name!='owb_music.txt': assert all(not l.strip() or l.startswith('#') for l in p.read_text('utf-8-sig').splitlines())
print('Banques, lecture automatique, lecteur et noms vérifiés.',flush=True)

def decode(t):
    wem=BANK/'Media'/f'{t["ids"]["_wem"]}.wem'
    r=subprocess.run([str(MOD/'tools/vendor/vgmstream/vgmstream-cli.exe'),'-i','-O',str(wem)],
        capture_output=True,creationflags=subprocess.CREATE_NO_WINDOW)
    assert r.returncode==0 and not r.stderr,(t['source'],r.stderr)
    return t['source']
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as executor:
    for i,_ in enumerate(executor.map(decode,manifest),1):
        if i%50==0: print('Décodage silencieux',i,flush=True)
capsule=Path('D:/Utilisateurs/Utilisateur/Desktop/1Content/gfx/interface/bottle_cap.dds').read_bytes()
for icon in ['resources','text_icons','sort','flat_icons','treaty_type']:
    assert (MOD/f'main_menu/gfx/interface/icons/{icon}/gold.dds').read_bytes()==capsule
print('232 morceaux décodés intégralement, 5 icônes identiques au DDS fourni.',flush=True)
