// Convertit la boucle fournie en texture BC1 pour le framedprogressbargfx d'EU5.
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const ff=process.env.FFMPEG || path.join(root,'tools/vendor/python/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v9.0.2.exe');
const source=process.argv[2]||'E:/Téléchargement/FallOut 1080p Live Wallpapers.mp4';
const w=896,h=504,cols=16,rows=28,n=cols*rows, W=w*cols,H=h*rows;
const atlas=Buffer.alloc(128+W*H/2);
atlas.write('DDS ');
[124,0x81007,H,W,W*H/2].forEach((v,i)=>atlas.writeUInt32LE(v,4+4*i));
atlas.writeUInt32LE(32,76);atlas.writeUInt32LE(4,80);atlas.write('DXT1',84);
atlas.writeUInt32LE(0x1000,108);
const video=spawn(ff,['-nostdin','-v','error','-i',source,'-an','-vf','fps='+n+'/30.0633667,scale='+w+':'+h+':flags=lanczos','-frames:v',String(n),'-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{windowsHide:true,stdio:['ignore','pipe','inherit']});
const finished=new Promise(resolve=>video.on('close',resolve));
const frame=Buffer.alloc(w*h*3), luma=new Int32Array(16);
function rgb565(i){return ((frame[i]>>3)<<11)|((frame[i+1]>>2)<<5)|(frame[i+2]>>3)}
function encode(index){
  const origin=128+Math.floor(index/cols)*h*W/2+(index%cols)*w*2;
  for(let y=0;y<h;y+=4){
    let out=origin+y*W/2;
    for(let x=0;x<w;x+=4){
      let lo=1021,hi=-1,p=0,q=0,k=0;
      for(let j=0;j<4;j++){
        let at=((y+j)*w+x)*3;
        for(let i=0;i<4;i++,at+=3){
          const v=frame[at]+2*frame[at+1]+frame[at+2];
          if(v<lo){lo=v;p=at}
          if(v>hi){hi=v;q=at}
          luma[k++]=v;
        }
      }
      let a=rgb565(q), b=rgb565(p), bits=0;
      if(a!==b){
        const d=hi-lo;
        for(let i=15;i>=0;i--){
          const z=(luma[i]-lo)*6;
          let code=z<d?1:z<3*d?3:z<5*d?2:0;
          if(a<b)code^=1;
          bits=(bits<<2)|code;
        }
      }
      atlas.writeUInt16LE(Math.max(a,b),out);atlas.writeUInt16LE(Math.min(a,b),out+2);
      atlas.writeUInt32LE(bits>>>0,out+4);out+=8;
    }
  }
}
let count=0,pos=0;
for await(const chunk of video.stdout){
  let i=0;
  while(i<chunk.length){
    const len=chunk.copy(frame,pos,i,Math.min(chunk.length,i+frame.length-pos));
    i+=len;pos+=len;
    if(pos===frame.length){encode(count++);pos=0}
  }
}
assert.equal(await finished,0); assert.equal(count,n);assert.equal(pos,0);
const file=path.join(root,'loading_screen/gfx/interface/owb/stand_by.dds');
fs.mkdirSync(path.dirname(file),{recursive:true});
fs.writeFileSync(file,atlas);
console.log(count,'images',W,H,atlas.length,'octets');
