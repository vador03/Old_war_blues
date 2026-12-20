// Dessin des surfaces, des quatre états de bouton et du panorama du menu.
const fs=require('fs'),path=require('path');
const {createCanvas}=require(process.env.CANVAS_PACKAGE||'@napi-rs/canvas');
const root=path.resolve(__dirname,'..'),ui='loading_screen/gfx/interface/owb/';
let seed=2265;
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
function output(file,c,preview){
  const w=c.width,h=c.height,rgba=c.getContext('2d').getImageData(0,0,w,h).data;
  const header=Buffer.alloc(128);header.write('DDS ');
  [124,0x100f,h,w,w*4].forEach((n,i)=>header.writeUInt32LE(n,4+4*i));
  [32,65,0,32,255,65280,16711680,4278190080,4096].forEach((n,i)=>header.writeUInt32LE(n,76+4*i));
  const dest=path.join(root,file);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(dest,Buffer.concat([header,Buffer.from(rgba)]));
  if(preview)fs.writeFileSync(path.join(__dirname,preview+'.png'),c.toBuffer('image/png'));
}
function surface(kind,tone='#dcc069',w=256,h=96){
  const button=kind==='button',c=createCanvas(w*(button?4:1),h),g=c.getContext('2d');
  for(let state=0;state<(button?4:1);state++){
    g.save();g.translate(w*state,0);
    const rect=(x,y,W,H,color)=>{g.fillStyle=color;g.fillRect(x,y,W,H)};
    const stroke=(x,color)=>{g.lineWidth=1;g.strokeStyle=color;g.strokeRect(x+.5,x+.5,w-2*x-1,h-2*x-1)};
    const base=kind==='readout'||kind==='frame'||kind==='inner';
    const grad=g.createLinearGradient(0,0,0,h);
    grad.addColorStop(0,base?'#16201c':'#49463a');grad.addColorStop(.4,base?'#101b17':'#332f26');grad.addColorStop(1,base?'#0c1311':'#201f19');
    if(kind!=='frame'){
      rect(0,0,w,h,grad);
      if(button)rect(0,0,w,h,[tone+'0d',tone+'42','#00000065','#101211a0'][state]);
      for(let y=1;y<h;y+=4)rect(0,y,w,1,'#0000001d');
      for(let i=0;i<w*h*.36;i++)rect(rand()*w,rand()*h,rand()*2+1,1,rand()<.52?'#0000002a':'#c6a57917');
      for(let i=0;i<w*h*.002;i++)rect(rand()*w,rand()*h,rand()*12,1,'#120d0b48');
    }
    if(kind!=='inner'){
      for(const [i,color] of ['#080b09','#141612','#6e6451','#37362c','#151713','#827354','#292a22','#090e0b'].entries())stroke(i,color);
      rect(7,7,w-14,1,state===2?'#000000':tone+'ad');
      if(button){
        rect(10,12,4,h-24,state===3?'#5c6055':tone);
        rect(w-14,12,4,h-24,state===3?'#5c6055':tone);
        if(state===1)stroke(8,tone);
        if(state===2)stroke(8,'#050804');
      }
      if(!button||h>70)for(const x of [6,w-6])for(const y of [6,h-6]){
        for(const [r,color] of [[4,'#0c0d0a'],[3,'#766b59'],[2,'#3b3b32']]){
          g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=color;g.fill();
        }
        rect(x-2,y-1,4,1,'#15150e');
      }
    }
    g.restore();
  }
  return c;
}
for(const k of ['metal','inner','frame','readout'])output(ui+k+'.dds',surface(k,k==='readout'?'#9ebd72':'#d99e46',256,160));
function flat(file,color){
  const c=createCanvas(8,8),g=c.getContext('2d');g.fillStyle=color;g.fillRect(0,0,8,8);output(file,c);
}
flat(ui+'phosphor.dds','#9aca74');
for(const [k,v] of Object.entries({dark_blue:'#141e19',bg_blue:'#1b2821',mid_blue:'#344637',light_blue:'#647058',dark_brown:'#26231d',bg_brown:'#373127',intense_bg_blue:'#18231b'}))
  flat((k==='intense_bg_blue'?'main_menu':'loading_screen')+'/gfx/interface/colors/'+k+'.dds',v);
const amber='#efa943',green='#98d173',red='#ed6544';
for(const [suffix,accent] of Object.entries({'':amber,_red:red,_green:green,_yellow:'#efc255'})){
  for(const alt of [false,true]){
    const f=(alt?'main_menu':'loading_screen')+'/gfx/interface/buttons/button_regular'+(alt?'_alt':'')+suffix+'.dds';
    output(f,surface('button',accent,192,64),!suffix&&!alt?'owb-buttons':null);
  }
}
for(const [name,accent] of Object.entries({button_wax_yellow:amber,button_wax_country_blue:green,button_wax_red:red,button_wax_blue:green,button_diamond:green,button_event_special_diamond:red})){
  output('main_menu/gfx/interface/buttons/'+name+'.dds',surface('button',accent,320,name.includes('wax')?112:72));
}
// Panorama original du désert. Sérigraphie à plusieurs plans et silhouette du relais.
const c=createCanvas(1920,1080),g=c.getContext('2d');
const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
const line=(points,col,w=1,fill=false)=>{
  g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
  if(fill){g.closePath();g.fillStyle=col;g.fill()}else{g.strokeStyle=col;g.lineWidth=w;g.stroke()}
};
const dot=(x,y,r,col)=>{g.fillStyle=col;g.beginPath();g.arc(x,y,r,0,7);g.fill()};
const sky=g.createLinearGradient(0,0,0,830);
for(const [p,col] of [[0,'#1c2927'],[.35,'#65583f'],[.73,'#dc8d49'],[1,'#ffc06b']])sky.addColorStop(p,col);
rect(0,0,1920,1080,sky);
const glow=g.createRadialGradient(1130,503,124,1130,503,594);
glow.addColorStop(0,'#ffb35395');glow.addColorStop(1,'#ffa14600');rect(0,0,1920,1080,glow);
dot(1130,503,183,'#f9d38b');
for(let i=0;i<320;i++){
  const x=rand()*2050-130,y=180+rand()*520,l=15+rand()**3*510;
  line([[x,y],[x+l*.55,y-rand()*8],[x+l,y-5],[x+l*.42,y+rand()*5]],rand()>.5?'#edb97438':'#563d292b',0,true);
}
function ridge(Y,freq,amp,col){
  const p=[[0,1080]];
  for(let x=0;x<=1930;x+=5){
    p.push([x,Y+amp*(Math.sin(x/freq)+.53*Math.cos(x/44)+.23*Math.sin(x/17)+.13*Math.sin(x/6))+(rand()-.5)*8]);
  }
  p.push([1930,1080]);line(p,col,0,true);
}
ridge(683,128,56,'#ac6542');
ridge(725,119,50,'#875338');
const rust='#604030';
for(let x=680;x<1720;){
  const w=10+Math.floor(rand()*45),h=rand()**2*124+35,y=742-h;
  rect(x,y,w,h+90,rust);
  for(let a=0;a<w;a+=5)rect(x+a,y-rand()*18,5,20,rust);
  if(rand()<.4)rect(x+w/2,y-34,2,35,rust);
  for(let a=4;a<w-5;a+=7)for(let b=16;b<h;b+=10)if(rand()>.74)rect(x+a,y+b,3,5,'#c38d5170');
  x+=w+rand()*12;
}
ridge(795,217,58,'#44332a');
const ink='#201f1b';
function mast(x,b,h){
  const t=b-h;
  for(let i=0;i<=12;i++){
    const y=t+i*h/12,a=5+i*4.1,z=a+4.1;
    line([[x-a,y],[x+a,y]],ink,4);
    if(i<12){
      line([[x-a,y],[x+z,y+h/12]],ink,3);line([[x+a,y],[x-z,y+h/12]],ink,3);
    }
  }
  for(const s of [-1,1]){
    line([[x+s*5,t],[x+s*54,b]],ink,6);
    line([[x+s*16,t+h*.2],[x+s*255,b]],ink,2);
    line([[x+s*34,t+h*.6],[x+s*309,b]],ink,1.5);
  }
  rect(x-2,t-68,4,68,ink);dot(x,t-69,5,'#ff6439');
  for(const n of [2,5,9]){
    const y=t+h*n/12;
    rect(x-55,y,110,7,ink);rect(x-53,y-14,106,2,ink);
    for(let i=-52;i<=52;i+=13)rect(x+i,y-14,2,18,ink);
  }
  for(const [dx,y] of [[-26,t+110],[32,t+260]]){
    g.save();g.translate(x+dx,y);g.rotate(dx<0?-.51:.51);g.scale(dx<0?1:-1,1);
    g.beginPath();g.arc(0,0,31,-1.34,1.34);g.fillStyle=ink;g.fill();
    line([[7,-30],[-12,0],[7,30]],ink,2);dot(-11,0,4,ink);g.restore();
  }
}
mast(1442,861,618);
ridge(915,238,93,ink);
for(let i=0;i<5;i++){
  const x=1060-i*129,y=760-i*i*8;
  g.save();g.translate(x,y);g.rotate(-.07+i*.024);
  rect(-4,-5,9,250,ink);rect(-32,14,64,5,ink);
  for(const v of [-26,23])rect(v,7,4,10,ink);
  g.restore();
  if(i<4)for(const dx of [-24,24]){
    g.beginPath();g.moveTo(x+dx,y+9);g.quadraticCurveTo(x-72+dx,y+44,x-129+dx,769-(i+1)**2*8);
    g.strokeStyle=ink;g.lineWidth=1.6;g.stroke();
  }
}
ridge(986,168,39,'#101410');
for(let i=0;i<280;i++){
  const x=rand()*1920,y=974+Math.sin(x/168)*40+rand()*60;
  for(let j=0;j<4;j++)line([[x,y],[x+rand()*19-10,y-rand()*26]],'#101410',2);
}
const shade=g.createRadialGradient(1030,550,370,1030,550,1070);
shade.addColorStop(0,'#040a0500');shade.addColorStop(1,'#010704ca');rect(0,0,1920,1080,shade);
for(let i=0;i<168000;i++)rect(rand()*1920,rand()*1080,rand()*2+1,rand()*2,rand()>.48?'#120f0a29':'#f6d29a1e');
for(let y=0;y<1080;y+=4)rect(0,y,1920,1,'#0b150f1a');
output(ui+'relay.dds',c,'owb-relay');
