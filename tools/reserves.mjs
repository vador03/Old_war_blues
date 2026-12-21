// Génère les scripts EU5, l'interface et les traductions depuis le même catalogue.
// node tools/reserves.mjs [--write] [chemin du répertoire game]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const mod = fileURLToPath(new URL('../', import.meta.url));
const root = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) ||
  'D:/SteamLibrary/steamapps/common/Europa Universalis V/game');
const write = process.argv.includes('--write');
const files = new Map(), loc = {french:{}, english:{}};
const put = (p, body) => files.set(p, '\uFEFF' + body.trim().replace(/[ \t]+$/gm,'') + '\n');
const local = (id, fr, en) => { loc.french[id] = fr; loc.english[id] = en; return id; };
const C = 'in_game/common/';
const game = p => fs.readFileSync(path.join(root,p),'utf8').replace(/^\uFEFF/,'').replace(/\r/g,'');
const actors = [
  ['human','Humains','Humans','Patrouille humaine','Human patrol',100,10],
  ['ghoul','Goules','Ghouls','Patrouille goule','Ghoul patrol',100,10],
  ['robot','Robots','Robots','Section robotique','Robot section',50,20],
  ['mutant','Super-mutants','Super mutants','Section lourde','Heavy section',50,15]
];
const roles = {
  workers:['Travailleurs','Workers'], soldiers:['Soldats','Soldiers'],
  sailors:['Marins','Sailors'], slaves:['Esclaves','Slaves']
};
const rights = [
  ['citizen','Citoyenneté','Citizenship',1,1,0,0],
  ['resident','Non-citoyenneté','Non-citizenship',0.5,0.8,-1,-0.01],
  ['enslaved','Esclavage','Slavery',0,0.6,-3,-0.05],
  ['segregated','Ségrégation','Segregation',0.25,0.4,-2,-0.03],
  ['eradication','Extermination','Extermination',0,0,-10,-0.15]
];
const labels = Object.fromEntries(actors.map(([r,fr,en]) => [r,[fr,en]]));
const pop = (r,role) => r === 'human' ?
  (['workers','sailors'].includes(role) ? 'laborers' : role) : 'owb_' + r + '_' + role;
const num = t => 'num_pop_type_in_country:' + t;
const policy = (r,k) => 'owb_' + r + '_' + k;
const stock = (r,b) => 'owb_' + r + '_' + b;
const unit = (r,b) => (b === 'land' ? 'a_owb_' : 'n_owb_') + r;
const show = id => `[GetPlayer.MakeScope.ScriptValue('${id}')|0]`;
const lines = arr => arr.join('\n');
const percent = v => Math.round(v*100);
const buf = {};
function append(folder, txt) { buf[folder] = (buf[folder] || '') + txt.trim() + '\n\n'; }
const sv = (key, formula) => append('script_values', `${key} = {\n    ${formula}\n}`);
const trigger = (key, body) => append('scripted_triggers', `${key} = {\n    ${body}\n}`);
const effect = (key, body) => append('scripted_effects', `${key} = {\n    ${body}\n}`);
const onMonth = [], pools = [], rows = {land:[], sea:[], census:[]};
let events = 'namespace = owb_muster\n\n';
// Le moteur cherche ces vingt modificateurs pour chaque nouveau type de population.
// Les icônes pointent vers les textures fournies avec le jeu.
const modifierTables = ['modifier_type_definitions/00_modifier_types','modifier_icons/00_modifier_icons'].map(file=>{
  const src = game('main_menu/common/'+file+'.txt');
  const entries = [...src.matchAll(/^((?:local|global)_laborers_\w+)[ \t]*=[ \t]*\{[\s\S]*?^\}/gm)];
  assert.equal(entries.length,20,'Vérifier la liste de modificateurs de '+file);
  return {folder:file.split('/')[0], entries, output:[]};
});
const modLabels = {
  desired_pop:['Capacité','Capacity'], desired_pop_scaled:['Capacité pour 1 000','Capacity per 1,000'],
  city_desired_pop:['Capacité urbaine','Urban capacity'],city_desired_pop_scaled:['Capacité urbaine pour 1 000','Urban capacity per 1,000'],
  rural_desired_pop:['Capacité rurale','Rural capacity'],rural_desired_pop_scaled:['Capacité rurale pour 1 000','Rural capacity per 1,000'],
  migration_allowed:['Migration autorisée','Migration allowed'],max_literacy:['Alphabétisation maximale','Maximum literacy'],
  pop_growth:['Croissance','Growth'],food_consumption:['Consommation alimentaire','Food consumption'],
  conversion_blocked:['Conversion interdite','Conversion blocked'],assimilation_blocked:['Assimilation interdite','Assimilation blocked']
};
const colors = {
  ghoul:['206 151 71','182 95 43','238 187 107','145 84 58'],
  robot:['118 165 186','78 104 144','147 211 220','83 101 118'],
  mutant:['116 162 75','76 117 62','152 188 85','85 103 51']
};
function popModifiers(type) {
  for (const {entries,output,folder} of modifierTables) for (const [body,key] of entries) {
    const id=key.replace('laborers',type);
    output.push(body.replace(key,id));
    if(folder==='modifier_icons')continue;
    const [scope,suffix]=key.split('_laborers_');
    const [fr,en]=modLabels[suffix];
    local('MODIFIER_TYPE_NAME_'+id,fr+' · $'+type+'$'+(scope==='local'?' (local)':''),
      en+' · $'+type+'$'+(scope==='local'?' (local)':''));
    local('MODIFIER_TYPE_DESC_'+id,fr+' pour le groupe « $'+type+'$ » '+(scope==='local'?'dans cette localité.':'dans tout le pays.'),
      en+' for $'+type+'$ '+(scope==='local'?'in this location.':'across the country.'));
  }
}

function population(r,fr,en) {
  const types = [...new Set(Object.keys(roles).map(role => pop(r,role)))];
  if (r === 'human') types.push('peasants','nobles','clergy','burghers','tribesmen');
  sv('owb_' + r + '_population', types.map(t => 'add = '+num(t)).join('\n    ') + '\n    multiply = 1000\n    floor = yes');
  const labor = num(pop(r,'workers'));
  sv('owb_' + r + '_workers', `value = ${labor}${r === 'human' ? '\n    add = num_pop_type_in_country:peasants' : ''}`);
  trigger('owb_' + r + '_pop', 'OR = { ' + types.map(t => 'pop_type = pop_type:'+t).join(' ') + ' }');
  for (const [role,[rf,re]] of Object.entries(roles)) {
    const type = pop(r,role);
    if (!type.startsWith('owb_')) continue;
    popModifiers(type);
    local(type+'_demand','Besoins · '+fr+' · '+rf,'Needs · '+en+' · '+re);
    append('goods_demand', `${type}_demand = {
    hidden = yes
    ${r === 'robot' ? 'tools = 1' : 'copy_from = pop_demand'}
    category = pop_needs
}`);
    local(type, fr+' · '+rf, en+' · '+re);
    local(type+'_desc',fr+' exerçant ce métier. Culture et religion restent indépendantes.',en+' in this occupation. Culture and religion are independent.');
    append('pop_types', `${type} = {
    color = rgb { ${colors[r][Object.keys(roles).indexOf(role)]} }
    power_per_pop = ${role === 'slaves' ? 0 : 0.05}
    grow = ${r === 'robot' ? 'no' : 'yes'}
    pop_food_consumption = ${r === 'robot' ? 0 : 1}
    assimilation_conversion_factor = 0.5
    migration_factor = 0.05
    promotion_factor = 0
    city_graphics = 0.05
    peasants_estate = {}
}`);
  }
  const law = 'owb_rights_' + r;
  local(law,'Droits · '+fr,'Rights · '+en);
  local(law+'_desc','Accès aux emplois et au service dans les deux armes.','Employment and eligibility for both branches of service.');
  const policies = [];
  for (const [k,pf,pe,rate,jobs,stability,sat] of rights) {
    const id = policy(r,k);
    local(id,pf+' · '+fr,pe+' · '+en);
    const extra = k === 'eradication' ? [' Perte mensuelle de 1 % des populations visées.',' Target pops decline by 1% monthly.'] : ['',''];
    local(id+'_desc',`Mobilisation ${percent(rate)} %. Travail ${percent(jobs)} %. À l’adoption, stabilité ${stability} et satisfaction du groupe ${percent(sat)} %.${extra[0]}`,
      `Mobilization ${percent(rate)}%. Labor ${percent(jobs)}%. On adoption, stability ${stability} and group satisfaction ${percent(sat)}%.${extra[1]}`);
    policies.push(`    ${id} = {
        days = 1
        ${sat ? `on_activate = {
            if = {
                limit = { owb_${r}_population > 0 }
                add_stability = ${stability}
                every_owned_location = {
                    every_pop = {
                        limit = { owb_${r}_pop = yes }
                        add_pop_satisfaction = ${sat}
                    }
                }
            }
        }` : 'on_activate = { }'}
    }`);
  }
  append('laws',`${law} = {
    law_category = military
${lines(policies)}
}`);
  for (const [suffix,index] of [['service',3],['labor',4]]) {
    sv('owb_'+r+'_'+suffix, 'value = 1\n    ' + rights.slice(1).map(([k,...rest]) =>
      `if = { limit = { has_policy = ${policy(r,k)} } value = ${rest[index-1]} }`).join('\n    '));
  }
  onMonth.push(`if = {
        limit = { has_policy = ${policy(r,'eradication')} owb_${r}_population > 0 }
        every_owned_location = {
            every_pop = {
                limit = { owb_${r}_pop = yes }
                add_pop_size = { value = pop_size multiply = -0.01 }
            }
        }
    }`);
}

const port = 'is_port = yes controller = root has_siege = no OR = { ' +
  ['dock','dry_dock','shipyard','grand_shipyard','naval_base'].map(t => 'has_building = building_type:'+t).join(' ')+' }';
trigger('owb_port',port);
trigger('owb_factory_site','controller = root has_siege = no has_building = building_type:owb_robot_factory');
trigger('owb_drill_site','controller = root has_siege = no OR = { '+
  ['armory','training_fields','barracks','regimental_camp','conscription_center'].map(t => 'has_building = building_type:'+t).join(' ')+' }');
trigger('owb_robot_industry','has_advance = metallurgy any_owned_location = { owb_factory_site = yes }');
trigger('owb_mutant_training','has_advance = iron_working any_owned_location = { owb_drill_site = yes }');


function reserve(actor,b,index) {
  const [r,fr,en,landFR,landEN,size,price] = actor;
  const sea = b === 'sea', u = unit(r,b), k = stock(r,b);
  const cost = sea ? 30 : size, gold = sea ? 25 : price;
  const id = 'owb_muster.' + index;
  const names = [sea ? 'Patrouilleur · '+fr : landFR, sea ? 'Patrol boat · '+en : landEN];
  const heavy = r === 'mutant' || r === 'robot';
  const base = sea ? 'n_age_1_traditions_light_ship' : 'a_age_1_traditions_' + (heavy ? 'heavy' : 'light') + '_infantry';
  const stat = sea ? 'crew_size' : 'max_strength';
  append('unit_types', `${u} = {
    copy_from = ${base}
    buildable = no
    levy = no
    hide = no
    is_special = yes
    ${stat} = ${cost/1000}
    ${r === 'robot' ? 'food_consumption_per_strength = 0' : ''}
}`);
  local(u,...names);
  local(u+'_desc', `Recrutement dans la réserve de ce groupe uniquement. Effectif nominal de ${cost}.`,
    `Recruited from this group's reserve only. Nominal strength ${cost}.`);
  const gate = [sea ? 'has_advance = ship_building_advance\n    any_owned_location = { owb_port = yes }' :
    'capital ?= { owner = root controller = root has_siege = no }'];
  if (r === 'mutant') gate.push('owb_mutant_training = yes');
  if (r === 'robot') gate.push('owb_robot_industry = yes');
  trigger(k+'_open', `owb_${r}_service > 0\n    ` + gate.join('\n    '));
  sv(k+'_active',`value = total_sub_unit_type_count:${u}
    multiply = ${cost}`);
  // Les marins humains sont des travailleurs portuaires ordinaires.
  const capacityBase = sea && r === 'human' ? `value = 0
    every_owned_location = {
        limit = { is_port = yes }
        add = num_pop_type:laborers
    }
    multiply = 81` : `value = ${num(pop(r,sea ? 'sailors' : 'soldiers'))}
    multiply = ${sea ? 600 : 500}`;
  sv(k+'_cap',`${capacityBase}
    add = { value = owb_${r}_workers multiply = ${sea ? 10 : 40} }
    multiply = owb_${r}_service
    ${sea ? 'if = { limit = { num_of_ports = 0 } value = 0 }' : ''}
    subtract = ${k}_active
    min = 0
    floor = yes`);
  sv(k+'_ready',`value = 0
    if = { limit = { has_variable = ${k} } value = var:${k} }
    max = ${k}_cap
    min = 0
    floor = yes`);
  sv(k+'_gain',`value = ${k}_cap
    multiply = 0.02
    ceiling = yes
    max = { value = ${k}_cap subtract = ${k}_ready }
    min = 0`);
  trigger(k+'_eligible', `${k}_open = yes
    gold >= ${gold}
    ${k}_ready >= ${cost}`);
  onMonth.push(`if = {
        limit = { has_variable = ${k} }
        set_variable = { name = ${k} value = { value = ${k}_ready add = ${k}_gain max = ${k}_cap } }
    }
    else = {
        set_variable = { name = ${k} value = { value = ${k}_cap multiply = 0.5 floor = yes } }
    }`);
  // Snapshot before the unit changes the effective cap. Refuse to debit if creation was not observed.
  effect(k+'_recruit', `if = {
        limit = { ${k}_eligible = yes }
        save_scope_value_as = { name = owb_before_count value = total_sub_unit_type_count:${u} }
        save_scope_value_as = { name = owb_before_reserve value = ${k}_ready }
        ${sea ? 'random_owned_location = { limit = { owb_port = yes }' : 'capital = {'}
            create_sub_unit = unit_type:${u}
        }
        if = {
            limit = { total_sub_unit_type_count:${u} > scope:owb_before_count }
            set_variable = { name = ${k} value = { value = scope:owb_before_reserve subtract = ${cost} } }
            add_gold = -${gold}
        }
        else = { trigger_event_non_silently = owb_muster.90 }
    }`);
  append('scripted_guis', `${k}_order = {
    scope = country
    is_shown = { is_ai = no }
    is_valid = { ${k}_eligible = yes }
    effect = {
        root = {
            if = { limit = { ${k}_eligible = yes } trigger_event_non_silently = ${id} }
        }
    }
}`);
  events += `${id} = {
    type = country_event
    title = ${id}.title
    desc = ${id}.desc
    outcome = neutral
    option = {
        name = owb_muster_confirm
        trigger = { ${k}_eligible = yes }
        hidden_effect = { ${k}_recruit = yes }
    }
    option = { name = owb_muster_cancel }
}

`;
  local(id+'.title',...names);
  const poolName = [sea ? 'marins' : 'combattants', sea ? 'sailors' : 'troops'];
  const req = [sea ? 'Construction navale et port contrôlé équipé d’un quai ou mieux.' : 'Capitale contrôlée et hors siège.',
    sea ? 'Shipbuilding and a controlled, unbesieged port with a dock or better.' : 'Controlled capital under no siege.'];
  if (r === 'robot') { req[0]+=' Métallurgie et usine opérationnelle.'; req[1]+=' Metallurgy and an operational factory.'; }
  if (r === 'mutant') { req[0]+=' Travail du fer et arsenal ou mieux.'; req[1]+=' Iron working and an armory or better.'; }
  local(id+'.desc',`Engager ${cost} ${poolName[0]} du groupe « ${fr} » et payer ${gold} pièces d’or ? La formation apparaît immédiatement ${sea ? 'dans un port admissible choisi au hasard' : 'dans la capitale'}. Les autres réserves OWB restent intactes.`,
    `Commit ${cost} ${poolName[1]} from the ${en} pool and pay ${gold} gold? The unit appears immediately ${sea ? 'at a random eligible port' : 'in the capital'}. Other OWB pools are unaffected.`);
  const balance = show(k+'_ready')+' / '+show(k+'_cap');
  local(k+'_tip', `${names[0]} · ${cost} ${poolName[0]} et ${gold} or. Réserve OWB disponible ${balance}. ${req[0]} Le service doit être autorisé. La fenêtre de confirmation vérifie à nouveau les conditions.`,
    `${names[1]} · ${cost} ${poolName[1]} and ${gold} gold. OWB reserve available ${balance}. ${req[1]} Service must be legal. Eligibility is checked again on confirmation.`);
  local(k+'_price', `${cost} · ${gold} or`, `${cost} · ${gold} gold`);
  local(k+'_numbers',...Array(2).fill(`${show(k+'_ready')} / ${show(k+'_cap')}     +${show(k+'_gain')}     ·     ${show(k+'_active')}`));
  sv(k+'_status',`value = 0
    if = { limit = { owb_${r}_service = 0 } value = 1 }
    else_if = { limit = { NOT = { ${k}_open = yes } } value = 2 }
    else_if = { limit = { ${k}_ready < ${cost} } value = 3 }
    else_if = { limit = { gold < ${gold} } value = 4 }`);
  pools.push({r,b,k,u,cost,gold,id});
}

function industry() {
  append('building_types', `owb_robot_factory = {
    audio_tier = 1
    is_foreign = no
    forbidden_for_estates = yes
    pop_type = laborers
    employment_size = guild_employment
    max_levels = 1
    category = basic_industry_category
    town = yes
    city = yes
    megalopolis = yes
    build_time = guild_build_time
    graphical_tags = { factory_small }
    country_potential = { has_advance = metallurgy }
    allow = { owner = { owb_robot_labor > 0 } }
    construction_demand = early_soldier_building_construction
    unique_production_methods = {
        owb_assembly = {
            icon_type = goods
            icon = tools
            iron = 0.5
            tools = 0.25
            category = building_maintenance
        }
    }
}`);
  append('advances',`INJECT:metallurgy = { unlock_building = owb_robot_factory }`);
  local('owb_robot_factory','Usine de robots','Robot factory');
  local('owb_robot_factory_desc','Une chaîne active ajoute jusqu’à 30 travailleurs robots par mois pour 3 or. Le rendement dépend des droits des robots.','An active line adds up to 30 robot workers monthly for 3 gold. Output depends on robot rights.');
  local('owb_assembly','Assemblage de robots','Robot assembly');
  local('owb_assembly_desc','Consomme du fer et des outils.','Consumes iron and tools.');
  effect('owb_assemble',`if = {
        limit = { owb_robot_industry = yes owb_robot_labor > 0 gold >= 3 }
        every_owned_location = {
            limit = {
                owb_factory_site = yes
                building_efficiency = { building_type = building_type:owb_robot_factory value > 0 }
            }
            if = {
                limit = { root = { gold >= 3 } }
                save_scope_value_as = { name = owb_before_assembly value = num_pop_type:owb_robot_workers }
                add_pop = {
                    type = pop_type:owb_robot_workers
                    culture = root.culture
                    religion = root.religion
                    size = { value = 0.03 multiply = root.owb_robot_labor }
                }
                if = {
                    limit = { num_pop_type:owb_robot_workers > scope:owb_before_assembly }
                    root = { add_gold = -3 }
                }
            }
        }
    }`);
}


function employment(r) {
  // Contrats locaux des ateliers. La main-d'œuvre disponible est mesurée en milliers.
  const worker = pop(r,'workers'), slave = pop(r,'slaves');
  const base = `value = num_pop_type:${worker}${r === 'human' ? '\n    add = num_pop_type:peasants' : ''}
    if = { limit = { owner = { has_policy = ${policy(r,'enslaved')} } } add = num_pop_type:${slave} }
    multiply = owner.owb_${r}_labor
    max = 1
    multiply = 0.1`;
  sv('owb_'+r+'_contract',base);
}
function gui() {
  const ui = 'in_game/gui/army_builder.gui';
  const base = game(ui);
  const marker = '# Recruiting armies';
  const old = "ArmyBuilderLateralView.Vars.NotExistOrHasValue('subtab','recruiting')";
  assert.equal(base.split(marker).length,2);
  assert.equal(base.split(old).length,2);
  const vars = 'ArmyBuilderLateralView.Vars';
  const page = name => `${vars}.HasValue('owb_tab','${name}')`;
  const tab = (name,fr,en) => `button_default = {
      layoutpolicy_horizontal = expanding
      size = { 90 32 }
      text = "${local('owb_tab_'+name,fr,en)}"
      down = "[${name==='base' ? vars+".NotExistOrHasValue('owb_tab','base')" : page(name)}]"
      onclick = "[${vars}.Set('owb_tab','${name}')]"
  }`;
  const tabs = [tab('base','Standard','Standard'),tab('land','Terre','Land'),tab('sea','Marine','Navy'),tab('census','Groupes','Groups')];
  const label = (id,extra='') => `text_single = {
      layoutpolicy_horizontal = expanding
      using = Font_Size_Small
      align = left|nobaseline
      text = "${id}"
      ${extra}
  }`;
  const raw = key => `GetPlayer.MakeScope.ScriptValue('${key}')`;
  const scope = 'GuiScope.SetRoot(GetPlayer.MakeScope).End';
  const status = [
    ['Disponible','Ready'],['Service interdit','Service barred'],['Prérequis manquant','Requirements unmet'],
    ['Réserve insuffisante','Low reserves'],['Or insuffisant','Low treasury']
  ].map(([fr,en],i)=>local('owb_status_'+i,fr,en));
  function displayChoice(key,keys) {
    return keys.map((id,i)=> label(id,`visible = "[EqualTo_CFixedPoint(${raw(key)}, '(CFixedPoint)${i}')]"`)).join('\n');
  }
  for (const {r,b,k,u} of pools) {
    const sgui = `GetScriptedGui('${k}_order')`;
    rows[b].push(`vbox = {
      layoutpolicy_horizontal = expanding
      using = bg_paper_card
      margin = { 9 5 }
      hbox = {
          layoutpolicy_horizontal = expanding
          ${label(u)}
          button_default = {
              size = { 132 31 }
              text = "${k}_price"
              tooltip = "${k}_tip"
              enabled = "[${sgui}.IsValid(${scope})]"
              onclick = "[${sgui}.Execute(${scope})]"
          }
      }
      hbox = {
          layoutpolicy_horizontal = expanding
          ignoreinvisible = yes
          ${label(k+'_numbers','tooltip = "owb_numbers_tip" alwaystransparent = no')}
          ${displayChoice(k+'_status',status)}
      }
  }`);
  }
  for (const [r,fr,en] of actors) {
    const prefix = 'owb_' + r;
    local(prefix+'_filter',fr,en);
    sv(prefix+'_rights', 'value = 0\n    '+rights.slice(1).map(([k],i)=>
      `if = { limit = { has_policy = ${policy(r,k)} } value = ${i+1} }`).join('\n    '));
    const separate = role => !(r==='human' && role==='sailors');
    for (const role of Object.keys(roles).filter(separate)) sv(prefix+'_count_'+role,`value = ${role === 'workers' ? prefix+'_workers' : num(pop(r,role))} multiply = 1000 floor = yes`);
    const numbers = [show(prefix+'_population'),...Object.keys(roles).map(role=>separate(role)?show(prefix+'_count_'+role):'—')].join('   ·   ');
    local(prefix+'_counts', numbers, numbers);
    rows.census.push(`vbox = {
      visible = "[Or(${vars}.NotExistOrHasValue('owb_group','all'), ${vars}.HasValue('owb_group','${r}'))]"
      layoutpolicy_horizontal = expanding
      using = bg_paper_card
      margin = { 9 5 }
      ignoreinvisible = yes
      ${displayChoice(prefix+'_rights',rights.map(([k])=>policy(r,k)))}
      ${label(prefix+'_counts')}
      vbox = {
          layoutpolicy_horizontal = expanding
          visible = "[${vars}.HasValue('owb_group','${r}')]"
          ${Object.entries(roles).map(([role,translations]) => label(local(prefix+'_detail_'+role,...(separate(role)?translations.map(t=>t+'    '+show(prefix+'_count_'+role)):['Marins compris dans les travailleurs','Sailors included in workers'])))).join('\n')}
          ${label(local(prefix+'_detail_land','Terre    '+show(prefix+'_land_ready'),'Land    '+show(prefix+'_land_ready')))}
          ${label(local(prefix+'_detail_sea','Marine    '+show(prefix+'_sea_ready'),'Navy    '+show(prefix+'_sea_ready')))}
      }
  }`);
  }
  local('owb_all_filter','Tous','All');
  const filters = ['all',...actors.map(([r])=>r)].map(r=>`button_default = {
      layoutpolicy_horizontal = expanding
      size = { 90 30 }
      text = "owb_${r}_filter"
      down = "[${vars}.${r==='all'?'NotExistOrHasValue':'HasValue'}('owb_group','${r}')]"
      onclick = "[${vars}.Set('owb_group','${r}')]"
  }`);
  const selector = [filters.slice(0,3),filters.slice(3)].map(group=>`hbox = {
      layoutpolicy_horizontal = expanding
      spacing = 3
      ${lines(group)}
  }`).join('\n');
  local('owb_land_head','Réserves terrestres · OWB','Land reserves · OWB');
  local('owb_sea_head','Réserves de marins · OWB','Sailor reserves · OWB');
  local('owb_census_head','Population par groupe · OWB','Population by group · OWB');
  local('owb_census_legend','Total · Travail · Armée · Marine · Esclaves','Total · Workers · Soldiers · Sailors · Slaves');
  local('owb_legend','Disponibles / plafond     + prochain mois     ·     engagés','Ready / limit     + next month     ·     deployed');
  local('owb_numbers_tip','Le plafond exclut les effectifs engagés. Les engagés sont calculés à effectif nominal. Les renforts restent gérés par EU5.','The limit excludes deployed units at nominal strength. EU5 still manages reinforcements.');
  local('owb_note','Stocks OWB distincts des réserves standard.','OWB pools are separate from standard reserves.');
  local('owb_help','Les droits se règlent dans les lois militaires.','Set group rights under military laws.');
  local('owb_first','Les réserves s’ouvrent au premier mois.','Pools open on the first monthly tick.');
  const pages = Object.entries(rows).map(([b,list])=> `vbox = {
      visible = "[${page(b)}]"
      layoutpolicy_horizontal = expanding
      margin = { 8 6 }
      spacing = 6
      ignoreinvisible = yes
      ${label('owb_'+b+'_head')}
      ${b==='census' ? selector : ''}
      ${label(b==='census' ? 'owb_census_legend' : 'owb_legend')}
      ${lines(list)}
      ${label(b==='census' ? 'owb_help' : 'owb_note')}
      ${label('owb_first',`visible = "[Not(GetPlayer.MakeScope.GetVariable('owb_human_land').IsSet)]"`)}
  }`).join('\n');
  const panel = `# OWB_BEGIN
      vbox = {
        visible = "[${old}]"
        layoutpolicy_horizontal = expanding
        ignoreinvisible = yes
        hbox = {
            layoutpolicy_horizontal = expanding
            spacing = 4
            margin = { 7 4 }
            ${lines(tabs)}
        }
        ${pages}
      }
      # OWB_END
      `;
  put(ui,base.replace(old,`And(${old}, ${vars}.NotExistOrHasValue('owb_tab','base'))`).replace(marker,panel+marker));
}

for (const [i,a] of actors.entries()) {
  population(...a);
  employment(a[0]);
  reserve(a,'land',i+1);
  reserve(a,'sea',i+11);
}
industry();
effect('owb_contracts',`every_owned_location = {
        limit = {
            controller = root
            has_siege = no
            OR = { has_building = building_type:tools_guild has_building = building_type:tools_workshop has_building = building_type:owb_robot_factory }
        }
        save_scope_value_as = { name = owb_wages value = {
            ${actors.map(([r])=>'add = owb_'+r+'_contract').join('\n            ')}
        } }
        owner = { add_gold = scope:owb_wages }
    }`);
effect('owb_tick', `owb_contracts = yes
    owb_assemble = yes
    ${onMonth.join('\n    ')}`);
append('on_action',`monthly_country_pulse = { on_actions = { owb_monthly_reserves } }

owb_monthly_reserves = {
    trigger = { exists = capital }
    effect = { owb_tick = yes }
}`);
events += `owb_muster.90 = {
    type = country_event
    title = owb_muster.90.title
    desc = owb_muster.90.desc
    outcome = neutral
    option = { name = owb_muster_close }
}`;
local('owb_muster.90.title','Formation non détectée','Unit not detected');
local('owb_muster.90.desc','EU5 n’a pas confirmé immédiatement la création. Aucun débit OWB appliqué. Vérifie la liste des unités avant de recommencer.','EU5 did not confirm creation immediately. No OWB debit was applied. Check your units before retrying.');
local('owb_muster_close','Fermer','Close');
local('owb_muster_confirm','Confirmer le recrutement','Confirm recruitment');
local('owb_muster_cancel','Annuler','Cancel');
put('in_game/events/owb_muster.txt',events);
gui();
for(const {folder,output} of modifierTables) put('main_menu/common/'+folder+'/zz_owb_reserves.txt',output.join('\n\n'));
for (const [folder,text] of Object.entries(buf)) put(C+folder+'/zz_owb_reserves.txt',text);
for (const [lang,entries] of Object.entries(loc))
  put(`main_menu/localization/${lang}/owb_reserves_l_${lang}.yml`, 'l_'+lang+':\n'+lines(Object.entries(entries).map(([key,v])=>' '+key+': '+JSON.stringify(v))));
for (const [key,data] of files) {
  const p = path.join(mod,key);
  const current = fs.existsSync(p) ? fs.readFileSync(p,'utf8').replace(/\r/g,'') : '';
  if (current === data) continue;
  if (!write) throw Error('Fichier absent ou différent : '+key);
  if (key.endsWith('.gui') && current && !current.includes('# OWB_BEGIN')) throw Error('Interface existante à fusionner : '+key);
  fs.mkdirSync(path.dirname(p),{recursive:true});
  fs.writeFileSync(p,data);
}
console.log(files.size+' fichiers · '+pools.length+' réserves · '+Object.keys(loc.french).length+' clés par langue');
