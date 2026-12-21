// Node 16+. Lecture seule par défaut. --write crée uniquement les fichiers absents.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const mod = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const write = args.includes('--write');
const game = path.resolve(args.find(a => !a.startsWith('--')) ||
  'D:/SteamLibrary/steamapps/common/Europa Universalis V/game');
const read = f => fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '');
const words = s => new Set(s.trim().split(/\s+/));
const masks = new Map();
const header = '\uFEFF# Old War Blues - neutralisation du contenu historique.\n';
const folders = ['main_menu/setup', 'main_menu/common', 'in_game/setup', 'in_game/events', 'in_game/common'];
const sources = new Map();

function index(root, rel) {
  const dir = path.join(root, rel);
  if (!fs.existsSync(dir)) return;
  for (const item of fs.readdirSync(dir, {withFileTypes: true})) {
    const key = rel + '/' + item.name;
    if (item.isDirectory()) index(root, key);
    else if (item.isFile() && /\.txt$/i.test(item.name)) sources.set(key, path.join(root, key));
  }
}

for (const folder of folders) index(game, folder);
const dlc = path.join(game, 'dlc');
if (fs.existsSync(dlc)) {
  for (const pack of fs.readdirSync(dlc, {withFileTypes: true})) {
    if (pack.isDirectory()) for (const folder of folders) index(path.join(dlc, pack.name), folder);
  }
}
function source(key) {
  if (!sources.has(key)) throw Error('Vérifier la version et le dossier game. Fichier absent : ' + key);
  return read(sources.get(key));
}
const defaults = source('in_game/setup/countries/_default.txt');
const tags = [...defaults.matchAll(/^(\w+)\s*=\s*\{/gm)].map(m => m[1]).sort();
if (tags.join() !== 'DUMMY,MER,PIR') throw Error('Vérifier les identifiants techniques dans _default.txt');
source('main_menu/setup/1337/10_countries.txt');
source('in_game/common/international_organizations/hre.txt');

// Les masques ne concernent que les scénarios, les chaînes historiques et leurs dépendances.
const whole = words('formable_countries scripted_country_names situations movements historical_scores persistent_dna');
const mapData = words('02_core 06_pops 08_institutions 09_roads 14_development');
const crises = words('aspiration_for_liberty aspiration_events coup_attempt court_and_country crisis_of_faith decline_of_empire decline_of_empire_events horde_civil_war oligarchic_capture peasants_war reform_society religious_turmoil struggle_for_royal_power succession_crisis');
const decisions = words('canal_construction canal_passage coal_prospecting generic_age_decisions');
const stories = words('rebels hre free_cities imperial_circles_events imperial_examination_events jurchen_confederation_events king_in_prussia legatusnatus primasgermaniae russian_principality_events wokou_events ibn_battuta_events haudenosaunee nanban_trade banking');
const topics = new Set();
for (const key of sources.keys()) {
  const name = path.basename(key, '.txt').toLowerCase();
  if (/^in_game\/common\/(situations|disasters)\//.test(key) && !crises.has(name)) topics.add(name);
}
function historicEvent(folder, name) {
  if (folder === 'ai_area_conqest_events' && name === 'hidden_events_for_ai_conquest') return true;
  if (folder === 'exploration' || folder === 'missionevents') return false;
  if (folder === 'DHE' || stories.has(name) || /^(flavor_|d008_)/.test(name)) return true;
  if (folder === 'disaster') return !crises.has(name);
  if (folder === 'situations') return name !== 'diseases';
  if (folder === 'culture') return /^culture_(greek|iberian|italian|japan|maghrebi)$/.test(name);
  if (folder === 'religion') return !words('missionaries pilgrimage_events propagate_religion_events religious_order_events holy_war_events church_aspects').has(name);
  if (folder === 'expeditions') return /^d009_/.test(name) || /^(cape_route_to_india|hajj_caravan|treasure_fleet|western_ocean_voyage)_events$/.test(name);
  return /^d009_/.test(name) && name !== 'd009_camels_goods';
}
const names = {
  character_interactions: 'assign_familial_governor',
  international_organizations: 'foreign_league_hre religious_leagues guelphs_and_ghibellines italian_league_1 italian_league_2 italian_league_3 foreign_league_balkan foreign_league_france foreign_league_iberia red_turban_rebels',
  international_organization_special_statuses: 'italian_leagues',
  international_organization_land_ownership_rules: 'italian_wars_land_ownership',
  international_organization_payments: 'italian_league_sponsor_payments',
  parliament_agendas: '10_hre_agendas',
  parliament_issues: '10_hre_issues 01_country_specific_parliament_issues',
  laws: '20_hre 02_country_specific 10_italian_wars_laws iberian_union_common_laws 21_jurchen_confederation 22_swiss_confederation',
  government_reforms: 'country_specific d009_golden_century_reforms',
  building_types: 'situation_buildings d009_golden_century_buildings',
  ai_scripted_expansion_target: 'guelphs_and_ghibellines iberia',
  ai_scripted_expansion_score: 'guelphs_and_ghibellines iberia',
  scripted_diplomatic_objectives: 'iberia japanese_clan_spying',
  scripted_effects: 'exploration_historical_effects tunis_effects ambrosian_republic_effects',
  scripted_triggers: 'flavor_kor_triggers',
  scripted_relations: 'italian_wars_forced_access iberian_wedding_pact',
  expedition_types: 'cape_route_to_india hajj_caravan treasure_fleet western_ocean_voyage',
  generic_actions: 'overrule_imperial_diet lordship_of_ireland chinese_treasure_voyages mamluk_actions iberian_union castile_holy_war_actions morocco_holy_war_actions',
  generic_action_ai_lists: 'revolution_list lordship_of_ireland iberian_union_list castile_holy_war_actions_list morocco_holy_war_actions_list',
  country_interactions: 'imperial_circles sell_corsica prussian_crusade gra_trade_prestige_silk italian_league_sponsor_interactions italian_wars_country_interactions mfa_join_against_byz rtr_demand_annexation lordship_of_ireland',
  casus_belli: 'imperial_ban gag_force_country_into_faction hundred_years_war crush_hussitism italian_wars_secure_italy lodi_claims red_turban_rebellions nanbokuchou sengoku timurs_conquests league_of_public_weal',
  peace_treaties: 'dismantle_hre leave_the_hre religious_supremacy guelphs_and_ghibellines claim_french_throne claim_timurid_empire delhi_peace_treaties hussite_wars_pt italian_wars_peace_treaties nanbokuchou_force_imperial_abdication rtr_rein_in_rebellion scaligeri_peace_treaties',
  resolutions: 'fall_of_delhi nanbokuchou_resolution western_schism',
  trigger_localization: 'imperial_circle_triggers',
  effect_localization: 'imperial_circle_effects',
  diseases: 'bubonic_plague great_pestilence',
  cabinet_actions: 'reform_taxation_system',
  regencies: '00_papal_election',
  biases: '06_free_cities_opinions 07_opinion_from_start_up',
  on_action: 'on_country_specific_pulse migrations treasure_voyage',
};
for (const key of Object.keys(names)) names[key] = words(names[key]);
names.peace_treaties.add('dissolve_league').add('recapture_emperor');
names.international_organizations.add('japanese_shogunate');

for (const [key, file] of sources) {
  const [stage, group, folder] = key.split('/');
  const name = path.basename(key, '.txt').toLowerCase();
  if (/^(readme|_*info)$/.test(name)) continue;
  let blank = false;
  if (group === 'setup') {
    if (folder === 'countries') blank = name !== '_default';
    else if (/^\d+$/.test(folder)) blank = !mapData.has(name);
  } else if (stage === 'main_menu') {
    blank = folder === 'scenarios' || folder === 'achievements' || name === 'achievement_groups';
  } else if (group === 'events') {
    blank = historicEvent(folder, name);
  } else if (group === 'common') {
    blank = whole.has(folder) || names[folder]?.has(name) || /(^|_)hre(_|$)/.test(name)
      || /(^|_)(flavor_|flavour_|country_specific)/.test(name)
      || (['generic_actions','generic_action_ai_lists','international_organizations','ai_scripted_expansion_target','scripted_diplomatic_objectives','peace_treaties','goods_demand','rebel_demands'].includes(folder) && /battle_for_the_strait|golden_century|grand_alliance/.test(name))
      || (folder === 'advances' && /^(country_|d009_country_|beyliks$|frankokratia$|japanese_unique$|d008_byzantine_)/.test(name))
      || (folder === 'disasters' && !crises.has(name))
      || (folder === 'decisions' && !decisions.has(name))
      || (folder === 'on_action' && /^d009_/.test(name))
      || (folder === 'expedition_types' && /^d009_/.test(name) && name !== 'd009_gold_caravan_expedition')
      || (['generic_actions','generic_action_ai_lists'].includes(folder)
          && (topics.has(name.replace(/_list$/, '').replace(/_actions$/, '')) || /^d008_/.test(name)))
      || (['country_interactions','character_interactions','cabinet_actions','casus_belli','peace_treaties'].includes(folder)
          && /^(d008_|cas_|gra_|mor_|d009_claim_throne_of_naples)/.test(name));
  }
  if (blank) masks.set(key, '');
}

const start = 2265, end = start + 499;
const dates = 'start_date = ' + start + '.1.1\n\tend_date = ' + end + '.12.31';
masks.set('main_menu/common/bookmarks/00_bookmarks.txt',
  'bookmark_1337 = {\n\t' + dates + '\n\tsetup_folder = "setup/2265"\n}\n');
masks.set('loading_screen/common/defines/zz_owb_dates.txt',
  'NGame = {\n\tSTART_DATE = "' + start + '.1.1"\n\tEND_DATE = "' + end + '.12.31"\n}\n');
// Un seul départ. Le répertoire propre évite toute injection politique des DLC dans 1337.
const setup = 'main_menu/setup/2265/';
for (const name of mapData) {
  source('main_menu/setup/1337/' + name + '.txt');
  if (name === '06_pops') continue; // Le scénario possède sa propre démographie.
  masks.set(setup + name + '.txt', 'include = "setup/1337/' + name + '"\n');
}
masks.set(setup + '10_countries.txt', '');
masks.set(setup + '04_dynasties.txt', '');
for (const key of masks.keys()) {
  if (/^main_menu\/setup\/\d+\/10_countries\.txt$/.test(key))
    masks.set(key, 'current_age = age_1_traditions\ncountries = {\n    countries = {}\n}\n');
  if (/^main_menu\/setup\/\d+\/04_dynasties\.txt$/.test(key))
    masks.set(key, 'dynasty_manager = {\n    default_dynasty = { name = { name = default_dynasty } home = vattnajokull }\n}\n');
}

// Ne garder que les réglages partagés dans ces deux fichiers mixtes.
function filterSettings(key, omit) {
  const data = source(key).replace(/#.*/g, '').trim();
  if (/["\\]/.test(data)) throw Error('Format à vérifier : ' + key);
  let depth = 0, keep = false, output = '';
  for (const line of data.split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (!depth) {
      const match = line.match(/^(\w+)\s*=\s*\{/);
      if (!match) throw Error('Clé inconnue : ' + line);
      keep = !omit.has(match[1]);
    }
    if (keep) output += line.trimEnd() + '\n';
    depth += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
    if (depth < 0) throw Error(key);
  }
  if (depth || !output) throw Error(key);
  masks.set(key, output);
}
filterSettings('main_menu/common/game_rules/00_game_rules.txt',
  words('holy_roman_empire_rank_restriction byz_name black_death_date_rule black_death_origin_rule ahistorical_formable_countries'));
const gameRules = 'main_menu/common/game_rules/00_game_rules.txt';
masks.set(gameRules, masks.get(gameRules)
  .replace('default = western_exploration_only', 'default = all_countries_explore')
  .replace('default = western_colonisation_only', 'default = all_countries_colonize'));
filterSettings('in_game/common/parliament_types/01_international_organization.txt',
  words('hre_court_assembly hre_early_imperial_diet hre_bi_camerial_imperial_diet hre_tri_camerial_imperial_diet'));


// Décalage des seuils, en gardant les coefficients de chaque âge.
const ageFile = 'in_game/common/age/00_default.txt';
const clean = data => data.replace(/#.*/g, '').replace(/[ \t]+$/gm, '').replace(/^\s*\n/gm, '').replace(/\r/g, '');
let ageCount = 0;
const ages = clean(source(ageFile)).replace(/\byear\s*=\s*(\d+)/g, (_, year) => {
  ageCount++;
  return 'year = ' + (+year === 1 ? 1 : +year + start - 1337);
});
if (ageCount !== 6) throw Error('Vérifier le calendrier des âges');
masks.set(ageFile, ages);

// Les modèles militaires sont aussi utilisés par les levées. Garder leurs coûts.
const militaryDemand = 'in_game/common/goods_demand/d009_battle_for_the_strait_demands.txt';
if (sources.has(militaryDemand)) {
  const costs = clean(source(militaryDemand)).split(/^cas_dismantled_forts_salvage\s*=/m)[0].trim();
  if ((costs.match(/category\s*=\s*regiment_/g)||[]).length !== 6) throw Error(militaryDemand);
  masks.set(militaryDemand, costs+'\n');
}
const ids = new Set();
const canonical = id => id.replace(/\.0+(\d+)$/, '.$1');
for (const key of sources.keys()) {
  if (!key.startsWith('in_game/events/') || masks.has(key)) continue;
  let data = clean(source(key));
  if (/\/(earthquake_events|pirate_events|economy\/prices)\.txt$/.test(key)) {
    const parts = data.split(/(?=^\s*\w+\.\d+\s*=\s*\{)/m);
    const kept = parts.filter(p => !/^\s*(earthquake_events\.(?!9[012]\b)\d+|pirate_events\.2|prices\.7)\s*=/.test(p));
    for (const part of parts) if ((part.match(/\{/g)||[]).length !== (part.match(/\}/g)||[]).length) throw Error('Découpage à vérifier : '+key);
    data = kept.join('').trimEnd()+'\n';
    masks.set(key,data);
  }
  for (const match of data.matchAll(/^\s*([\w]+\.\d+)\s*=\s*\{/gm)) ids.add(canonical(match[1]));
}
const omitEvent = id => !ids.has(canonical(id)) || /^flavor_|^earthquake_events\.(?!9[012]$)|^rebel\.1$|^privilege_events\.(100|110)$/.test(id);

// Décomposer les fichiers mixtes par instruction. Ne jamais retirer une condition
// isolée dans une limite, ce qui élargirait les effets à tous les pays.
function statements(data) {
  const tokens = data.match(/"(?:\\.|[^"\\])*"|[{}]|[!?<>]=|[=<>]|[^\s{}=<>!?"]+|[!?]/g) || [];
  let i = 0;
  function level() {
    const list = [];
    while (i < tokens.length && tokens[i] !== '}') {
      const key = tokens[i++];
      const op = /^(?:[!?<>]?=|[<>])$/.test(tokens[i]) ? tokens[i++] : '';
      let val = '';
      if (op && tokens[i] === '{') {
        i++;
        val = level();
        if (tokens[i++] !== '}') throw Error('Bloc incomplet : ' + key);
      } else if (op) val = tokens[i++];
      if (key === '{' || val === undefined || val === '}') throw Error('Instruction non reconnue : ' + key);
      list.push({key, op, val});
    }
    return list;
  }
  const parsed = level();
  if (i !== tokens.length) throw Error('Accolade inattendue');
  return parsed;
}
function render(list, indent = '') {
  return list.map(({key, op, val}) => {
    const prefix = indent + key + (op ? ' ' + op + ' ' : '');
    if (!Array.isArray(val)) return prefix + val + '\n';
    return prefix + (val.length ? '{\n' + render(val, indent + '\t') + indent + '}\n' : '{}\n');
  }).join('');
}
const removeHook = /^(?:yearly_(?:flavor_|hre_|infidel_|iberian_)|earthquake_yearly_pulse|on_(?:new_appanage|vassalized_appanage|former_independent_appanage|country_specific_pulse|tamil_|timurid_|prussian_|hafsid_|milanese_|ruler_death_delhi|albanian_|papal_|papacy_|disloyal_independent_appanage)|delhi_four_yearly|france_naples_|wor_on_|cloth_silk_guild_|cardinal_seat_|religion_flavor_pulse_.+|four_yearly_country_pulse_\d+|maghrebi_)/;
const historic = /jacquerie_revolt|english_civil_war|protestant_union|catholic_league|government_reform:(?:altepetl|anatolian_beylik|reformed_nahuatl_society|theme_system)|pope_countries|region:russian_region|french_appanage|french_feudal_nobility|gold_fleet_nueva_espana|gold_fleet_tierra_firme|japanese_shogunate|middle_kingdom|tatar_yoke|\bformable_country:|schismatic_clergy|\bc:[A-Z0-9]{3}\b|\bcharacter:[a-z]|\b(?:tag|has_or_had_tag|original_tag)\s*=\s*[A-Z0-9]{3}\b|(?:^|[\s:._])hre\b|\bhre_|_hre_|\bimperial_circle|\bsituation:|\bflavor_|battle_for_the_strait|golden_century|albanian_migration|mal_founding_expedition|POR_into_the_beyond|maghreb_set_up|setup_area_preferences|iberian_union|\b(?:byz|fra|pap|tur|jap|chi|kor|maj|tim|swe|teu|eng|cas|ara|gra|por|ven|mlo|rus|d009|d008)_/i;
function forbidden(code) {
  if (/\b(iw_increase_tension_effect|hafsid_succession_effect)\b/.test(code)) return true;
  if (historic.test(code)) return true;
  for (const m of code.matchAll(/\b([a-zA-Z_]\w*\.\d+)\b/g)) if (omitEvent(m[1])) return true;
  for (const m of code.matchAll(/\bon_action\s*=\s*(\w+)/g)) if (removeHook.test(m[1])) return true;
  return false;
}
function effects(entries) {
  const out = [];
  for (let i = 0; i < entries.length; i++) {
    const group = [entries[i]];
    if (entries[i].key === 'if') {
      while (['else_if','else'].includes(entries[i+1]?.key)) group.push(entries[++i]);
    }
    if (!forbidden(render(group))) out.push(...group);
  }
  return out;
}
function filterHooks(data) {
  const out = [];
  for (const hook of statements(data)) {
    if (removeHook.test(hook.key)) continue;
    if (hook.key === 'on_scripted_relation_broken') {
      // Dans cette version, ce bloc concerne uniquement l'alliance Castille-Portugal.
      if (!render([hook]).includes('castile_no_portugal_conquest')) throw Error(hook.key);
      hook.val = [];
    }
    const keep = [];
    for (const field of hook.val) {
      if (!Array.isArray(field.val)) { keep.push(field); continue; }
      if (field.key === 'effect') {
        field.val = effects(field.val);
        if (hook.key === 'on_game_start') {
          // L'IA conserve son délai initial même après le déplacement du calendrier.
          field.val = field.val.filter(e => render([e]).includes('ai_spam_protection'));
          field.val = statements(render(field.val).replace('current_year < 1338', 'current_year < ' + (start + 1)));
        }
        if (hook.key === 'on_exploration_success') {
          // Le compteur se trouvait dans le « else » du bonus portugais.
          field.val = field.val.filter(e => !render([e]).includes('num_of_explorations'));
          field.val.push(...statements('if = { limit = { has_variable = num_of_explorations } change_variable = { name = num_of_explorations add = 1 } } else = { set_variable = { name = num_of_explorations value = 1 } }'));
        }
      } else if (['events','random_events','first_valid','on_actions','first_valid_on_action','random_on_action'].includes(field.key)) {
        field.val = field.val.filter(entry => {
          const id = entry.op ? entry.val : entry.key;
          if (Array.isArray(id)) return !forbidden(render([entry]));
          return /^[A-Za-z_]\w*\.\d+$/.test(id) ? !omitEvent(id) : !removeHook.test(id);
        });
        while (field.val.at(-1)?.key === 'delay') field.val.pop();
        if (!field.val.some(entry => !entry.op || /^\d+$/.test(entry.key))) continue;
      } else if (forbidden(render([field]))) {
        throw Error('Vérifier le déclencheur : ' + hook.key);
      }
      if (field.val.length) keep.push(field);
    }
    hook.val = keep;
    out.push(hook);
  }
  return render(out);
}
const mixed = words('_hardcoded character character_death_pulses country_biyearly country_four_yearly country_monthly country_yearly diplomatic_reactions government_flavor_pulse in_regency_yearly_pulse parliament_monthly_pulse religion_flavor_pulse appanage_monthly exploration_mission_monthly');
for (const name of mixed) {
  const key = 'in_game/common/on_action/' + name + '.txt';
  const original = clean(source(key));
  const result = filterHooks(original);
  if (render(statements(original)).replace(/\s+/g,'') !== original.replace(/\s+/g,'')) throw Error('Lecture non réversible : ' + key);
  if (render(statements(result)) !== result) throw Error('Écriture non réversible : ' + key);
  masks.set(key, result);
}


// Fichiers mixtes : retirer les branches historiques, sans neutraliser l'action
// partagée (bannissement, guerre civile, succession, union ou expédition).
function editBlocks(key, select) {
  const data = clean(source(key));
  const parts = statements(data);
  const same = x => x.replace(/\s+/g,'');
  if (same(render(parts)) !== same(data)) throw Error('Format non reconnu : ' + key);
  select(parts);
  masks.set(key, render(parts));
}
function prune(list, matches) {
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!Array.isArray(item.val)) continue;
    if (matches(item)) {
      if (item.key === 'if' && list[i+1]?.key === 'else') {
        list.splice(i, 2, ...list[i+1].val);
      } else {
        list.splice(i, 1);
      }
      i--;
    } else prune(item.val, matches);
  }
}
function limit(entry) {
  return render(entry.val.filter(e => e.key === 'limit'));
}
// Références historiques résiduelles relevées par le chargeur EU5 1.4.10.
// Conserver les préférences génériques et les autres déblocages technologiques.
editBlocks('in_game/common/area_preferences/conquest_preferences.txt', entries => {
  prune(entries, e => e.val.some(v => v.key === 'formable_country'));
});
for (const name of ['culture_group_polish','culture_ligurian','culture_marathi',
  'culture_netherlands','culture_russian','region_balkans','region_carpathia']) {
  editBlocks('in_game/common/advances/'+name+'.txt', entries => {
    // Relier l'avancée suivante au prérequis du maillon supprimé.
    for (const entry of entries) for (const field of entry.val) {
      if (field.key === 'requires' && field.val === 'mhr_ashta_pradhan_advance')
        field.val = 'reformation_subject_opinions_advance';
    }
    prune(entries, e => e.val.some(v => /^unlock_(government_reform|town_rights)$/.test(v.key)
      && /^(voivode_reform|alberghi_28|mhr_ashta_pradhan|flemish_cloth_industries_right|the_mestnichestvo)$/.test(v.val)));
  });
}
editBlocks('in_game/events/government/societal_values.txt', entries => {
  prune(entries, e => e.key === 'option' && render([e]).includes('change_imperial_authority'));
});
// Les scripts de test fournis avec EU5 et les votes communs appellent ces effets.
// Les garder comme points d'entrée sans effet évite de remplacer ces fichiers mixtes.
const legacyCalls = ['change_imperial_authority',
  ...['proposal','pass','reject','vote','abstain'].map(k => 'council_of_trent_'+k+'_effect')];
masks.set('in_game/common/scripted_effects/zz_owb_compatibility.txt',
  legacyCalls.map(k => k + ' = {}').join('\n')+'\n');
for (const name of ['character_interactions/banish_character','disasters/succession_crisis',
  'international_organizations/union','country_interactions/surrender_civil_war']) {
  editBlocks('in_game/common/' + name + '.txt', entries => {
    prune(entries, e => e.key === 'if' && /tamil_rebel_leader|ccw_active|union_flavor_is_spain|iberian_union_active|surrenders_to_revolution_trigger/.test(limit(e)));
  });
}
editBlocks('in_game/events/civil_war.txt', entries => {
  prune(entries, e => e.key === 'after' && render([e]).includes('revolution_disaster.4')
    || e.key === 'if' && limit(e).includes('english_civil_war'));
});

editBlocks('in_game/common/scripted_effects/d009_religious_order_effects.txt', entries => {
  prune(entries, e => e.key === 'if' && limit(e).includes('crown_masterships_held >= 3'));
});

// Les effets partagés restent accessibles. Seuls les scénarios retirés perdent leurs effets propres.
function removeDefinitions(rel, pattern) {
  const key = 'in_game/common/' + rel + '.txt';
  const data = clean(source(key));
  const definitions = data.trim().split(/(?=^\w+\s*=\s*\{)/m);
  const selected = definitions.filter(part => !pattern.test(part.match(/^(\w+)\s*=/)?.[1] || ''));
  if (!selected.length || selected.length === definitions.length) throw Error('Sélection à vérifier : ' + key);
  for (const def of definitions) if ((def.match(/\{/g)||[]).length !== (def.match(/\}/g)||[]).length) throw Error('Découpage à vérifier : ' + key);
  masks.set(key, selected.join('').trimEnd() + '\n');
}
removeDefinitions('building_types/unique_buildings', /^bey_fortress$/);
removeDefinitions('scripted_effects/character_effects', /^tumu_crisis_restore_emperor$/);
removeDefinitions('scripted_effects/expedition_effects', /^establish_cape_route_post$/);
removeDefinitions('scripted_effects/on_action_effects', /^(china_set_up|majapahit_set_up|japan_set_up|byz_set_up|ver_set_up|maghreb_set_up|setup_area_preferences)$/);
removeDefinitions('scripted_effects/international_organization_effects', /^(hre_|iw_|change_imperial_authority|subtract_imperial_authority|destroy_all_italian_leagues)/);
removeDefinitions('scripted_effects/situation_effects', /^(?!(?:enable_situation_effect|disable_situation_effect|flag_situation_event|join_situation_faction|leave_situation_faction)$).+/);
removeDefinitions('generic_actions/church_power', /^summon_the_strojnici_council$/);
removeDefinitions('generic_actions/canonization', /^propose_canonization$/);
removeDefinitions('generic_actions/ibadi', /^legacy_of_rustamids$/);
removeDefinitions('generic_actions/nahuatl', /^ceremonial_festivals$/);
removeDefinitions('generic_actions/autocephalous_patriarchates', /^relocate_ecumenical_patriarchate$/);
removeDefinitions('generic_actions/orthodox', /^(orthodox_synod|invite_patriarch_delegation)$/);
removeDefinitions('generic_actions/catholic', /^(demand_church_tax|request_cardinal_seat)$/);
removeDefinitions('generic_actions/middle_kingdom', /^conduct_keju_examination$/);
removeDefinitions('generic_actions/tatar_yoke', /^ask_to_become_tax_collector$/);

// L'IA doit continuer à utiliser les actions restantes dans chaque liste mixte.
const retired = new Set();
function definitions(data) {
  return new Set([...clean(data).matchAll(/^(\w+)\s*=\s*\{/gm)].map(m => m[1]));
}
for (const [key, body] of masks) {
  if (!key.startsWith('in_game/common/generic_actions/')) continue;
  const active = definitions(body);
  for (const id of definitions(source(key))) if (!active.has(id)) retired.add(id);
}
for (const key of sources.keys()) {
  if (!key.startsWith('in_game/common/generic_action_ai_lists/') || masks.has(key) || key.endsWith('/readme.txt')) continue;
  const data = clean(source(key));
  const filtered = data.split('\n').filter(line => !retired.has(line.trim())).join('\n');
  if (filtered !== data) masks.set(key, filtered);
}

// Les actualités reprennent la fenêtre dédiée, sans changer l'illustration ou les options.
for (const key of sources.keys()) {
  if (!key.startsWith('in_game/events/')) continue;
  const data = masks.get(key) ?? source(key).replace(/\r/g, '');
  if (!/^[ \t]*major[ \t]*=[ \t]*yes\b/m.test(data)) continue;
  const parts = data.split(/(?=^[\w]+\.\d+\s*=\s*\{)/m);
  const result = parts.map(part => {
    if (/^\s*event_window_type\s*=/m.test(part)) return part;
    return part.replace(/^([ \t]*)(major[ \t]*=[ \t]*yes\b)/m,
      '$1event_window_type = owb_news_window\n$1$2');
  }).join('');
  if (result !== data) masks.set(key, result);
}

// Les deux listes d'exploration doivent garder leurs poids et probabilités exacts.
const exploration = 'in_game/common/on_action/exploration_mission_monthly.txt';
function pools(data) {
  return statements(clean(data)).map(h => render(h.val.filter(f => ['events','random_events'].includes(f.key)))).join('');
}
if (pools(source(exploration)) !== pools(masks.get(exploration))) throw Error('Tirages d’exploration modifiés');
const required = ['exploration_monthly.38','exploration_success.1','generic_colonial_exploration_events.2',
  'expedition_succession_events.1','cartographic_survey_events.1','mining_survey_events.1','ages_of_eu.1'];
for (const id of required) if (!ids.has(id)) throw Error('Événement manquant : ' + id);
for (const rel of ['generic_actions/explorers', 'generic_actions/expeditions',
  'generic_action_ai_lists/exploration_list', 'generic_action_ai_lists/expedition_list',
  'scripted_triggers/exploration_triggers', 'advances/0_age_of_traditions', 'advances/0_age_of_discovery']) {
  const key = 'in_game/common/' + rel + '.txt';
  if (!sources.has(key) || masks.has(key)) throw Error('Dépendance de l’exploration : ' + rel);
}

// Ne pas laisser un ancien masque bloquer silencieusement une mécanique rétablie.
for (const key of sources.keys()) {
  if (masks.has(key)) continue;
  const local = path.join(mod, key);
  if (/^in_game\/common\/music_player_tracks\/(00|D008|D009)_music_player_tracks\.txt$/.test(key)
      && fs.existsSync(path.join(mod, 'in_game/common/music_player_tracks/owb_music.txt'))
      && fs.existsSync(local) && read(local).trim() === '# OWB — Musiques vanilla désactivées.') continue;
  if (fs.existsSync(local) && !clean(read(local)).trim()) throw Error('Masque hors sélection : ' + key);
}
for (const key of sources.keys()) {
  if (!key.startsWith('in_game/common/on_action/')) continue;
  const data = clean(masks.get(key) ?? source(key));
  for (const match of data.matchAll(/\b([A-Za-z_]\w*\.\d+)\b/g)) {
    if (!ids.has(canonical(match[1]))) throw Error(key + ' : ' + match[1]);
  }
}
for (const key of sources.keys()) {
  if (!/^in_game\/(?:events|common)\//.test(key)) continue;
  const data = clean(masks.get(key) ?? source(key));
  for (const m of data.matchAll(/\b(?:trigger_event\w*|fire_event\w*|id)\s*=\s*([A-Za-z_]\w*\.\d+)\b/g)) {
    if (!ids.has(canonical(m[1]))) throw Error('Appel non résolu : ' + key + ' ' + m[1]);
  }
}
// Location Painter exporte les factions dans le dossier 1337. Ce fichier n'est
// pas le départ actif. N'y accepter que des tags propres au mod, jamais un
// pays historique ni une inclusion au niveau de la liste des pays.
function painterExport(key, text) {
  if (key !== 'main_menu/setup/1337/10_countries.txt') return false;
  const file = path.join(mod, 'in_game/setup/countries/00_location_painter_countries.txt');
  if (!fs.existsSync(file)) return false;
  const declared = definitions(read(file));
  const [age, outer, ...extra] = statements(clean(text));
  if (extra.length || age?.key !== 'current_age' || age.val !== 'age_1_traditions' ||
      outer?.key !== 'countries' || outer.val.length !== 1 || outer.val[0].key !== 'countries') return false;
  const entries = outer.val[0].val;
  if (!Array.isArray(entries) || !entries.length || new Set(entries.map(e=>e.key)).size !== entries.length) return false;
  for (const {key:tag, op, val} of entries) {
    if (!declared.has(tag) || !/^[A-Z0-9]{3}$/.test(tag) || op !== '=' || !Array.isArray(val)) return false;
    if (new RegExp('^\\s*'+tag+'\\s*=\\s*\\{','m').test(clean(source(key)))) return false;
  }
  return true;
}
let created = 0, problems = 0;
for (const [key, body] of masks) {
  const dest = path.join(mod, key);
  // Le lecteur des scénarios traite le BOM comme une partie de la première clé.
  const expected = (key.startsWith('main_menu/setup/') ? header.slice(1) : header) + body;
  if (write && !fs.existsSync(dest)) {
    fs.mkdirSync(path.dirname(dest), {recursive: true});
    fs.writeFileSync(dest, expected, {flag: 'wx'});
    created++;
  }
  const actual = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8').replace(/\r\n/g, '\n') : null;
  if (actual !== expected && actual && painterExport(key, actual)) {
    console.log('Export Location Painter hors du scénario actif vérifié', key);
    continue;
  }
  if (actual !== expected) {
    console.error(fs.existsSync(dest) ? 'Modifié, conservé' : 'Absent', key);
    problems++;
  }
}
for (const prefix of ['in_game/setup/countries/', 'main_menu/setup/', 'in_game/events/', 'in_game/common/on_action/', 'in_game/common/formable_countries/']) {
  console.log(prefix, [...masks.keys()].filter(k => k.startsWith(prefix)).length);
}
console.log(masks.size, 'fichiers vérifiés dont', created, 'créés et', problems, 'écarts.');
if (problems) process.exitCode = 1;
// Vérifier les populations séparément. Ne jamais régénérer un scénario existant ici.
const population = path.join(mod, setup, '06_pops.txt');
if (write && !problems && !fs.existsSync(population)) {
  execFileSync(process.execPath, [path.join(mod, 'tools/population.mjs'), '--create', game], {stdio: 'inherit'});
}
execFileSync(process.execPath, [path.join(mod, 'tools/test-population.mjs'), game], {stdio: 'inherit'});
