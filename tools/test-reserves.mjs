// Exécute le sous-ensemble des scripts OWB utilisé pour les débits.
// Les primitives du moteur (population, création, compteurs, or) sont simulées.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const read = file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8').replace(/^\uFEFF/,'');
const readScript = dir=>read('in_game/common/'+dir+'/zz_owb_reserves.txt');
function parse(data) {
  const tokens=data.replace(/#.*/g,'').match(/[{}]|(?:[<>?]=|[<>=])|[^\s{}<>=?]+/g);
  let i=0;
  function block(){
    const out=[];
    while(i<tokens.length && tokens[i]!=='}'){
      const k=tokens[i++],op=tokens[i++];
      assert.match(op,/^(?:[<>?]?=|[<>])$/);
      let value=tokens[i++];
      if(value==='{'){value=block();assert.equal(tokens[i++],'}');}
      out.push([k,op,value]);
    }
    return out;
  }
  const parsed=block();
  assert.equal(i,tokens.length);
  return Object.fromEntries(parsed.map(([k,,v])=>[k,v]));
}
const formulas=parse(readScript('script_values'));
const triggers=parse(readScript('scripted_triggers'));
const effects=parse(readScript('scripted_effects'));
const units=parse(readScript('unit_types'));
const gui=parse(readScript('scripted_guis'));
const events=parse(read('in_game/events/owb_muster.txt'));
const policies=parse(readScript('laws'));
const first=(list,key)=>list.find(x=>x[0]===key)?.[2];
const races=['human','ghoul','robot','mutant'];
const pools=races.flatMap(r=>['land','sea'].map(b=>'owb_'+r+'_'+b));
let state;
function init() {
  state={stock:Object.fromEntries(pools.map(k=>[k,300])), count:{}, scopes:{}, gold:200, policy:new Set(), missing:new Set(),spawn:true, ports:1, success:0, stability:0, satisfaction:{}};
}
function number(expr){
  if (!Array.isArray(expr)) {
    if(!isNaN(Number(expr)))return Number(expr);
    if(expr==='gold')return state.gold;
    if(expr==='pop_size')return state.pops[state.currentPop];
    if(expr==='num_of_ports')return state.ports;
    if(expr.startsWith('var:'))return state.stock[expr.slice(4)];
    if(expr.startsWith('scope:'))return state.scopes[expr.slice(6)];
    if(expr.startsWith('root.')||expr.startsWith('owner.'))return number(expr.split('.')[1]);
    if(expr.startsWith('num_pop_type_in_country:')||expr.startsWith('num_pop_type:'))
      return state.pops?.[expr.split(':')[1]] ?? state.population ?? 2;
    if(expr.startsWith('total_sub_unit_type_count:'))return state.count[expr.split(':')[1]]||0;
    assert.ok(Object.hasOwnProperty.call(formulas,expr),'valeur inconnue '+expr);
    expr=formulas[expr];
  }
  let x=0;
  walk(expr,(k,v)=>{
    switch(k) {
      case 'value':x=number(v);break;
      case 'add':x+=number(v);break;
      case 'every_owned_location':
        if (test(first(v,'limit'))) x+=number(first(v,'add'));
        break;
      case 'subtract':x-=number(v);break;
      case 'multiply':x*=number(v);break;
      case 'min':x=Math.max(x,number(v));break;
      case 'max':x=Math.min(x,number(v));break;
      case 'floor':x=Math.floor(x);break;
      case 'ceiling':x=Math.ceil(x);break;
      default:assert.fail('opération '+k);
    }
  });
  assert.ok(Number.isFinite(x));
  return x;
}
function test(list,mode='every') {
  return list[mode](([key,op,val])=>{
    if(key==='NOT')return !test(val);
    if(key==='OR')return test(val,'some');
    if(key==='limit')return test(val);
    if(key==='has_policy')return state.policy.has(val);
    if(key==='pop_type')return val==='pop_type:'+state.currentPop;
    if(key==='has_variable')return val in state.stock;
    if(key==='has_building'||key==='has_advance')return !state.missing.has(val);
    if(key==='capital'||key==='any_owned_location')return test(val);
    if(key==='root'||key==='owner'||key==='controller')return !state.missing.has(key)&&(!Array.isArray(val)||test(val));
    if(key==='building_efficiency')return state.efficient!==false;
    if(key==='has_siege')return val==='no';
    if(key==='is_port')return state.ports>0;
    if(triggers[key])return test(triggers[key])===(val==='yes');
    const x=number(key),y=number(val);
    return {'=':x===y,'>':x>y,'<':x<y,'>=':x>=y,'<=':x<=y}[op];
  });
}
function walk(list,apply) {
  let taken=false;
  for(const [key,,val] of list) {
    if(key==='limit')continue;
    if(['if','else_if','else'].includes(key)){
      if(key==='if')taken=false;
      if(!taken && (key==='else'||test(first(val,'limit')))){walk(val,apply);taken=true;}
    } else apply(key,val);
  }
}
function execute(list){
  walk(list,(k,v)=>{
    if(k==='save_scope_value_as')state.scopes[first(v,'name')]=number(first(v,'value'));
    else if(k==='set_variable')state.stock[first(v,'name')]=number(first(v,'value'));
    else if(k==='add_gold')state.gold+=number(v);
    else if(k==='add_stability')state.stability+=number(v);
    else if(k==='add_pop_size')state.pops[state.currentPop]+=number(v);
    else if(k==='add_pop_satisfaction')state.satisfaction[state.currentPop]=(state.satisfaction[state.currentPop]||0)+number(v);
    else if(k==='every_pop'){
      for (const t of Object.keys(state.pops)){
        state.currentPop=t;
        if(!first(v,'limit')||test(first(v,'limit')))execute(v);
      }
      delete state.currentPop;
    }
    else if(['capital','random_owned_location','every_owned_location','root','owner'].includes(k)){
      if(!first(v,'limit')||test(first(v,'limit')))execute(v);
    }
    else if(k==='add_pop'){
      const t=first(v,'type').split(':')[1];
      if(state.spawn)state.pops[t]=number('num_pop_type:'+t)+number(first(v,'size'));
    }
    else if(k==='create_sub_unit'){
      if(state.spawn){const u=v.split(':')[1];state.count[u]=(state.count[u]||0)+1;state.success++;}
    }else if(k==='trigger_event_non_silently'){assert.equal(v,'owb_muster.90');state.failure=true;}
    else if(effects[k])execute(effects[k]);
    else assert.fail('effet '+k);
  });
}
const panel=read('in_game/gui/army_builder.gui');
// Une population isolée ne doit alimenter que les stocks prévus pour son métier.
for (const r of races) {
  for (const [role,land,sea] of [['workers',40,10],['soldiers',500,0],['sailors',0,600],['slaves',0,0]]) {
    init();
    if (r==='human' && role==='sailors') continue;
    const type=r==='human'?(role==='workers'?'laborers':role):'owb_'+r+'_'+role;
    state.population=0;
    state.pops={[type]:1};
    assert.equal(number('owb_'+r+'_population'),1000);
    for (const k of pools) {
      const [,group,branch]=k.split('_');
      const expected=group===r?(branch==='land'?land:sea+(type==='laborers'?81:0)):0;
      assert.equal(number(k+'_cap'),expected,type+' → '+k);
    }
    state.ports=0;
    assert.equal(number('owb_'+r+'_sea_cap'),0);
  }
}
console.log('OK · contributions de 15 populations isolées aux huit plafonds');
const workers=['laborers','owb_ghoul_workers','owb_robot_workers','owb_mutant_workers'];
for (const [i,r] of races.entries()) {
  for (const [status,stability,satisfaction,labor] of [
    ['citizen',0,0,1],['resident',-1,-0.01,0.8],['enslaved',-3,-0.05,0.6],
    ['segregated',-2,-0.03,0.4],['eradication',-10,-0.15,0]
  ]){
    init();
    state.population=0;
    state.pops=Object.fromEntries(workers.map(t=>[t,1]));
    state.missing.add('building_type:owb_robot_factory');
    const policy='owb_'+r+'_'+status;
    const activation=first(first(policies['owb_rights_'+r],policy),'on_activate');
    state.policy.add(policy);
    execute(activation);
    assert.equal(state.stability,stability);
    assert.equal(number('owb_'+r+'_labor'),labor);
    assert.ok(Math.abs(number('owb_'+r+'_contract')-labor*0.1)<1e-8);
    execute(effects.owb_tick);
    for (const [j,t] of workers.entries()) {
      assert.equal(state.satisfaction[t]??0,i===j?satisfaction:0,policy+' → '+t);
      assert.equal(state.pops[t],i===j&&status==='eradication'?0.99:1,policy+' → '+t);
    }
    init();
    state.population=0;
    state.pops={};
    execute(activation);
    assert.equal(state.stability,0,'Aucune population concernée par '+policy);
  }
}
console.log('OK · 20 politiques avec et sans population concernée');
for (const k of pools) {
  const [,r,b]=k.split('_'),sea=b==='sea', special=['robot','mutant'].includes(r);
  const u=(sea?'n':'a')+'_owb_'+r;
  const price=sea?25:r==='mutant'?15:r==='robot'?20:10;
  const cost=sea?30:special?50:100;
  const id='owb_muster.'+(races.indexOf(r)+(sea?11:1));
  assert.equal(first(units[u],'buildable'),'no');
  assert.equal(Number(first(units[u],sea?'crew_size':'max_strength'))*1000,cost);
  assert.ok(panel.includes("GetScriptedGui('"+k+"_order').Execute"));
  assert.ok(JSON.stringify(gui[k+'_order']).includes('"'+id+'"'));
  const opt=first(events[id],'option');
  assert.equal(first(first(opt,'trigger'),k+'_eligible'),'yes');
  const run=()=>execute(first(opt,'hidden_effect'));
  init();
  const readyBefore = Math.min(300,number(k+'_cap'));
  assert.ok(test(first(gui[k+'_order'],'is_valid')));
  run();
  assert.equal(state.count[u],1);
  assert.equal(state.gold,200-price);
  for(const other of pools)assert.equal(state.stock[other],other===k?readyBefore-cost:300);
  assert.equal(number(k+'_active'),cost);
  assert.equal(number(k+'_ready'),readyBefore-cost);
  for(const blocked of ['gold','short','enslaved','eradication','occupation','failure','noPops',...(sea?['noPort','navTech']:[]),...(special?['tech','facility']:[])]) {
    init();
    if(blocked==='gold')state.gold=price-1;
    if(blocked==='short')state.stock[k]=cost-1;
    if(blocked==='noPops')state.population=0;
    if(blocked==='occupation')state.missing.add('controller');
    if(blocked==='noPort')state.ports=0;
    if(blocked==='navTech')state.missing.add('ship_building_advance');
    if(blocked==='tech')state.missing.add(r==='robot'?'metallurgy':'iron_working');
    if(blocked==='facility')for(const t of ['owb_robot_factory','armory','barracks','training_fields','regimental_camp','conscription_center'])state.missing.add('building_type:'+t);
    if(blocked==='failure')state.spawn=false;
    state.policy.add('owb_'+r+'_'+blocked);
    const before=JSON.stringify([state.stock,state.gold]);
    run(); assert.equal(state.success,0,k+' '+blocked);assert.equal(JSON.stringify([state.stock,state.gold]),before);
  }
  init();state.stock[k]=cost;run();run();assert.equal(state.success,1);assert.equal(state.stock[k],0);
  init();
  for(const [p,factor] of [['citizen',1],['resident',0.5],['segregated',0.25],['enslaved',0],['eradication',0]]) {
    const policy='owb_'+r+'_'+p;
    assert.ok(first(policies['owb_rights_'+r],policy));
    state.policy=new Set([policy]);
    assert.equal(number('owb_'+r+'_service'),factor);
  }
  init();state.stock[k]=number(k+'_cap')-1;assert.equal(number(k+'_gain'),1);
  state.stock[k]++;assert.equal(number(k+'_gain'),0);
  console.log('OK',k,'−'+cost,'−'+price+' or');
}
const colors = new Set();
const popTypes=parse(readScript('pop_types').replace(/rgb \{ (\d+ \d+ \d+) \}/g,(_,rgb)=>{
  assert.ok(rgb.split(' ').every(v=>Number(v)<=255));
  assert.ok(!colors.has(rgb)); colors.add(rgb);
  return 'rgb_'+rgb.replaceAll(' ','_');
})), demands=parse(readScript('goods_demand'));
assert.equal(colors.size,12);
assert(!Object.keys(popTypes).some(k=>k.startsWith('owb_human_')));
const modifierKeys = ['modifier_type_definitions','modifier_icons'].map(dir=>new Set(
  [...read('main_menu/common/'+dir+'/zz_owb_reserves.txt').matchAll(/^(\w+)\s*=\s*\{/gm)].map(m=>m[1])));
assert.deepEqual(modifierKeys[0],modifierKeys[1]);
for (const [t,fields] of Object.entries(popTypes)){
  assert.equal([...modifierKeys[0]].filter(k=>k.includes('_'+t+'_')).length,20);
  const d=demands[t+'_demand'];
  assert.equal(first(d,'category'),'pop_needs');
  if(t.startsWith('owb_robot_')){
    assert.equal(first(fields,'pop_food_consumption'),'0');
    assert.equal(first(fields,'grow'),'no');
    assert.deepEqual(d.map(([k])=>k),['hidden','tools','category']);
  }
}
init();
state.stock={};state.missing.add('building_type:owb_robot_factory');
execute(effects.owb_tick);
for(const k of pools)assert.equal(state.stock[k],Math.floor(number(k+'_cap')/2));
const next=Object.fromEntries(pools.map(k=>[k,state.stock[k]+Math.ceil(number(k+'_cap')*0.02)]));
execute(effects.owb_tick);
assert.deepEqual(state.stock,next);
state.policy.add('owb_ghoul_enslaved');
execute(effects.owb_tick);
for(const k of pools)assert.equal(state.stock[k]===0,k.includes('ghoul'));
for(const [policy,output] of [['citizen',30],['resident',24],['segregated',12],['enslaved',18],['eradication',0]]){
  for(const obstacle of ['none','failure','noFunds','closed','missing']){
    init();state.pops={owb_robot_workers:0};state.policy.add('owb_robot_'+policy);
    if(obstacle==='failure')state.spawn=false;
    if(obstacle==='noFunds')state.gold=2;
    if(obstacle==='closed')state.efficient=false;
    if(obstacle==='missing')state.missing.add('building_type:owb_robot_factory');
    const before=state.gold;
    execute(effects.owb_assemble);
    const expected=obstacle==='none'?output:0;
    assert.equal(Math.round(state.pops.owb_robot_workers*1000),expected);
    assert.equal(state.gold,before-(expected?3:0));
  }
}
console.log('OK · démarrage, récupération, interdiction, besoins et 25 cas de production');
assert.equal((panel.match(/# OWB_BEGIN/g)||[]).length,1);
for(const lang of ['english','french']) {
  const data=read('main_menu/localization/'+lang+'/owb_reserves_l_'+lang+'.yml');
  const keys=new Set([...data.matchAll(/^ (\S+): /gm)].map(m=>m[1]));
  for(const name of modifierKeys[0]){
    assert.ok(keys.has('MODIFIER_TYPE_NAME_'+name),name);
    assert.ok(keys.has('MODIFIER_TYPE_DESC_'+name),name);
  }
  for(const [,key] of data.matchAll(/MakeScope\.ScriptValue\('([^']+)'\)/g))assert.ok(formulas[key],key);
  for(const [,key] of panel.matchAll(/(?:text|tooltip) = "(owb_\w+|[na]_owb_\w+)"/g))assert.ok(keys.has(key),key);
}
console.log('Simulation de scripts réussie. Validation dans le moteur distincte.');
