// Quatre vignettes de carte et icônes de population, DDS RGBA8 à alpha droit.
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const {createCanvas,loadImage,Path2D}=require(process.env.CANVAS_PACKAGE||'@napi-rs/canvas');
const root=path.resolve(__dirname,'..');
function put(file,c){
  const w=c.width,h=c.height,rgba=c.getContext('2d').getImageData(0,0,w,h).data;
  const header=Buffer.alloc(128);header.write('DDS ');
  [124,0x100f,h,w,w*4].forEach((n,i)=>header.writeUInt32LE(n,4+4*i));
  [32,65,0,32,255,65280,16711680,4278190080,4096].forEach((n,i)=>header.writeUInt32LE(n,76+4*i));
  const dest=path.join(root,file);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  assert(rgba[3]===0&&rgba[(w*h-1)*4+3]===0&&rgba[(64*w+64)*4+3]>=250);
  fs.writeFileSync(dest,Buffer.concat([header,Buffer.from(rgba)]));
}
async function run(){
 const sheet=createCanvas(512,128),p=sheet.getContext('2d');
 p.fillStyle='#242824';p.fillRect(0,0,512,128);
 const icon=await loadImage(path.join(__dirname,'owb-ghoul.png'));
 const cultures=['european','african','american','east_asian','indian','middle_east','east_mediterranean'];
 for(const [i,id] of ['human','ghoul','mutant','robot'].entries()){
  const c=createCanvas(128,128),g=c.getContext('2d'), ink='#16130f';
  g.lineJoin='round';g.lineCap='round';
  function draw(d,color,w=3,stroke=ink){
    const s=new Path2D(d);
    if(color){g.fillStyle=color;g.fill(s)}
    if(w){g.strokeStyle=stroke;g.lineWidth=w;g.stroke(s)}
  }
  function dot(x,y,r,col,ry=r){
    g.beginPath();g.ellipse(x,y,r,ry,0,0,Math.PI*2);g.fillStyle=col;g.fill();
  }
  if(id==='ghoul')g.drawImage(icon,0,0,128,128);
  if(id==='human'){
    draw('M30 50 Q26 25 61 24 Q100 23 98 68 Q113 75 94 87 L85 90 Q75 113 53 111 Q38 110 35 96 L31 81 Q21 77 25 70Z','#c58960');
    draw('M33 51Q27 67 28 76L36 79Q37 99 54 102Q72 100 74 82L78 62Z','#f4c38b',0);
    draw('M31 54 Q8 45 26 25 Q23 35 34 31 Q42 3 75 18 Q106 9 104 46 Q118 59 99 73 Q97 63 86 73 L80 76 L77 59 Q69 59 68 42 Q44 59 31 54Z','#623f2c');
    draw('M29 40 Q46 35 49 24 M53 39Q75 20 86 27 M85 39Q100 43 94 57',null,4,'#a47147');
    dot(39,66,3,ink,6);dot(64,65,3,ink,6);
    draw('M49 70L44 79L50 81 M47 92Q60 95 68 86 M91 80Q93 73 97 76',null,2.4);
  }
  if(id==='mutant'){
    draw('M17 53 Q23 16 62 15 Q100 13 107 52 L104 69 Q118 78 102 89 L99 103 L77 113 H36 L20 100 L17 83 L12 75Z','#777b40',4);
    draw('M23 51 Q25 23 59 20 Q86 18 98 48 L72 48 L55 58 L28 47Z','#b4b969',0);
    draw('M19 54 L48 62 L42 71 L22 66Z M57 61 L90 50 L82 67 L61 71Z',ink,2);
    dot(34,63,4,'#ffe182',2);dot(71,63,4,'#ffe182',2);
    draw('M19 50L48 57L57 56L88 46 M49 64L40 74L51 76L61 73L56 66',null,3);
    draw('M22 84 L34 78 L69 78 L82 87 L76 96 L32 96Z','#30231a',3);
    for(let k=0;k<5;k++)draw(`M${30+k*9} 92l1 -9h6l1 9Z`,'#ddc791',1.3);
    draw('M19 87L31 95L73 94L91 82L87 101L73 110L40 111L23 101Z','#9a9f56',2);
    draw('M34 38L49 43L68 38 M43 32L58 34 M85 34L75 47 M84 44L78 39',null,2,'#626535');
  }
  if(id==='robot'){
    draw('M69 45L83 15',null,7);draw('M69 45L83 15',null,3,'#9bafa9');
    dot(84,15,8,ink);dot(84,15,5,'#ff9944');
    draw('M17 58L11 62V82L20 86L99 89L116 81V60L97 57Z','#557583',4);
    draw('M20 53Q22 28 57 29Q96 29 104 54L101 90L82 107L41 108L21 92Z','#607e8a',4);
    draw('M26 50Q26 33 60 33Q86 33 96 50L94 78L79 95H33L24 79Z','#9bb9bd',0);
    draw('M24 55L88 53L91 74L28 79Z','#182f35');
    for(const x of [40,73]){dot(x,65,9,'#438a8f');dot(x,65,6,'#b4ffed');dot(x-2,63,2,'#fff')}
    draw('M36 87L79 85L76 101L39 102Z','#465359',2.4);
    for(let x=43;x<=72;x+=7)draw(`M${x} 90v8`,null,3);
    draw('M40 43L73 41',null,3,'#d7e5df');
  }
  p.drawImage(c,i*128,0);
  put('main_menu/gfx/interface/icons/map_modes/owb_census_'+id+'.dds',c);
  if(id==='ghoul')for(const role of ['workers','soldiers','sailors','slaves']){
    const name='owb_ghoul_'+role+'.dds';
    put('main_menu/gfx/interface/icons/pops/'+name,c);
    for(const culture of cultures)put((culture==='european'?'loading_screen':'main_menu')+'/gfx/interface/graphical_cultures/'+culture+'_gfx/pops/'+name,c);
  }
 }
 fs.writeFileSync(path.join(__dirname,'owb-census.png'),sheet.toBuffer('image/png'));
}
run().catch(e=>{console.error(e);process.exitCode=1;});
