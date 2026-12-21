// Génère les quatre cartes et leurs valeurs locales depuis la classification des réserves.
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..');
function put(file,data){
  const dest=path.join(root,file);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(dest,'\uFEFF'+data.trim()+'\n');
}
const groups=[
  ['human','Humains','Humans',[98,96,94,90],['ffedb9','dcb16b','a87a43','765234','503727']],
  ['ghoul','Goules','Ghouls',[9,5,3,2],['d9ff93','8ede6e','52ac60','32724a','214a36']],
  ['mutant','Super-mutants','Super mutants',[12,9,7,3],['fff09c','ffa044','d95b31','ae3830','773132']],
  ['robot','Robots','Robots',[1.4,1,0.6,0.3],['d8ffff','74e6ff','3daaca','28709a','244c70']]
];
const read=p=>fs.readFileSync(path.join(root,p),'utf8').replace(/\r/g,'');
const triggers=read('in_game/common/scripted_triggers/zz_owb_reserves.txt');
const loc={french:[],english:[]};
function label(key,fr,en){
  for(const [language,s] of [['french',fr],['english',en]])loc[language].push(' '+key+': '+JSON.stringify(s));
  return key;
}
const rgb=hex=>hex.match(/../g).map(s=>parseInt(s,16)).join(' ');
const modes=[],values=[],colors=['    owb_census_absent = rgb { 43 46 49 }'];
const all=new Set();
label('OWB_CENSUS_ZERO','Aucun habitant de ce groupe','No inhabitants of this group');
label('OWB_CENSUS_EMPTY','[ROOT.GetLocation.GetName] · Lieu inhabité','[ROOT.GetLocation.GetName] · Uninhabited');
function tooltip(index){
  return '#T [ROOT.GetLocation.GetName]#!\n'+groups.map(group=>{
    const key='owb_census_'+group[0];
    return group[index]+"   [ROOT.ScriptValue('"+key+"_count')|0]   #Y [ROOT.ScriptValue('"+key+"_pct')|2] %#!";
  }).join('\n');
}
label('OWB_CENSUS_TT',tooltip(1),tooltip(2));
for(const [id,fr,en,limits,shades] of groups){
  const key='owb_census_'+id,upper=key.toUpperCase();
  const body=triggers.split('owb_'+id+'_pop = {')[1].split('\n}')[0];
  const types=[...body.matchAll(/pop_type:([a-z_]+)/g)].map(m=>m[1]);
  assert.equal(types.length,id==='human'?8:4);
  for(const t of types){
    assert(!all.has(t) && (id==='human'?!t.startsWith('owb_'):t.startsWith('owb_'+id+'_')),t);
    all.add(t);
  }
  values.push(`${key}_count = {
    ${types.map((t,i)=>(i?'add':'value')+' = num_pop_type:'+t).join('\n    ')}
    multiply = 1000
}

${key}_pct = {
    value = 0
    if = {
        limit = { population > 0 }
        value = ${key}_count
        divide = population
        divide = 10
        max = 100
    }
}`);
  label('mapmode_'+key+'_name',fr,en);
  label('MAPMODE_'+upper,`#T ${fr}#!\nPart de la population locale, tous métiers confondus. Survolez un lieu pour voir les quatre groupes.`,`#T ${en}#!\nLocal population share across all occupations. Hover over a location to see all four groups.`);
  const rules=[],legend=[];
  for(const [i,tone] of shades.entries()){
    const color=key+'_'+i;
    colors.push(`    ${color} = rgb { ${rgb(tone)} }`);
    const value=limits[i];
    const f=n=>String(n).replace('.',',');
    const desc=label(upper+'_BAND_'+i,
      i===0?`${f(value)} % et plus`:value?`${f(value)} % à moins de ${f(limits[i-1])} %`:`Présence sous ${f(limits[i-1])} %`,
      i===0?`${value}% or more`:value?`${value}% to under ${limits[i-1]}%`:`Present below ${limits[i-1]}%`);
    const check=value?`${key}_pct >= ${value}`:`${key}_count > 0`;
    rules.push(`            ${i?'else_if':'if'} = { limit = { ${check} } value = ${color} }`);
    legend.push(`    legend_key = { desc = "${desc}" color = ${color} }`);
  }
  modes.push(`${key} = {
    map_color = {
        if = {
            limit = { population > 0 }
${rules.join('\n')}
            else = { value = owb_census_absent }
        }
    }
    tooltip_key = {
        if = { limit = { population > 0 } value = OWB_CENSUS_TT }
        else = { value = OWB_CENSUS_EMPTY }
    }
${legend.join('\n')}
    legend_key = { desc = "OWB_CENSUS_ZERO" color = owb_census_absent }
    small_map_names = location
    medium_map_names = location
    large_map_names = location
    small_tooltip_context = location
    medium_tooltip_context = location
    large_tooltip_context = location
    flatmap_behaviour = Always
    force_brown_in_flatmap = only_in_rg_colorblind_mode
    use_fow = no
    category = population
    index = 1
    map_markers = {
        market_marker = no
        fort_marker = no
        toll_marker = no
        unit_marker = no
    }
    gradient_parameters = {
        zoom_step = 2
        gradient_alpha_inside = 1
        gradient_alpha_outside = 1
        gradient_width = 0.875
        gradient_color_mult = 0.9
        edge_width = 0
        edge_sharpness = 0
        edge_alpha = 0
        edge_color_mult = 0
        before_lighting_blend = 0.5
        after_lighting_blend = 0.5
    }
    color_and_names_refresh_counters = { LocationPopulationChanged }
}`);
}
assert.equal(all.size,20);
put('in_game/common/script_values/owb_census.txt',values.join('\n\n'));
put('in_game/gfx/map/map_modes/owb_census.txt',modes.join('\n\n'));
put('main_menu/common/named_colors/owb_census.txt','colors = {\n'+colors.join('\n')+'\n}');
for(const [lang,rows] of Object.entries(loc))put('main_menu/localization/'+lang+'/owb_census_l_'+lang+'.yml','l_'+lang+':\n'+rows.join('\n'));
