// Vérification hors jeu des références et des données audio/vidéo du thème.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const mod=fileURLToPath(new URL('../',import.meta.url));
const game=process.argv[2]||'D:/SteamLibrary/steamapps/common/Europa Universalis V/game';
const data=(f,root=mod)=>fs.readFileSync(path.join(root,f));
const text=(f,root=mod)=>data(f,root).toString('utf8').replace(/^\uFEFF/,'').replace(/\r/g,'');
const list=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?list(path.join(dir,e.name)):path.join(dir,e.name));
const files=['loading_screen','main_menu','in_game'].flatMap(d=>list(path.join(mod,d,'gui'))).filter(f=>f.endsWith('.gui')&&!f.endsWith('army_builder.gui'));
const refs=new Set();
for(const f of files){
  const key=path.relative(mod,f),s=text(key),base=text(key,game);
  let balance=0;
  for(const token of s.matchAll(/"(?:\\.|[^"\\])*"|#[^\n]*|[{}]/g)){
    if(token[0]==='{')balance++;
    if(token[0]==='}')balance--;
    assert(balance>=0,key);
  }
  assert.equal(balance,0,key);
  for(const match of s.matchAll(/"(gfx\/interface\/owb\/[^"]+\.dds)"/g)){
    const tex=data('loading_screen/'+match[1]);
    assert.equal(tex.toString('ascii',0,4),'DDS ');
    refs.add(match[1]);
  }
  for(const action of base.matchAll(/\b(?:onclick|on_action|onrightclick)\s*=\s*"[^"\n]+"/g))
    assert(s.includes(action[0]),key+' '+action[0]);
  if(key.endsWith('loading_screen.gui')){
    for(const k of ['GetLoadingScreenLoadTip','GetLoadingScreenProgress','GetLoadingScreenStatusText','GameIsConnectingMultiplayer','stand_by.dds','loopinterval = 30.06337','frame_grid = { 16 28 }'])assert(s.includes(k),k);
    assert(!/GetCurrentLoadingScreen|ecs_scene_viewer_widget|start_sound\s*=/.test(s.replace(/^\s*#.*$/gm,'')));
  }
}
const stats=text('in_game/gui/panels/left_panel/left_panel.gui');
assert(stats.includes('decreasing_value_gradient_visible')&&stats.includes('context_value_gradient_visible'));
const news=text('in_game/gui/eventwindow.gui').split('name = "owb_news_window"')[1].split('name = "expeditions_event_window"')[0];
for(const k of ['event_news_bg.dds','GetOptions','event_option_entry','GetDescription','GetTitle','GetHistoricalInfo','GenerateSceneDesc','GetUniqueImage','GetFirstCharacter','GetSecondCharacter','GameIsMultiplayer'])assert(news.includes(k),k);
let n=0;
for(const f of list(path.join(mod,'in_game/events'))){
  const s=text(path.relative(mod,f));
  for(const e of s.split(/(?=^[\w]+\.\d+\s*=\s*\{)/m)){
    if(!/^\s*event_window_type\s*=\s*owb_news_window/m.test(e))continue;
    assert(/^\s*major\s*=\s*yes/m.test(e)&&/^\s*option\s*=/m.test(e)&&/^\s*(image|illustration_tags)\s*=/m.test(e),f);
    n++;
  }
}
assert.equal(n,4);
console.log(files.length,'interfaces,',refs.size,'textures OWB référencées,',n,'actualités.');
function parse(bank){
  const map=new Map();
  for(let off=0;off<bank.length;){
    const tag=bank.toString('ascii',off,off+4),length=bank.readUInt32LE(off+4);
    if(tag==='HIRC'){
      let p=off+12;
      for(let j=0;j<bank.readUInt32LE(off+8);j++){
        const end=p+5+bank.readUInt32LE(p+1);
        map.set(bank[p]+'/'+bank.readUInt32LE(p+5),bank.subarray(p,end));
        p=end;
      }
      assert.equal(p,off+length+8);
    }
    off+=length+8;
  }
  return map;
}
const file='loading_screen/sound/banks/windows/sb_world_logic';
const bank=parse(data(file+'.bnk')),original=parse(data(file+'.bnk',game));
const snd=text(file+'.txt',game).split('\n').map(l=>l.split('\t'));
const loading=snd.filter(a=>a[5]?.includes('ev_illustrations_loadingscreens')&&a[2]!=='frontend_bg_1').map(a=>'4/'+a[1]);
assert.equal(loading.length,15);
assert.equal(bank.size,original.size);
for(const [id,b] of original){
  if(loading.includes(id)){
    assert.equal(bank.get(id).length,17);
    assert.equal(bank.get(id)[16],0);
  }else assert(bank.get(id).equals(b),id);
}
console.log('15 sons de chargement désactivés,',bank.size-15,'autres objets Wwise identiques.');
const atlas=data('loading_screen/gfx/interface/owb/stand_by.dds');
const w=atlas.readUInt32LE(16)/16,h=atlas.readUInt32LE(12)/28;
assert.equal(atlas.length,128+448*w*h/2);
assert.equal(atlas.toString('ascii',84,88),'DXT1');
const strip=Buffer.alloc(128+3*w*h/2);
atlas.copy(strip,0,0,128);
strip.writeUInt32LE(h,12);strip.writeUInt32LE(w*3,16);strip.writeUInt32LE(strip.length-128,20);
const ids=[0,224,447];
for(const [which,i] of ids.entries()){
  for(let r=0;r<h/4;r++){
    const start=128+(Math.floor(i/16)*h/4+r)*16*w*2+(i%16)*w*2;
    atlas.copy(strip,128+(r*3+which)*w*2,start,start+w*2);
  }
}
assert(!strip.subarray(128,128+2*w).equals(strip.subarray(128+2*w,128+4*w))||!strip.subarray(128+3*w*h/4,128+3*w*h/4+2*w).equals(strip.subarray(128+3*w*h/4+2*w,128+3*w*h/4+4*w)));
if(process.argv.includes('--preview')){
  const ff=process.env.FFMPEG||path.join(mod,'tools/vendor/python/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v9.0.2.exe');
  const tmp=path.join(mod,'tools/owb-filmstrip.dds');
  fs.writeFileSync(tmp,strip,{flag:'wx'});
  const result=spawnSync(ff,['-y','-v','error','-i',tmp,'-vf','scale=1152:216','-frames:v','1',path.join(mod,'tools/owb-chargement.png')],{windowsHide:true});
  fs.unlinkSync(tmp);
  assert.equal(result.status,0,result.stderr?.toString());
}
console.log('448 images de',w,'×',h,'dans la texture animée.');
