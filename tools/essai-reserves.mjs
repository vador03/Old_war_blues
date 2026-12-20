// Construit une copie isolée pour EU5. Le mod normal et les sélections du joueur restent inchangés.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
const source = fileURLToPath(new URL('../',import.meta.url));
const groups = ['human','ghoul','robot','mutant'];
const stocks = groups.flatMap(r=>['land','sea'].map(b=>'owb_'+r+'_'+b));
if (process.argv[2] === '--check') {
  const dir = process.argv[3];
  if (!dir) throw Error('Indiquer le répertoire du profil de test après --check.');
  const log = fs.readFileSync(path.join(dir,'logs','error.log'),'utf8');
  const signals = [...log.matchAll(/OWB_QA (PASS|FAIL|BLOCKED) (owb_\w+)/g)];
  const errors = log.split(/\r?\n/).filter(line=>/zz_owb_|zzz_owb_|owb_muster|army_builder\.gui|setup\/2265|\bowb_(?:robot|mutant|ghoul|human)_|\bQAW\b/i.test(line)
    && !line.includes('OWB_QA '));
  for (const msg of errors.slice(0,8)) console.error(msg.slice(0,260));
  let ok = 0;
  for (const k of stocks) {
    const results = signals.filter(([,status,key])=>key===k).map(([,s])=>s);
    if (results.length===1 && results[0]==='PASS') ok++;
    console.log(k,results.join(', ') || 'AUCUN RÉSULTAT');
  }
  console.log(ok+'/8 réussites uniques · '+errors.length+' lignes de diagnostic à examiner');
  if (!signals.length) console.log('Aucun contrôle exécuté dans ce journal. Vérifier la partie et les deux passages mensuels.');
  process.exit(ok===stocks.length && !errors.length && signals.length===stocks.length ? 0 : 1);
}
const profile = fs.mkdtempSync(path.join(path.resolve(process.argv[2] || os.tmpdir()),'OWB-QA-'));
const mod = path.join(profile,'mod','OWB_QA');
fs.mkdirSync(mod,{recursive:true});
for (const name of ['main_menu','in_game','loading_screen']) fs.cpSync(path.join(source,name),path.join(mod,name),{recursive:true});
const put = (p,txt) => {
  const full = path.join(mod,p);
  fs.mkdirSync(path.dirname(full),{recursive:true});
  fs.writeFileSync(full,(p.endsWith('.json')||p.startsWith('main_menu/setup/')?'':'\uFEFF')+txt.trim()+'\n');
};
put('.metadata/metadata.json',JSON.stringify({...JSON.parse(fs.readFileSync(path.join(source,'.metadata/metadata.json'))),
  name:'OWB · Test des réserves', id:'owb_qa', short_description:'Profil local de test des réserves.'},null,2));
fs.writeFileSync(path.join(profile,'playsets.json'),JSON.stringify({
  file_version:'1.0.0',playsets:[{name:'OWB QA',isActive:true,isAutomaticallySorted:false,
    orderedListMods:[{path:mod.replaceAll('\\','/')+'/',isEnabled:true}],
    DLC:['d000_shared','d015_ancient_monuments_pack','d017_sacred_sites_pack','d008_fate_of_the_phoenix','d009_across_the_pillars'].map(paradoxAppId=>({paradoxAppId,isEnabled:true}))}]
},null,2));
put('in_game/setup/countries/owb_test.txt',`QAW = {
  color = rgb { 40 122 90 }
  color2 = rgb { 242 193 97 }
  culture_definition = english
  religion_definition = catholic
  description_category = administrative
  difficulty = 1
}`);
put('main_menu/setup/2265/10_countries.txt',`current_age = age_1_traditions
countries = {
    countries = {
        QAW = {
            own_control_core = { london harrow }
            capital = london
            country_rank = rank_kingdom
            include = "expl_western_europe"
            starting_technology_level = 3
            government = {
                type = monarchy
                heir_selection = cognatic_primogeniture
                ruler = random
                laws = {
                    owb_rights_human = owb_human_citizen
                    owb_rights_ghoul = owb_ghoul_citizen
                    owb_rights_robot = owb_robot_citizen
                    owb_rights_mutant = owb_mutant_citizen
                }
            }
            currency_data = { gold = 1000 }
        }
    }
}`);
put('main_menu/setup/2265/03_markets.txt','market_manager = { add_market = london }');
const types = ['laborers','soldiers','owb_human_sailors', ...groups.slice(1).flatMap(r=>['workers','soldiers','sailors'].map(t=>'owb_'+r+'_'+t))];
put('main_menu/setup/2265/06_pops.txt',`locations = {
  london = {
    define_pop = { type = peasants size = 25 culture = english religion = catholic }
    define_pop = { type = burghers size = 2 culture = english religion = catholic }
    ${types.map(t=>'define_pop = { type = '+t+' size = 2 culture = english religion = catholic }').join('\n    ')}
  }
  harrow = { define_pop = { type = peasants size = 2 culture = english religion = catholic } }
}`);
put('main_menu/setup/2265/07_cities_and_buildings.txt',`locations = { london = { rank = city } }
building_manager = {
    dock = { tag = QAW level = 1 location = london }
    armory = { tag = QAW level = 1 location = london }
    owb_robot_factory = { tag = QAW level = 1 location = london }
}`);
put('main_menu/common/scenarios/00_scenarios.txt',`QAW_scenario = {
    country = QAW
    player_playstyle = MILITARY
    player_proficiency = NOVICE
    bookmark = bookmark_2265
}`);
const checks = stocks.map(k=>{
  const [,r,b] = k.split('_');
  const u=(b==='sea'?'n':'a')+'_owb_'+r;
  const amount=b==='sea'?30:['human','ghoul'].includes(r)?100:50;
  const price=b==='sea'?25:r==='robot'?20:r==='mutant'?15:10;
  return `if = {
    limit = { ${k}_eligible = yes }
    save_scope_value_as = { name = qa_count value = { value = total_sub_unit_type_count:${u} add = 1 } }
    save_scope_value_as = { name = qa_gold value = { value = gold subtract = ${price} } }
    save_scope_value_as = { name = qa_mp value = manpower }
    save_scope_value_as = { name = qa_sail value = sailors }
    ${stocks.map(s=>'save_scope_value_as = { name = qa_'+s+' value = '+(s===k?'{ value = var:'+s+' subtract = '+amount+' }':'var:'+s)+' }').join('\n    ')}
    ${k}_recruit = yes
    if = {
      limit = {
        total_sub_unit_type_count:${u} = scope:qa_count
        gold = scope:qa_gold
        manpower = scope:qa_mp
        sailors = scope:qa_sail
        ${stocks.map(s=>'var:'+s+' = scope:qa_'+s).join('\n        ')}
      }
      error_log = "OWB_QA PASS ${k}"
    }
    else = { error_log = "OWB_QA FAIL ${k}" }
  }
  else = { error_log = "OWB_QA BLOCKED ${k}" }`;
});
const tech = ['metallurgy','iron_working','ship_building_advance'].map(a=>'if = { limit = { NOT = { has_advance = '+a+' } } research_advance = advance_type:'+a+' }').join('\n      ');
if (process.argv.includes('--startup')) {
  put('in_game/common/on_action/zzz_owb_qa.txt',`on_game_start = { on_actions = { owb_qa_start } }
owb_qa_start = {
  effect = {
    error_log = "OWB_QA START"
    c:QAW = { trigger_event_silently = owb_qa.1 }
  }
}`);
  put('in_game/events/owb_qa.txt',`namespace = owb_qa
owb_qa.1 = {
  type = country_event
  title = QAW
  desc = QAW_scenario_desc
  outcome = neutral
  immediate = {
    error_log = "OWB_QA COUNTRY"
    ${tech}
    owb_tick = yes
    ${checks.join('\n    ')}
  }
  option = { name = owb_muster_close }
}`);
} else put('in_game/common/on_action/zzz_owb_qa.txt',`monthly_country_pulse = { on_actions = { owb_qa_run } }
owb_qa_run = {
  trigger = { tag = QAW NOT = { has_variable = owb_qa_complete } }
  effect = {
    if = {
      limit = { NOT = { has_variable = owb_qa_prepared } }
      set_variable = owb_qa_prepared
      ${tech}
    }
    else = {
      set_variable = owb_qa_complete
      ${checks.join('\n      ')}
    }
  }
}`);
for (const l of ['french','english']) put(`main_menu/localization/${l}/owb_qa_l_${l}.yml`,`l_${l}:
 QAW: "OWB QA"
 QAW_ADJ: "OWB QA"
 QAW_scenario: "OWB QA"
 QAW_scenario_desc: "Test OWB"`);
console.log(profile);
