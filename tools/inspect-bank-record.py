from pathlib import Path
import struct
d=Path('loading_screen/sound/banks/windows/sb_music_logic.bnk').read_bytes()
p=60
while p<len(d):
 t=d[p];n,oid=struct.unpack_from('<II',d,p+1)
 if p<=0x71c93<=p+5+n: print(hex(p),t,n,oid,d[p:p+min(n+5,35)].hex())
 p+=5+n
