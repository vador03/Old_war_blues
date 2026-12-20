import xml.etree.ElementTree as E
root = E.parse('tools/music-source.xml')
objects = root.findall('.//list[@name="listLoadedItem"]/object')
byid = {int(o.find('field[@name="ulID"]').get('value')):o for o in objects}
ids = [167283764,884061005,3561993834,3378130980,3704444327]
pool = byid[995813412]
sid = int(pool.find('.//field[@name="ulChildID"]').get('value')) if pool.find('.//field[@name="ulChildID"]') is not None else 0
segments = [o for o in objects if o.get('name')=='CAkMusicSegment' and o.find('.//field[@name="DirectParentID"]') is not None and o.find('.//field[@name="DirectParentID"]').get('value')=='995813412']
seg=segments[0]
ids.append(int(seg.find('field[@name="ulID"]').get('value')))
for o in objects:
    p=o.find('.//field[@name="DirectParentID"]')
    if o.get('name')=='CAkMusicTrack' and p is not None and int(p.get('value'))==ids[-1]:
        ids.append(int(o.find('field[@name="ulID"]').get('value')))
        break
for oid in list(ids):
    if oid in byid:
        ids.extend(int(f.get('value')) for f in byid[oid].findall('.//field[@name="ulActionID"]'))
for oid in ids:
    if oid not in byid: continue
    o=byid[oid]
    print('\nOBJECT',oid,o.get('name'))
    print(E.tostring(o,encoding='unicode')[:24000])
