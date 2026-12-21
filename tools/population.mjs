// Node >= 16.13, sans dépendances. Vérification par défaut, --write pour générer.
import fs from 'node:fs';
import path from 'node:path';
import {inflateSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const mod=fileURLToPath(new URL('../',import.meta.url));
const root=path.resolve(process.argv.slice(2).find(a=>!a.startsWith('--'))||
  'D:/SteamLibrary/steamapps/common/Europa Universalis V/game');
const write=process.argv.includes('--write');
const gameFile='main_menu/setup/2265/06_pops.txt';
const dir='tools/population-2265/';
const M='in_game/map_data/', C='in_game/common/', V='main_menu/setup/1337/';
const slurp=p=>fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'').replace(/\r/g,'');
const read=f=>slurp(path.join(root,f)).replace(/#.*/g,'');
const unique=(m,k,v)=>{assert(!m.has(k),'Doublon '+k);m.set(k,v)};
const words=s=>new Set(s.trim().split(/\s+/));
const sum=a=>a.reduce((s,n)=>s+n,0);
const sorted=(a,b)=>a<b?-1:a>b?1:0;
const sortedKeys=m=>[...m.keys()].sort(sorted);
const number=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ');
const size=n=>Math.floor(n/1000)+'.'+String(n%1000).padStart(3,'0');
const percent=(n,d)=>(100*n/d).toFixed(2).replace('.',',')+' %';
const choice=(s,key)=>new RegExp('\\b'+key+'\\s*=\\s*([^\\s}]+)').exec(s)?.[1];
const noise=key=>{let h=2166136261;for(const c of key)h=Math.imul(h^c.charCodeAt(0),16777619);return (h>>>0)/4294967296};
const lists=(p)=>fs.readdirSync(p,{withFileTypes:true}).flatMap(f=>{
  const file=path.join(p,f.name);
  return f.isDirectory()?lists(file):[file];
});
const database=folder=>{
  const result=new Set();
  for(const base of [root,mod]){
    const p=path.join(base,C,folder);
    if(!fs.existsSync(p))continue;
    for(const f of lists(p).filter(n=>n.endsWith('.txt'))){
      if(base===root&&fs.existsSync(path.join(mod,path.relative(root,f))))continue;
      let depth=0;
      for(const m of slurp(f).replace(/#.*/g,'').matchAll(/([^\s#={}]+)\s*=\s*\{|[{}]/g)){
        if(!depth&&m[1])result.add(m[1]);
        depth+=m[0]==='}'?-1:1;
      }
    }
  }
  return result;
};
const types=database('pop_types'),cultures=database('cultures'),religions=database('religions');
const enclave=words('hilo ka_u kaua_i kohala kona lahaina maui moloka_i o_ahu tabuaeran');
const cathedral=words('ineseno tepotahal tachi koyeti yawdanshi tulumni hometwoli');
assert(!fs.existsSync(path.join(mod,M)),'Carte modifiée, réexaminer les correspondances.');
assert(!fs.existsSync(path.join(mod,V,'06_pops.txt')),'La référence de 1337 a changé.');
assert(/countries\s*=\s*\{\s*countries\s*=\s*\{\s*\}/.test(slurp(path.join(mod,'main_menu/setup/2265/10_countries.txt'))),'Vérifier les nouvelles factions');
assert(/start_date\s*=\s*2265\.1\.1\b/.test(slurp(path.join(mod,'main_menu/common/bookmarks/00_bookmarks.txt'))));
const map=read(M+'default.map'), colors=new Map(), points=new Map(), geo=new Map(), templates=new Map();
const exclusions=new Map();
for(const k of ['sea_zones','lakes','impassable_mountains','non_ownable']){
  const content=new RegExp('\\b'+k+'\\s*=\\s*\\{([^}]*)\\}').exec(map)[1];
  for(const id of words(content))exclusions.set(id,k);
}
for(const x of read(M+'named_locations/00_default.txt').matchAll(/^\s*([^\s=]+)\s*=\s*([0-9a-f]{1,6})\b/gim))
  unique(colors,x[1],parseInt(x[2],16));
assert.equal(new Set(colors.values()).size,colors.size,'Couleur dupliquée');
for(const id of exclusions.keys())assert(colors.has(id),id);
const stack=[];
for(const x of read(M+'definitions.txt').matchAll(/([^\s={}]+)\s*=\s*\{|\}|[^\s={}]+/g)){
  if(x[1])stack.push(x[1]);
  else if(x[0]==='}')stack.pop();
  else if(colors.has(x[0])&&!exclusions.has(x[0]))unique(geo,x[0],[...stack]);
}
for(const x of read(M+'location_templates.txt').matchAll(/^\s*([^\s=]+)\s*=\s*\{(.*)$/gm))
  if(!exclusions.has(x[1]))unique(templates,x[1],x[2]);
// Lire le PNG RVB en mémoire. Choisir le pixel intérieur le plus proche du centroïde.
// L'origine des coordonnées du CSV est le coin supérieur gauche du fichier.
const river=new Set();
function png(name,bpp){
  const img=fs.readFileSync(path.join(root,M,name));
  const w=img.readUInt32BE(16),h=img.readUInt32BE(20),chunks=[];
  assert.deepEqual([...img.subarray(24,29)],[8,bpp===3?2:3,0,0,0]);
  for(let i=8;i<img.length;){
    const len=img.readUInt32BE(i);
    if(img.toString('ascii',i+4,i+8)==='IDAT')chunks.push(img.subarray(i+8,i+8+len));
    i+=12+len;
  }
  const bytes=inflateSync(Buffer.concat(chunks)),step=w*bpp+1;
  assert.equal(bytes.length,h*step);
    for(let y=0;y<h;y++){
      const start=y*step+1,filter=bytes[start-1];
      if(filter){
        assert(filter<=4);
        for(let i=start;i<start+step-1;i++){
          const a=i-start>=bpp?bytes[i-bpp]:0,b=y?bytes[i-step]:0,c=y&&i-start>=bpp?bytes[i-step-bpp]:0;
          let v=a;
          if(filter===2)v=b;
          if(filter===3)v=(a+b)>>1;
          if(filter===4){
            const pa=Math.abs(b-c),pb=Math.abs(a-c),pc=Math.abs(a+b-2*c);
            v=pa<=pb&&pa<=pc?a:pb<=pc?b:c;
          }
          bytes[i]+=v;
        }
      }
    }
  return {bytes,w,h,step};
}
function positions(){
  const {bytes,w,h,step}=png('locations.png',3), water=png('rivers.png',1);
  assert.deepEqual([w,h],[water.w,water.h]);
  const index=new Uint32Array(1<<24),stats=[null];
  for(const [id,col] of colors)if(!exclusions.has(id)){
    index[col]=stats.length;stats.push({id,n:0,x:0,y:0,d:Infinity,wet:0});
  }
  for(let pass=0;pass<2;pass++){
    for(let y=0;y<h;y++){
      for(let x=0,i=y*step+1;x<w;x++,i+=3){
        const s=stats[index[(bytes[i]<<16)+(bytes[i+1]<<8)+bytes[i+2]]];
        if(!s)continue;
        if(!pass){
          s.x+=x;s.y+=y;s.n++;
          const v=water.bytes[y*water.step+1+x];
          if(v>=3&&v<=11)s.wet++;
        }
        else {
          const d=(s.x-x)**2+(s.y-y)**2;
          if(d<s.d){s.d=d;s.xp=x;s.yp=y}
        }
      }
    }
    if(!pass)for(const s of stats)if(s?.n){s.x/=s.n;s.y/=s.n}
  }
  for(const s of stats)if(s?.n){
    points.set(s.id,[s.xp,s.yp]);
    if(s.wet>=3)river.add(s.id);
  }
}
positions();
const orphans=[...colors.keys()].filter(id=>!exclusions.has(id)&&!points.has(id));
assert.deepEqual(orphans.sort(),['bul_toha','kaurareg','quasmigdo','the_outback']);
assert.equal(points.size,20893,'Carte différente de la version examinée');
assert.deepEqual(sortedKeys(points),sortedKeys(geo));
assert.deepEqual(sortedKeys(points),sortedKeys(templates));
const names=new Map();
for(const file of ['location_names/location_names_l_french.yml','cultural_and_languages_l_french.yml']){
  const content=slurp(path.join(root,'main_menu/localization/french',file));
  for(const x of content.matchAll(/^\s*([\w.-]+):\d*\s*"([^"]+)"/gm))if(!names.has(x[1]))names.set(x[1],x[2]);
}
const vanilla=read(V+'06_pops.txt'),ref=new Map();
let readCount=0;
for(const x of vanilla.matchAll(/^([^\s=]+)\s*=\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/gm)){
  const pairs=new Map(),jobs=new Map();
  for(const pop of x[2].matchAll(/\bdefine_pop\s*=\s*\{([^{}]*)\}/g)){
    readCount++;
    const [role,s,c,r]=['type','size','culture','religion'].map(k=>choice(pop[1],k));
    const n=Math.round(+s*1000),pair=c+' '+r;
    assert(Number.isSafeInteger(n)&&n>=0&&types.has(role),pop[0]);
    if(n){pairs.set(pair,(pairs.get(pair)||0)+n);jobs.set(role,(jobs.get(role)||0)+n)}
  }
  unique(ref,x[1],{pairs,jobs,n:sum([...pairs.values()])});
}
assert.equal(readCount,(vanilla.match(/\bdefine_pop\s*=/g)||[]).length);
for(const [id,{n}] of ref)if(n)assert(points.has(id),'Population de référence hors carte '+id);
const ports=new Set(read(M+'ports.csv').split('\n').slice(1).map(l=>l.split(';')[0].trim()));
const ranks=new Map([...read(V+'07_cities_and_buildings.txt').matchAll(/^\s*([\w.-]+)\s*=\s*\{\s*rank\s*=\s*(\w+)/gm)].map(x=>[x[1],x[2]]));

// Valeurs de conception. Les secteurs Fallout sont des rapprochements à l'échelle
// régionale, jamais des propriétaires ou des coordonnées exactes d'abris.
// [aire vérifiée, poids de refuge, exposition, part goule, part mutante, motif]
const sites={
  yaanga:['california',36,.8,.165,.014,'Bassin de Los Angeles, Boneyard. Habitat récupéré et convois de la RNC'],
  kukamonga:['california',15,.45,.095,0,'Arrière-pays du Boneyard, ateliers et approvisionnement des caravanes'],
  chochenyo:['california',23,.63,.123,0,'Rive orientale de la baie de San Francisco, échanges entre communautés côtières'],
  kitanemuk:['california',13,.4,.088,0,'Passages au nord de Los Angeles, relais de convois vers le désert'],
  yashikumne:['california',14,.24,.051,0,'Plaine du San Joaquin, surplus de maïs et protection des convois'],
  tulumni:['california',12,.85,.39,0,'Sud de la vallée centrale, poches irradiées et communauté de goules proposée'],
  tachi:['california',11,.26,.061,0,'Vallée centrale, établissements agricoles alimentés par le bassin fluvial'],
  ivanpah:['great_basin',6,.61,.112,0,'Entrée méridionale du Mojave, caravanes dépendantes des citernes'],
  moapa:['great_basin',8,.55,.102,0,'Nord-est du bassin de Las Vegas, relais locaux et accès à la vallée de la Virgin'],
  tovusidokado:['great_basin',5,.77,.24,.105,'Ouest du Nevada, communauté minière mixte inspirée de Broken Hills, emplacement approximatif'],
  cui_yui_ticutta:['great_basin',7,.58,.205,0,'Bassin de Pyramid Lake, pêche et ateliers de récupération du Nevada'],
  shawmut:['massachusetts',18,.76,.185,0,'Bassin de Boston, ruines portuaires et refuges du Commonwealth'],
  manhattan:['hudson',8,.96,.275,0,'Estuaire de New York, îlots habités dispersés dans les ruines contaminées'],
  anacostia:['maryland',11,.96,.245,.057,'Washington, ruines de la capitale et communautés de goules du bassin du Potomac'],
  monocacy:['maryland',6,.68,.089,.092,'Bassin du Potomac, groupes itinérants associés au foyer de l’Abri 87, site exact inconnu'],
  kanawha:['west_virginia',7,.69,.152,.073,'Appalaches, groupes dispersés issus du foyer régional de Huntersville'],
  tenochtitlan:['mexihko',21,.79,.162,0,'Vallée de Mexico, récupération urbaine et cultures irriguées proposées'],
  fushun_liaoyang:['liaodong',0,.86,.206,.084,'Hypothèse du mod hors canon. Ancien bassin charbonnier de Fushun, refuge souterrain de mutants déplacés'],
  ukhaa_khudag:['western_gobi',0,.72,.148,.157,'Hypothèse du mod hors canon. Petit camp de mutants sur une concession houillère isolée du Gobi']
};
const africaHubs={
  cairo:14,alexandria:9,aswan:6,omdurman:6,sennar:5,lalibela:4,
  tunis:6,algiers:6,oran:4,fez:5,marrakesh:4,kairouan:3,
  gao:5,timbuktu:3,djenne:6,kano:9,katsina:5,benin:8,ife:7,
  mogadishu:5,mombasa:8,zanzibar:6,kilwa_kisiwani:4,sofala:3,maputo:4
};
const food=words('wheat rice maize potato millet legumes fruit olives livestock fish');
const industry=words('iron coal copper tin lead mercury saltpeter silver goods_gold');
const africanBasins=words('lower_egypt upper_egypt nubia_proper lower_niger gao timbuktu mali zarma victoria malawi kongo kasongo equatoria zambezi okavango');
const africanHighlands=words('northern_ethiopia central_ethiopia southern_ethiopia cameroon_highlands rift_valley malagasy_highlands');
const northBasins=words('mississippi missouri ohio tennessee michigan illinois wisconsin superior eastern_ontario western_ontario louisiana arkansas hudson lower_canada');
const westFarms=words('northern_yokut southern_yokut miwok nomlaki sacramento aacistak');
const ecoNames={europe:'Europe',asia:'Asie',africa:'Afrique',north_america:'Amérique du Nord',south_america:'Amérique du Sud',oceania:'Océanie'};
const dryClimates=words('arid cold_arid'), coldClimates=words('arctic subpolar');
const band=n=>n<100?'Camp isolé':n<500?'Hameau':n<2000?'Village':n<8000?'Bourg':n<25000?'Centre régional':'Pôle majeur';
// Méthode des plus grands restes. Les parts entières restent additives à toutes les échelles.
function divide(total,weights){
  const denominator=sum(weights);
  assert(total>=0&&Number.isSafeInteger(total)&&denominator>0);
  const exact=weights.map(w=>total*w/denominator),parts=exact.map(Math.floor);
  const order=parts.map((n,i)=>i).sort((a,b)=>(exact[b]-parts[b])-(exact[a]-parts[a])||a-b);
  for(let i=0,left=total-sum(parts);i<left;i++)parts[order[i]]++;
  return parts;
}
const rows=[];
for(const [id,[mapX,mapY]] of points){
  const [world,sub,region,area,province]=geo.get(id);
  const continent=id==='bermuda'?'north_america':id==='st_helena'?'africa':world==='america'?sub:world;
  assert(ecoNames[continent]&&names.has(id)&&ref.has(id)&&province,id);
  const template=templates.get(id),source=ref.get(id);
  const [top,veg,climate,raw]=['topography','vegetation','climate','raw_material'].map(k=>choice(template,k));
  const pairs=[...source.pairs];
  if(!pairs.length)pairs.push([choice(template,'culture')+' '+choice(template,'religion'),1]);
  // Conserver les changements de culture et de religion du scénario 2265.
  for (const pair of pairs) {
    if (enclave.has(id)) pair[0]='Enclave_culture '+pair[0].split(' ')[1];
    if (cathedral.has(id)) pair[0]=pair[0].split(' ')[0]+' OWB_Master';
  }
  for(const [pair] of pairs){
    const [c,r]=pair.split(' ');
    assert(cultures.has(c)&&religions.has(r),id+' '+pair);
  }
  const site=sites[id],aid=area.replace(/_area$/,''),pid=province.replace(/_province$/,'');
  if(site)assert.equal(aid,site[0],id);
  const rank=ranks.get(id)||'rural_settlement';
  const town=({town:1,city:2,megalopolis:3})[rank]||0;
  const wet=river.has(id),port=ports.has(id),farm=veg==='farmland',crop=food.has(raw),mine=industry.has(raw);
  const desert=veg==='desert',dry=dryClimates.has(climate),cold=coldClimates.has(climate);
  const mountain=top==='mountains'||top==='mountain_wasteland';
  const oasis=wet&&(dry||desert), isolated=top==='atoll'||top==='mountain_wasteland';
  const hub=africaHubs[id]||0;
  if(hub)assert.equal(continent,'africa',id);
  const exposure = site?.[2] ?? Math.min(.92, .045 + town*.13 + (mine ? .17 : 0) +
    (port ? .07 : 0) + noise('zone'+province)*.21 + noise('ruine'+id)*.15);
  const vegetationFactor = desert ? (wet ? .61 : .16) : veg==='sparse' ? .68 : veg==='jungle' ? .79 : 1;
  const climateFactor = dry ? (wet ? .91 : .49) : climate==='arctic' ? .115 :
    climate==='subpolar' ? .38 : climate.endsWith('semi_arid') ? .81 : 1;
  const stress = vegetationFactor * climateFactor * (mountain ? .56 : top==='wetlands' ? .8 : 1) * (isolated ? .48 : 1);
  const supply=1+.44*wet+.25*port+.58*farm+.42*crop+.14*mine+.09*(raw==='medicaments');
  const refuge=1+town*.57+Math.min(1.6,(site?.[1]||0)/9)+hub*.09;
  const risk=1-exposure*.54;
  const base=Math.sqrt(Math.min(265000,source.n)+400)*stress*supply*refuge*risk*(.85+.30*noise('abri'+id));
  // Deux enveloppes régionales distinctes, puis un réseau de refuges californiens.
  let extra=0,reason='';
  if(continent==='north_america'){
    const basin=northBasins.has(aid)&&wet,fields=farm||crop||westFarms.has(pid);
    const rail=mine&&(wet||port),crossing=port||town>0;
    const safe=westFarms.has(pid)||pid==='chumash'||pid==='mojave';
    extra=stress*(.9*wet+1.1*fields+.66*crossing+.84*basin+.62*rail+.48*safe)*(.68+.32*risk)*(.78+.44*noise('n'+id));
    if(!source.n&&cold)extra=0;
    if(extra)reason=basin?'Réseau fluvial et échanges des bassins intérieurs':safe?'Caravanes et exploitations de Californie':fields?'Terres nourricières et réserves locales':rail?'Récupération et transport de matériaux':wet?'Communauté riveraine':'Relais côtier ou urbain';
  }
  if(continent==='africa'){
    const basin=africanBasins.has(aid)&&(wet||farm||crop),upland=africanHighlands.has(aid)&&!desert;
    extra=stress*(.94*wet+.94*crop+1.22*farm+.8*port+1.5*basin+1.08*upland+.56*town)*(.76+.48*noise('a'+id));
    if(!source.n)extra*=.25;
    if(extra)reason=basin?'Eau et terres productives des bassins africains':upland?'Hautes terres et cultures de refuge':wet?'Agriculture riveraine':crop||farm?'Réserve vivrière locale':'Échanges côtiers ou relais urbain';
    if(hub)reason='Pôle de refuge et de redistribution proposé autour de '+names.get(id);
  }
  rows.push({id,mapX,mapY,world,sub,region,area,province,continent,top,veg,climate,raw,pairs,source,site,hub,
    rank,town,wet,port,farm,crop,mine,cold,dry,desert,mountain,oasis,isolated,exposure,base,extra,reason,
    floor:Math.max(pairs.length,isolated||climate==='arctic'||(desert&&!wet)?18:45)});
}
assert.equal(rows.filter(r=>r.site).length,Object.keys(sites).length);
assert.equal(rows.filter(r=>r.hub).length,Object.keys(africaHubs).length);
assert.equal(sum(rows.map(r=>r.source.n)),393828489);
const baseline=divide(32000000-sum(rows.map(r=>r.floor)),rows.map(r=>r.base));
rows.forEach((r,i)=>{r.initial=baseline[i]+r.floor;r.total=r.initial});
function raise(pool,amount,weight){
  const delta=divide(amount,pool.map(weight));
  pool.forEach((r,i)=>r.total+=delta[i]);
}
const north=rows.filter(r=>r.continent==='north_america'),africa=rows.filter(r=>r.continent==='africa');
raise(north,3260000,r=>r.extra);
// Les établissements importants s'appuient sur les villages du même bassin.
// La majeure partie du supplément va à leur arrière-pays viable.
const coast=north.filter(r=>r.area==='california_area');
const inland=north.filter(r=>r.area!=='california_area');
const corridors=new Set(inland.filter(r=>r.site).map(r=>r.province));
raise(coast,215000,r=>r.site?.[1]||0);
raise(coast,345000,r=>!r.site?r.extra*(r.wet||r.farm||r.crop?1.3:.55):0);
raise(inland,156000,r=>r.site?.[1]||0);
raise(inland,224000,r=>!r.site&&corridors.has(r.province)?r.extra:0);
for(const r of north)if(!r.site&&r.extra&&(corridors.has(r.province)||r.area==='california_area'))
  r.reason+=' • ravitaillement des pôles voisins';
raise(africa,3400000,r=>r.extra);
raise(africa,400000,r=>r.hub);
assert.equal(sum(rows.map(r=>r.total)),40000000);

// Les emplois restent des types de population. Les couples culture/religion
// sont répartis séparément, avec conservation des deux marges entières.
const jobKeys=['peasants','laborers','burghers','tribesmen','soldiers','slaves','clergy','nobles',
  ...['ghoul','mutant','robot'].flatMap(g=>['workers','soldiers','sailors','slaves'].map(j=>'owb_'+g+'_'+j))];
for(const job of jobKeys)assert(types.has(job),job);
// Parc initial récupéré. Les ateliers sont des hypothèses de scénario.
const depots = new Map();
for (const r of rows) {
  const capacity = r.site || r.hub ? 1.8 : r.town ? 1.4 : r.mine ? 1.2 : r.port ? 1 : r.farm || r.crop ? .65 : .45;
  r.maintenance = capacity * Math.sqrt(r.total);
  const old = depots.get(r.region);
  if (!old || old.maintenance < r.maintenance) depots.set(r.region, r);
}
function recoveredRobots(r) {
  const base = depots.get(r.region) === r || r.hub || r.site?.[1];
  const chance = r.town ? .84 : r.mine ? .71 : r.port ? .52 : r.farm || r.crop ? .28 : .09;
  if (r.total < 150 || (!base && noise('atelier-'+r.id) >= chance)) return 0;
  // La maintenance limite la taille du parc même dans les grandes agglomérations.
  return Math.max(1, Math.min(Math.floor(r.total * .018),
    Math.round(r.maintenance * (.13 + .36 * noise('pieces-'+r.id)))));
}
function compose(r){
  const {id,total,source,site,hub,port,raw,wet,crop,mine,town,exposure,sub,province}=r;
  const urban=!!(town||hub||site?.[1]||total>=8000);
  const local=noise(id+'-communaute'),regional=.62+noise(sub+'-goules')*.69;
  const ghoulRate=site?.[3]??(local<.095&&exposure<.4?0:
    Math.min(.38,regional*(.009+.21*exposure**1.55+(mine ? .024 : 0))*(.36+1.36*local)+
      (noise(province+'-refuge') > .966 ? .126 : 0)));
  const mutantRate=site?.[4]||0;
  const [human,ghoul,mutant]=divide(total,[1-ghoulRate-mutantRate,ghoulRate,mutantRate]);
  assert(human>total/2&&(!mutant||['north_america','asia'].includes(r.continent)));
  const robot = recoveredRobots(r);
  Object.assign(r,{human,ghoul,mutant,robot,total:total+robot});
  assert(human > r.total/2);
  const force=site?.[1]||hub,frontier=!!(site||r.desert||r.mountain||exposure>.46);
  const militia=total>=120&&(!!force||urban||mine||noise('veille'+id)<(frontier ? .63 : .26));
  const sail=port&&total>=150,enslaved=source.jobs.has('slaves')&&!force&&total>=650&&noise('captifs'+id)<.24;
  const tribes=(source.jobs.get('tribesmen')||0)/Math.max(source.n,1);
  const jobs=new Map();
  function assign(n,weights){
    if(n===0)return;
    const names=Object.keys(weights),selected=divide(n,Object.values(weights));
    names.forEach((name,i)=>{if(selected[i])jobs.set(name,selected[i])});
  }
  assign(human,{
    peasants:(urban?29:51)+(r.farm?19:0)+(crop?13:0)+(wet?7:0),
    laborers:(urban?43:27)+(mine?29:0)+(raw==='lumber'?9:0)+(r.desert?11:0),
    burghers:urban?15+town*2:port||total>950?5:0,
    tribesmen:tribes*(urban?13:43)+(r.isolated?15:0),
    soldiers:militia?(force?9:frontier?5:2)+noise('garde'+id)*3:0,
    port_labor:sail?(raw==='fish'?8:4):0,
    slaves:enslaved?3:0,clergy:total>=750&&source.jobs.has('clergy')?1:0,
    nobles:urban&&source.jobs.has('nobles')&&total>=1700?1:0
  });
  assign(ghoul,{owb_ghoul_workers:87,owb_ghoul_soldiers:militia&&ghoul>=30?(force?9:4):0,
    owb_ghoul_sailors:sail&&ghoul>=36?6:0,owb_ghoul_slaves:enslaved&&ghoul>=90?2:0});
  assign(mutant,{owb_mutant_workers:mine?84:63,owb_mutant_soldiers:mine?16:37,
    owb_mutant_sailors:sail&&mutant>120?4:0});
  assert.equal(sum([...jobs.values()]),total);
  const weights=r.pairs.map(([,n])=>n),quantities=divide(total-weights.length,weights).map(n=>n+1);
  const groups=r.pairs.map(([pair],i)=>({pair,left:quantities[i],n:quantities[i]}));
  // Répartir chaque métier au prorata des couples encore disponibles.
  // Traiter le métier majoritaire en dernier pour absorber tous les arrondis.
  const blocks=[];
  const workers=new Map();
  for(const [role,n] of [...jobs].sort((a,b)=>a[1]-b[1])){
    const counts=divide(n,groups.map(g=>g.left));
    groups.forEach((g,i)=>{
      if(!counts[i])return;
      g.left-=counts[i];assert(g.left>=0);
      const [c,re]=g.pair.split(' ');
      if (jobs.has('port_labor') && (role==='port_labor'||role==='laborers')) {
        workers.set(g.pair,(workers.get(g.pair)||0)+counts[i]);
        return;
      }
      blocks.push('    define_pop = { type = '+role+' size = '+size(counts[i])+' culture = '+c+' religion = '+re+' }');
    });
  }
  assert(groups.every(g=>!g.left));
  if(jobs.has('port_labor')){
    jobs.set('laborers',(jobs.get('laborers')||0)+jobs.get('port_labor'));
    jobs.delete('port_labor');
  }
  for(const [pair,n] of workers){
    const [c,re]=pair.split(' ');
    blocks.push('    define_pop = { type = laborers size = '+size(n)+' culture = '+c+' religion = '+re+' }');
  }
  // Ajouter les machines après le calcul biologique pour préserver chaque bloc existant.
  if (robot) {
    const owner = groups.reduce((a,b)=>a.n >= b.n ? a : b);
    const [culture,religion] = owner.pair.split(' ');
    const guards = militia && robot >= 12 ? Math.floor(robot * .15) : 0;
    const sailors = sail && robot >= 8 ? Math.floor(robot * .13) : 0;
    owner.n += robot;
    for (const [role,n] of [['workers',robot-guards-sailors],['soldiers',guards],['sailors',sailors]]) {
      if (!n) continue;
      const type = 'owb_robot_'+role;
      jobs.set(type,n);
      blocks.push('    define_pop = { type = '+type+' size = '+size(n)+' culture = '+culture+' religion = '+religion+' }');
    }
    assert.equal(sum([...jobs.values()]),r.total);
  }
  r.pops=blocks;r.jobs=jobs;r.groups=groups;
  const cues=[];
  if (robot) {
    const workshop = depots.get(r.region) === r ? 'dépôt régional de pièces' :
      town || site || hub ? 'atelier de récupération des ruines' : mine ? 'atelier minier' :
      port ? 'atelier portuaire' : r.farm || crop ? 'atelier de matériel agricole' : 'relais de réparation itinérant';
    cues.push('Robots récupérés • Entretien supposé via un '+workshop);
  }
  if(site)cues.push(site[5]);
  if(r.reason)cues.push(r.reason);
  if(town)cues.push('Ancien centre urbain, infrastructures récupérables');
  if(wet)cues.push('Cours d’eau cartographié');
  if(port)cues.push('Accès maritime possible');
  if(r.farm||crop)cues.push('Ressource vivrière ou agricole');
  if(mine)cues.push('Gisement et récupération industrielle');
  if(r.desert||r.dry)cues.push(wet?'Vallée sèche irriguée':'Rareté de l’eau');
  if(r.cold)cues.push('Saison productive courte');
  if(r.mountain)cues.push('Accès montagneux difficile');
  if(r.isolated)cues.push('Habitat isolé');
  if(exposure>=.55)cues.push('Contamination supposée forte');
  if(!cues.length)cues.push('Subsistance dispersée et récupération locale');
  const doubts=[],notes=[];
  if(!source.n)doubts.push('Aucune population en 1337. Couple issu du terrain et refuge hypothétique');
  if(site)doubts.push('Emprise régionale indicative. Implantation précise à confirmer');
  if(mutant&&r.continent==='asia')doubts.push('Origine des super-mutants asiatiques à valider dans le scénario');
  if(total<100)doubts.push('Camp de moins de 100 personnes. '+(r.cold?'Froid et isolement':r.desert||r.dry?'Accès limité à l’eau':r.mountain?'Accès difficile par le relief':r.top==='atoll'?'Ressources insulaires limitées':'Faible base de peuplement et subsistance locale'));
  if(r.top==='mountain_wasteland')doubts.push('Relief extrême, identifiant terrestre non exclu par default.map');
  if(id==='bermuda'||id==='st_helena')doubts.push('Île classée dans l’Atlantique par EU5, regroupement géographique de travail');
  if(id==='pende')doubts.push('Libellé français partagé avec une clé culturelle');
  if(enslaved)notes.push('Travail forcé supposé dans un secteur où ce statut existait déjà');
  if(!militia)notes.push('Défense civile sans corps permanent');
  r.basis=cues.join(' • ');r.check=doubts.join(' • ');
  r.notes=[...doubts,...notes].join(' • ')||'Répartition de conception fondée sur le terrain et le peuplement de référence';
  r.confidence=doubts.length?'Faible':wet||port||town||r.farm||crop?'Moyenne':'Faible';
}
for(const r of rows)compose(r);
const output=new Map();
output.set(gameFile,'# Old War Blues | Population 2265 | tools/population.mjs\nlocations = {\n'+
  rows.map(r=>'  '+r.id+' = {\n'+r.pops.join('\n')+'\n  }').join('\n')+'\n}\n');
const csvCell=v=>{
  const s=String(v);
  assert(!/^[=+@\t\r]/.test(s),'Valeur CSV non sûre '+s);
  return /[;"\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
};
function csv(file,header,body){
  const lines=[header,...body].map(row=>{
    assert.equal(row.length,header.length);
    return row.map(csvCell).join(';');
  });
  output.set(dir+file+'.csv','\uFEFF'+lines.join('\n')+'\n');
}
const entries=o=>Object.entries(o).map(([k,v])=>k+'='+v).join(' | ');
const raceCols=['humans','ghouls','super_mutants','robots'];
const shareCols=['part_goules_pct','part_robots_pct'];
const shares=(g,b,n)=>[g,b].map(v=>percent(v,n).replace(' %',''));
const byJob=(r)=>jobKeys.map(k=>r.jobs.get(k)||0);
const sortedRows=[...rows].sort((a,b)=>sorted(a.continent,b.continent)||sorted(a.region,b.region)||sorted(a.area,b.area)||sorted(a.id,b.id));
csv('localites',['location_id','location_name','continent','region','owner_or_faction','vanilla_population_reference',
  'population_estimate_2265',...raceCols,'population_initiale','renfort_cible','classe','race_breakdown','pop_type_breakdown',
  'culture','religion','couples_et_effectifs','fallout_basis','confidence','notes','a_verifier','sous_continent_eu5','area','province',
  'pixel_x','pixel_y','climat','relief','vegetation','ressource','cours_eau','port_geographique','rang_1337','exposition_estimee_sur_100',...jobKeys,...shareCols],
  sortedRows.map(r=>[r.id,names.get(r.id),ecoNames[r.continent],r.region,'Non attribué',r.source.n,r.total,
    r.human,r.ghoul,r.mutant,r.robot,r.initial,r.total-r.robot-r.initial,band(r.total),
    entries({humains:r.human,goules:r.ghoul,super_mutants:r.mutant,robots:r.robot}),entries(Object.fromEntries(r.jobs)),
    ...[0,1].map(i=>[...new Set(r.groups.map(g=>g.pair.split(' ')[i]))].join(' | ')),
    r.groups.map(g=>g.pair.replace(' ','/')+'='+g.n).join(' | '),r.basis,r.confidence,r.notes,r.check?'Oui':'Non',
    r.sub,r.area,r.province,r.mapX,r.mapY,r.climate,r.top,r.veg,r.raw,r.wet?'Oui':'Non',r.port?'Oui':'Non',r.rank,Math.round(r.exposure*100),...byJob(r),...shares(r.ghoul,r.robot,r.total)]));
const reviewed=sortedRows.filter(r=>r.check);
csv('a_verifier',['location_id','location_name','continent','region','population_estimate_2265','statut','motif'],
  [...reviewed.map(r=>[r.id,names.get(r.id),ecoNames[r.continent],r.region,r.total,'Intégrée • À vérifier',r.check]),
   ...orphans.map(id=>[id,names.get(id)||id,'Inconnu','Inconnue',0,'Exclue','Couleur absente de locations.png et aucune définition territoriale active'])]);
const totals=list=>['initial','total','human','ghoul','mutant','robot'].map(k=>sum(list.map(r=>r[k])));
const rollup=(level,continent,region,list)=>{
  const [first,final,h,g,m,b]=totals(list);
  assert.equal(h+g+m+b,final);
  return [level,continent,region,list.length,sum(list.map(r=>r.source.n)),first,final-first-b,final,h,g,m,b,
    list.filter(r=>r.check).length,...jobKeys.map(k=>sum(list.map(r=>r.jobs.get(k)||0)))];
};
const global=rollup('Monde','Tous','Toutes',rows),continents=[],regions=[];
for(const [id,label] of Object.entries(ecoNames)){
  const list=rows.filter(r=>r.continent===id);
  continents.push(rollup('Continent',label,'Toutes',list));
  for(const region of [...new Set(list.map(r=>r.region))].sort())
    regions.push(rollup('Région',label,region,list.filter(r=>r.region===region)));
}
for(const part of [continents,regions])for(let i=3;i<global.length;i++)assert.equal(sum(part.map(r=>r[i])),global[i]);
csv('totaux',['niveau','continent','region','localites','population_reference_1337','population_initiale','renfort_cible',
  'population_estimate_2265',...raceCols,'a_verifier',...jobKeys,...shareCols],
  [global,...continents,...regions].map(r=>[...r,...shares(r[9],r[11],r[7])]));
console.log([global,...continents].map(r=>r.slice(1,13).join(' ')).join('\n'));
console.log('Pops',sum(rows.map(r=>r.pops.length)),'régions',regions.length,'à vérifier',reviewed.length,'camps',rows.filter(r=>r.total<100).length);

const table=arr=>arr.map(a=>'| '+a.join(' | ')+' |').join('\n');
const bands=[0,100,500,2000,8000,25000];
const counts=bands.map((v,i)=>{
  const list=rows.filter(r=>r.total>=v&&r.total<(bands[i+1]||Infinity));
  return [band(v),number(v||1)+(i===bands.length-1?' et plus':' à '+number(bands[i+1]-1)),number(list.length),number(sum(list.map(r=>r.total)))];
});
const greatest=[...rows].sort((a,b)=>b.total-a.total)[0];
output.set(dir+'RAPPORT.md',`# Old War Blues · Population du 1er janvier 2265

**${number(global[7])} habitants, dont ${number(global[11])} robots, dans ${number(rows.length)} localités terrestres.** Ce chiffre est une hypothèse de jeu pour un monde en reconstruction 188 ans après la guerre. Il permet de maintenir de petits établissements agricoles et des bassins de plusieurs dizaines de milliers de survivants, avec en moyenne ${number(Math.round(global[7]/rows.length))} personnes par localité. Cela représente ${percent(global[7],global[4])} du peuplement de la carte de 1337. Cette comparaison mesure la densité de jeu. Elle ne donne aucun taux de survie depuis 2077.

| Territoire | Localités | Référence 1337 | Premier calcul | Ajout ciblé | Total 2265 | Humains | Goules | Super-mutants | Robots | Part des goules | Part des robots |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
${table([...continents,global].map(r=>[r===global?'Monde':r[1],...r.slice(3,12).map(number),percent(r[9],r[7]),percent(r[11],r[7])]))}

Le fichier [totaux.csv](totaux.csv) détaille les ${regions.length} régions et les métiers. Filtrer la colonne **niveau** pour éviter d’additionner les trois échelles. Le total comprend le premier calcul, les ajouts ciblés et les robots récupérés. Les colonnes part_goules_pct et part_robots_pct expriment des pourcentages sur ce total.

## Peuplement

| Classe de conception | Habitants | Localités | Population |
|---|---:|---:|---:|
${table(counts)}

- **Premier calcul** · 32 millions. Chaque lieu reçoit un minimum de 18 ou 45 habitants selon son isolement. Le poids principal est la racine carrée de la référence locale plafonnée à 265 000, augmentée de 400 avant extraction. Eau, ressources, végétation, relief, climat, accès maritime, vestiges urbains et refuges modulent ce poids. La contamination supposée diminue la capacité d’accueil. Une variation déterministe par identifiant représente les écarts locaux entre refuges.
- **Amérique du Nord** · 3,26 millions de plus autour des terres nourricières, cours d’eau, mines accessibles et réseaux de transport. Les pôles californiens reçoivent 215 000 habitants et leurs environs 345 000. Les autres foyers choisis reçoivent 156 000 habitants et leurs environs 224 000. Le bassin de Los Angeles s’étend notamment sur yaanga et kukamonga. Yaanga accueille ${number(rows.find(r=>r.id==='yaanga').total)} habitants. Aucune frontière de faction n’est déduite de ce découpage.
- **Afrique** · 3,4 millions de plus dans les vallées du Nil et du Niger, les hauts plateaux, les régions des lacs, les zones cultivables et les côtes accessibles. Les ${Object.keys(africaHubs).length} refuges et marchés proposés reçoivent ensemble 400 000 habitants supplémentaires. Le maximum mondial atteint ${number(greatest.total)} personnes à ${names.get(greatest.id)} (${greatest.id}).

## Groupes et métiers

Les humains représentent ${percent(global[8],global[7])} du total et restent majoritaires partout. Les goules représentent ${percent(global[9],global[7])} et habitent ${number(rows.filter(r=>r.ghoul).length)} localités. Leur part dépend de la région, des ruines, de l’industrie et de poches de contamination supposées. Des communautés spécifiques sont proposées, dont une à tulumni.

**Robots récupérés.** Les ${number(global[11])} machines ajoutées aux 40 millions d’habitants biologiques représentent ${percent(global[11],global[7])} du total. Elles sont réparties sur ${number(rows.filter(r=>r.robot).length)} localités de ${regions.filter(r=>r[11]).length} régions. Les goules conservent leur part de ${percent(global[9],global[7]-global[11])} parmi les habitants biologiques.

Le scénario suppose que des équipes ont remis en service des machines d’avant-guerre. Les ateliers d’entretien et dépôts de pièces indiqués dans le tableau sont des hypothèses locales. Les villes, mines et ports concentrent les pièces et les compétences. Des communautés rurales récupèrent aussi du matériel. La taille des parcs dépend du peuplement et des moyens d’entretien supposés, avec un plafond de 18 machines pour 1 000 habitants biologiques. Aucun parc ne démarre dans un camp de moins de 150 habitants.

Le départ comprend ${number(rows.reduce((n,r)=>n+(r.jobs.get('owb_robot_workers')||0),0))} travailleurs, ${number(rows.reduce((n,r)=>n+(r.jobs.get('owb_robot_soldiers')||0),0))} gardes et ${number(rows.reduce((n,r)=>n+(r.jobs.get('owb_robot_sailors')||0),0))} marins robotiques. La culture et la religion de la communauté majoritaire servent au rattachement technique des machines. Les effectifs biologiques restent inchangés. La fabrication en cours de partie garde les conditions de l’usine OWB.

Le [guide de Bethesda](https://fallout.bethesda.net/en-NZ/news/where-to-wander-a-guide-to-fallout-games) situe des super-mutants dans la région de Washington. Le [livre de jeu de rôle Wasteland Warfare](https://files.spawningpool.net/docs/Vault2.0.-.TTRPG-Gamebooks/Fallout/Fallout%20%282d20%29/FOWW%20-%20RPG%20%28Expansion%20Book%29%20%5Bv1.1%5D%5B2019%5D%20%7BMUH051778%7D.pdf#page=10) décrit entre autres la communauté mixte de Broken Hills. Ces repères inspirent des implantations régionales. Tous les effectifs et les emplacements sur la carte EU5 sont des estimations pour 2265. Les deux camps asiatiques sont des propositions originales à valider.

| Identifiant | Super-mutants | Motif |
|---|---:|---|
${table(sortedRows.filter(r=>r.mutant).map(r=>[r.id,number(r.mutant),r.site[5]]))}

Le scénario utilise ${number(sum(rows.map(r=>r.pops.length)))} blocs **define_pop** avec type, size, culture et religion. Une valeur de 0.001 correspond à un habitant. Les arrondis par plus grands restes préservent les totaux de chaque groupe et métier, puis ceux des couples culture et religion. Les ${number(rows.filter(r=>!r.source.n).length)} localités sans habitants de référence utilisent le couple de leur modèle géographique. Les cultures et religions héritées restent provisoires.

Les cultures vivrières favorisent les paysans, les mines les travailleurs, les centres les artisans et marchands. Les marins exigent un accès portuaire potentiel. Seuls certains lieux ont des soldats permanents. Les métiers humains et les types composés OWB des autres groupes alimentent les [réserves existantes](../RESERVES.md). Les colonnes de groupe et de métier décrivent les mêmes personnes. Les additionner doublerait les effectifs.

La répartition décrit le départ. Un métier ne garantit aucun poste dans un bâtiment. L’emploi dépendra des bâtiments et de leurs modes de production, la mobilisation des droits et lois du pays. Les types OWB limitent la mobilité et désactivent la promotion automatique, les robots ne se reproduisent pas. Aucun bâtiment, droit, pays, propriétaire, nom, modificateur de croissance ou mécanisme de migration n’a été changé.

## Carte et incertitudes

La carte héritée d’EU5 1.4.10 fournit ${number(colors.size)} identifiants. Le filtre de default.map écarte ${number(exclusions.size)} zones maritimes, lacs, reliefs infranchissables ou lieux non attribuables. Les quatre couleurs restantes sans pixels ni définition active figurent dans [a_verifier.csv](a_verifier.csv), avec les ${number(reviewed.length)} localités intégrées à contrôler. Les petits camps y ont un motif individuel. Les Bermudes sont regroupées avec l’Amérique du Nord et Sainte-Hélène avec l’Afrique.

Chaque identifiant actif est recoupé avec les définitions territoriales, le modèle géographique, le fichier des populations et les pixels de locations.png. Les coordonnées indiquent le pixel intérieur le plus proche du centre moyen depuis le coin supérieur gauche. Au moins trois pixels de cours d’eau dans rivers.png donnent un indice hydrologique pour ${number(river.size)} localités. La potabilité, les abris, la sécurité et le niveau de radiation ne sont pas mesurés. Une confiance moyenne indique plusieurs indices géographiques disponibles ou un point d’appui identifiable. La confiance faible signale un manque de données. Le champ a_verifier isole les cas demandant un arbitrage précis.

## Fichiers et vérification

- **main_menu/setup/2265/06_pops.txt** remplace l’inclusion de 1337 pour ce seul scénario. Aucun pays n’est jouable à ce stade.
- **tools/base.mjs** protège cette séparation et lance le contrôle de cohérence.
- **tools/population.mjs** calcule les populations et produit [localites.csv](localites.csv), les deux autres tableaux et ce rapport. Les CSV sont en UTF-8 avec séparateur point-virgule et effectifs en personnes.
- **tools/test-population.mjs** relit le scénario et les tableaux indépendamment du calcul.

Depuis la racine du mod, exécuter \`node tools/population.mjs\` pour comparer les fichiers au calcul, puis \`node tools/test-population.mjs\` pour contrôler les données écrites. Pour régénérer les données après modification du modèle, utiliser \`node tools/population.mjs --write\`. Chaque outil accepte le chemin du dossier game en argument. Ces contrôles hors jeu ne mesurent ni le chargement du scénario ni son évolution en campagne.
`);

const changes=[];
for(const [file,body] of output){
  const dest=path.join(mod,file);
  const old=fs.existsSync(dest)?fs.readFileSync(dest,'utf8').replace(/\r\n/g,'\n'):null;
  if(old===body)continue;
  if(old!==null&&file===gameFile&&!old.startsWith('# Old War Blues | Population 2265 | tools/population.mjs\n')&&
     old.trim()!=='# Old War Blues - neutralisation du contenu historique.\ninclude = "setup/1337/06_pops"')
    throw Error('Scénario personnalisé conservé, vérifier '+file);
  if(!write&&!(process.argv.includes('--create')&&old===null))throw Error('Écart avec le modèle dans '+file);
  changes.push({dest,body});
}
for(const {dest,body} of changes){
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(dest,body,'utf8');
}
console.log(output.size,'fichiers contrôlés,',changes.length,'écrits.');
