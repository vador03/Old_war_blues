// Contrôle indépendant du générateur. Lecture seule, sans lancer EU5.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const mod = fileURLToPath(new URL('../', import.meta.url));
const game = process.argv[2] || 'D:/SteamLibrary/steamapps/common/Europa Universalis V/game';
const read = (root, name) => fs.readFileSync(path.join(root, name), 'utf8').replace(/\r\n/g, '\n');
const clean = str => str.replace(/^\uFEFF/gm, '').replace(/#.*/g, '');
const bookmark = clean(read(mod, 'main_menu/common/bookmarks/00_bookmarks.txt'));
assert.match(bookmark, /^\s*bookmark_1337\s*=\s*\{/);
assert.match(bookmark, /\bstart_date\s*=\s*2265\.1\.1\b/);
assert.match(bookmark, /\bsetup_folder\s*=\s*"setup\/2265"/);

// EU5 crée les cultures avant de lire les populations, même sans pays jouable.
const customCulture = clean(read(mod, 'in_game/common/cultures/00_location_painter_cultures.txt'));
const customReligion = clean(read(mod, 'in_game/common/religions/00_location_painter_religions.txt'));
assert.match(customCulture, /\bEnclave_culture\s*=\s*\{\s*culture_groups\s*=\s*\{\s*USA_group\s*\}/);
assert.match(customCulture, /\btags\s*=\s*\{[^}]*\benglish_gfx\b/);
assert.match(clean(read(mod, 'in_game/common/culture_groups/owb_groups.txt')), /\bUSA_group\s*=\s*\{/);
assert.match(customReligion, /\bgroup\s*=\s*Supermutant_group\b/);
assert.match(clean(read(mod, 'in_game/common/religion_groups/owb_groups.txt')), /\bSupermutant_group\s*=\s*\{/);
assert.match(clean(read(game, 'in_game/common/languages/00_great_britain.txt')), /\benglish_dialect\s*=\s*\{/);
for (const def of [customCulture, customReligion]) assert.match(def, /\blanguage\s*=\s*english_dialect\b/);
const enclave = new Set('hilo ka_u kaua_i kohala kona lahaina maui moloka_i o_ahu tabuaeran'.split(' '));
const cathedral = new Set('ineseno tepotahal tachi koyeti yawdanshi tulumni hometwoli'.split(' '));

function csv(name) {
  const text = read(mod, 'tools/population-2265/' + name + '.csv');
  assert(text.startsWith('\uFEFF') && text.endsWith('\n'));
  const [header, ...lines] = text.slice(1, -1).split('\n');
  const keys = header.split(';');
  assert.equal(new Set(keys).size, keys.length);
  return lines.map(line => {
    const values = [...(';' + line).matchAll(/;(?:"((?:[^"]|"")*)"|([^;"]*))/g)]
      .map(m => m[2] ?? m[1].replace(/""/g, '"'));
    assert.equal(values.length, keys.length, name + ' ' + values[0]);
    return Object.fromEntries(keys.map((k, i) => [k, values[i]]));
  });
}
function index(rows) {
  const result = new Map(rows.map(r => [r.location_id, r]));
  assert.equal(result.size, rows.length, 'Identifiants dupliqués');
  return result;
}
const local = index(csv('localites')), check = index(csv('a_verifier')), totals = csv('totaux');
assert.equal(local.size, 20893);
const jobs = Object.keys(totals[0]).slice(13, -2);
function verifyShares(r) {
  for (const [k,v] of [['part_goules_pct', r.ghouls], ['part_robots_pct', r.robots]]) {
    const actual = Number(r[k].replace(',', '.'));
    assert(Math.abs(actual - 100 * v / r.population_estimate_2265) <= .00500001, k);
  }
}
const types = clean(read(game, 'in_game/common/pop_types/00_default.txt') + '\n' +
                    read(mod, 'in_game/common/pop_types/zz_owb_reserves.txt'));
const valid = [...types.matchAll(/^(\w+)\s*=\s*\{/gm)].map(m => m[1]);
assert.deepEqual(jobs.slice().sort(), valid.sort());

// Relire les couples de chaque localité dans les données sources.
const reference = new Map();
let place, originals = 0;
const field = (s, key) => s.match(new RegExp('\\b' + key + '\\s*=\\s*([^\\s}]+)'))[1];
for (const line of clean(read(game, 'main_menu/setup/1337/06_pops.txt')).split('\n')) {
  const id = line.match(/^([^\s=]+)\s*=\s*\{/);
  if (id && id[1] !== 'locations' && id[1] !== 'define_pop') {
    place = {n: 0, pairs: new Set()};
    reference.set(id[1], place);
  }
  if (!line.includes('define_pop')) continue;
  originals++;
  const n = Math.round(Number(field(line, 'size')) * 1000);
  place.n += n;
  if (n) place.pairs.add(field(line, 'culture') + '/' + field(line, 'religion'));
}
assert.equal(originals, 51529);
for (const line of clean(read(game, 'in_game/map_data/location_templates.txt')).split('\n')) {
  const key = line.trim().split(/[\s=]/, 1)[0];
  const ref = reference.get(key);
  if (local.has(key) && !ref.n) ref.pairs.add(field(line, 'culture') + '/' + field(line, 'religion'));
}

const sum = (obj, k, n) => obj[k] = (obj[k] || 0) + n;
const packed = s => Object.fromEntries(s.split(' | ').map(part => {
  const [k, v] = part.split('=');
  return [k, Number(v)];
}));
const seen = new Set(), groups = new Map();
// Location Painter écrit les blocs sur plusieurs lignes et omet les zéros finaux.
const lines = read(mod, 'main_menu/setup/2265/06_pops.txt').trimEnd()
  .replace(/^\tdefine_pop = \{\n([^{}]+)\t\}$/gm, (_, body) =>
    '    define_pop = { ' + body.trim().replace(/\s+/g,' ').replace(/size = (\d+\.)(\d{1,2})\b/, (_,n,f)=>'size = '+n+f.padEnd(3,'0')) + ' }')
  .split('\n');
assert(lines[0].startsWith('# Old War Blues | Population 2265'));
assert.equal(lines[1], 'locations = {');
assert.equal(lines.pop(), '}');
let count = 0;
for (let i = 2; i < lines.length; i++) {
  const id = lines[i].match(/^  (\S+) = \{$/)?.[1];
  assert(id && local.has(id) && !seen.has(id), 'Bloc absent, inconnu ou répété ligne ' + (i + 1));
  seen.add(id);
  const r = local.get(id), ref = reference.get(id);
  assert.equal(+r.vanilla_population_reference, ref.n, id);
  const types = {}, pairs = {}, unique = new Set();
  const races = {humans: 0, ghouls: 0, super_mutants: 0, robots: 0};
  let n = 0;
  while (lines[++i] !== '  }' && !((enclave.has(id) || cathedral.has(id)) && lines[i] === '}')) {
    const pop = /^    define_pop = \{ type = (\w+) size = (\d+)\.(\d{3}) culture = (\S+) religion = (\S+) \}$/.exec(lines[i]);
    assert(pop, id + ' ligne ' + (i + 1));
    const [, job, thousands, units, culture, religion] = pop;
    // Vérifier le rattachement au scénario et la référence géographique séparément.
    let referenceCulture = culture;
    if (enclave.has(id)) {
      assert.equal(culture, 'Enclave_culture', id);
      referenceCulture = id === 'tabuaeran' ? 'enana_culture' : 'kanaka_maoli_culture';
    }
    if (cathedral.has(id)) assert.equal(religion, 'OWB_Master', id);
    const size = +thousands * 1000 + +units;
    const pair = referenceCulture + '/' + (cathedral.has(id) ? 'pomo_shamanism' : religion);
    assert(size > 0 && jobs.includes(job) && ref.pairs.has(pair), lines[i]);
    assert(!unique.has(job + pair), id);
    unique.add(job + pair);
    if (job.endsWith('_sailors')) assert.equal(r.port_geographique, 'Oui', id);
    sum(types, job, size);
    sum(pairs, culture+'/'+religion, size);
    sum(races, job.startsWith('owb_robot_') ? 'robots' : job.startsWith('owb_ghoul_') ? 'ghouls' : job.startsWith('owb_mutant_') ? 'super_mutants' : 'humans', size);
    n += size;
    count++;
  }
  assert(n > 0 && n === +r.population_estimate_2265 && n === +r.population_initiale + +r.renfort_cible + races.robots, id);
  verifyShares(r);
  if (races.robots) {
    const living = n - races.robots;
    assert(living >= 150 && races.robots <= living * .018, id);
    assert(types.owb_robot_workers > 0 && !types.owb_robot_slaves, id);
    assert(r.fallout_basis.includes('Entretien supposé'), id);
  }
  assert(races.humans > n / 2, id);
  if (races.super_mutants) assert(['Amérique du Nord', 'Asie'].includes(r.continent) && check.has(id), id);
  for (const [k, v] of Object.entries(races)) assert.equal(+r[k], v, id);
  for (const job of jobs) assert.equal(+r[job], types[job] || 0, id);
  assert.deepEqual(types, packed(r.pop_type_breakdown), id);
  assert.deepEqual(pairs, packed(r.couples_et_effectifs), id);
  const expectedPairs = [...ref.pairs].map(pair=>{
    const [c,re]=pair.split('/');
    return (enclave.has(id)?'Enclave_culture':c)+'/'+(cathedral.has(id)?'OWB_Master':re);
  });
  assert.deepEqual(new Set(Object.keys(pairs)), new Set(expectedPairs), id);
  assert.equal(check.has(id), r.a_verifier === 'Oui', id);
  if (n < 100) assert(check.get(id)?.motif.includes('Camp'), id);
  if (check.has(id)) assert.equal(+check.get(id).population_estimate_2265, n, id);
  for (const key of ['Monde', r.continent, r.continent + '/' + r.region]) {
    const g = groups.get(key) || {};
    sum(g, 'localites', 1);
    sum(g, 'a_verifier', Number(check.has(id)));
    sum(g, 'population_reference_1337', ref.n);
    for (const k of ['population_initiale', 'renfort_cible', 'population_estimate_2265', ...jobs, ...Object.keys(races)])
      sum(g, k, +r[k]);
    groups.set(key, g);
  }
}
assert.equal(seen.size, local.size);
assert.deepEqual([...check.keys()].filter(k => !seen.has(k)).sort(), ['bul_toha','kaurareg','quasmigdo','the_outback']);
assert.equal(groups.size, 1 + 6 + 77);
const world = groups.get('Monde');
assert.equal(world.population_reference_1337, 393828489);
assert.equal(world.population_initiale, 32000000);
assert.equal(world.population_estimate_2265 - world.robots, 40000000);
assert.equal(world.ghouls, 1752204);
assert(world.robots > 0 && world.robots < 400000);
assert.equal(groups.get('Afrique').renfort_cible, 3800000);
assert.equal(groups.get('Amérique du Nord').renfort_cible, 4200000);
for (const r of totals) {
  const key = {Monde:'Monde', Continent:r.continent, Région:r.continent + '/' + r.region}[r.niveau];
  assert(groups.has(key), key);
  verifyShares(r);
  assert(groups.get(key).robots > 0, key);
  for (const [k, n] of Object.entries(groups.get(key))) assert.equal(n, +r[k], key + ' ' + k);
  groups.delete(key);
}
assert.equal(groups.size, 0);
console.log('Population validée sur disque —', seen.size, 'localités,', count, 'blocs,', world.population_estimate_2265, 'habitants.');
