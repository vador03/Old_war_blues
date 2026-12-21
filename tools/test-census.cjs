// Validation locale sans exécutable de jeu.
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const bytes=f=>fs.readFileSync(path.resolve(__dirname,'..',f));
const read=f=>bytes(f).toString('utf8').replace(/^\uFEFF/,'').replace(/\r/g,'');
const modes=read('in_game/gfx/map/map_modes/owb_census.txt');
const values=read('in_game/common/script_values/owb_census.txt');
const colors=read('main_menu/common/named_colors/owb_census.txt');
const loc=['french','english'].map(l=>read(`main_menu/localization/${l}/owb_census_l_${l}.yml`));
const native=['nobles','clergy','burghers','laborers','soldiers','peasants','tribesmen','slaves'];
const classes=['human','ghoul','mutant','robot'];
const types=new Map();
const file=f=>'main_menu/gfx/interface/icons/'+f+'.dds';
function dds(f){
  const b=bytes(f);
  assert.equal(b.toString('ascii',0,4),'DDS ');
  assert.equal(b.length,128+128*128*4);
  assert.equal(b[131],0);
  assert(b[131+(128*64+64)*4]>248);
  return b;
}
for(const src of [modes,values,colors]){
  let braces=0;
  for(const s of src){if(s==='{')braces++;if(s==='}')assert(--braces>=0)}
  assert.equal(braces,0);
}
const bands={};
for(const id of classes){
  const key='owb_census_'+id,mode=modes.split(key+' = {')[1].split('\n}')[0];
  const count=values.split(key+'_count = {')[1].split('\n}')[0];
  const found=[...count.matchAll(/num_pop_type:(\w+)/g)].map(m=>m[1]);
  const expected=id==='human'?native:['workers','soldiers','sailors','slaves'].map(j=>'owb_'+id+'_'+j);
  assert.deepEqual(found.sort(),expected.sort());
  for(const t of found){assert(!types.has(t));types.set(t,id)}
  assert.match(mode,/category = population/);
  assert.match(mode,/LocationPopulationChanged/);
  assert.match(mode,/population > 0/);
  assert.match(count,/multiply = 1000/);
  const pct=values.split(key+'_pct = {')[1].split('\n}')[0];
  assert.match(pct,/population > 0[^]*divide = population\s+divide = 10/);
  const limits=[...mode.matchAll(/_pct >= ([\d.]+)/g)].map(m=>+m[1]);
  assert.equal(limits.length,4);
  assert(limits.every((x,i)=>x>0&&(!i||x<limits[i-1])));
  bands[id]=limits;
  const labels=[...mode.matchAll(/desc = "(\w+)"|value = (OWB_CENSUS_\w+)/g)].map(m=>m[1]||m[2]);
  for(const m of mode.matchAll(/(?:color|value) = (owb_census_\w+)/g))assert(colors.includes(m[1]+' = rgb {'));
  for(const l of loc)for(const k of [...labels,'mapmode_'+key+'_name','MAPMODE_'+key.toUpperCase()])assert(l.includes(' '+k+': '),k);
  const icon=dds(file('map_modes/'+key));
  if(id==='ghoul')for(const t of found){
    assert(icon.equals(dds(file('pops/'+t))));
    for(const culture of ['european','african','american','east_asian','indian','middle_east','east_mediterranean']){
      const stage=culture==='european'?'loading_screen':'main_menu';
      assert(icon.equals(dds(`${stage}/gfx/interface/graphical_cultures/${culture}_gfx/pops/${t}.dds`)));
    }
  }
}
let locations=0;
const totals=[0,0,0,0],presence=[0,0,0,0],buckets=classes.map(()=>[0,0,0,0,0]);
for(const [,id,body] of read('main_menu/setup/2265/06_pops.txt').matchAll(/^  (\w+) = \{\n([\s\S]*?)^  \}/gm)){
  const counts=[0,0,0,0];locations++;
  for(const [,type,size] of body.matchAll(/type = (\w+) size = ([\d.]+)/g)){
    assert(types.has(type),type);
    counts[classes.indexOf(types.get(type))]+=Math.round(+size*1000);
  }
  const n=counts.reduce((x,y)=>x+y);
  assert(n>0,id);
  for(const [i,num] of counts.entries()){
    if(!num)continue;
    totals[i]+=num;presence[i]++;
    const j=bands[classes[i]].findIndex(lim=>num*100>=n*lim);
    buckets[i][j<0?4:j]++;
  }
}
assert.equal(locations,20893);
assert.deepEqual(totals,[38242704,1752204,5092,81443]);
for(const [i,k] of classes.entries())console.log(k,totals[i],presence[i],'localités, classes de légende',buckets[i]);
