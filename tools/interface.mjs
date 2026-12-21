// Génération de l'habillage OWB à partir des définitions d'EU5 1.4.10.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const game=process.argv[2]||'D:/SteamLibrary/steamapps/common/Europa Universalis V/game';
const src=process.argv[3]||'D:/Utilisateurs/Utilisateur/Desktop/1Content/gfx/interface';
const read=f=>fs.readFileSync(path.join(game,f),'utf8').replace(/^\uFEFF/,'').replace(/\r/g,'');
const write=(f,s)=>{
  const dest=path.join(root,f);
  const bytes=typeof s==='string'?Buffer.from('\uFEFF'+s.trimEnd()+'\n'):s;
  if(fs.existsSync(dest)&&bytes.equals(fs.readFileSync(dest)))return;
  fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,bytes);
};
const ui='loading_screen/gfx/interface/owb/';
for(const f of ['event_news_bg','tiles/main/MainMenuBG','tiles/main/MainMenuBG2','tiles/main/MainMenuBG3','tiles/main/mainmenubox','tiles/tiled_bg','tiles/tiled_window']){
  const data=fs.readFileSync(path.join(src,f+'.dds'));
  assert.equal(data.toString('ascii',0,4),'DDS ');
  write(ui+path.basename(f)+'.dds',data);
}
function range(data,which,from=0){
  const at=data.indexOf(which,from);
  assert(at>=0,which);
  const start=data.indexOf('{',at);
  let depth=0;
  for(let i=start;i<data.length;i++){
    if(data[i]==='#'){i=data.indexOf('\n',i);if(i<0)break;continue}
    if(data[i]==='"'){i=data.indexOf('"',i+1);continue}
    if(data[i]==='{')depth++;
    if(data[i]==='}'&&!--depth)return [start,i];
  }
  throw Error(which);
}
function replace(data,which,body){
  const [begin,end]=range(data,which);
  return data.slice(0,begin+1)+'\n'+body.trimEnd()+'\n'+data.slice(end);
}
const box=(texture,border=12)=>'texture = "gfx/interface/owb/'+texture+'.dds"\n\t\t\tspriteType = corneredstretched\n\t\t\tspriteborder = { '+border+' '+border+' }';
const bg=(texture,border=12)=>'    background = {\n            '+box(texture,border)+'\n    }';
const concept=`        container = {
            parentanchor = top|hcenter
            widgetanchor = top|hcenter
            position = { 0 20 }
            visible = "[Not(StringIsEmpty(GetLoadingScreenConcept))]"
            background = { ${box('readout',10)} alpha = 0.94 }
            textbox = {
                using = text_multi_template
                margin = { 20 12 }
                max_width = 760
                autoresize = yes
                align = center|nobaseline
                multiline = yes
                raw_text = "#t [GetLoadingScreenConceptName]#!   [GetLoadingScreenConcept|w]"
            }
        }`;
const screen=`        size = { 100% 100% }
        background = { texture = "gfx/interface/colors/black.dds" }
        progressbar = {
            name = "owb_stand_by"
            size = { 100% 100% }
            parentanchor = center
            alwaystransparent = yes
            gfxtype = framedprogressbargfx
            texture = "gfx/interface/owb/stand_by.dds"
            frame_grid = { 16 28 }
            loopinterval = 30.06337
            max = 0
        }

        container = {
            parentanchor = bottom|hcenter
            widgetanchor = bottom|hcenter
            position = { 0 -66 }
            background = {
                ${box('readout',10)}
                alpha = 0.94
            }
            textbox = {
                using = text_single_template
                align = center|nobaseline
                margin = { 24 12 }
                max_width = 820
                multiline = yes
                autoresize = yes
                fontsize = 16
                fontcolor = { 0.91 0.93 0.80 1 }
                text = "[GetLoadingScreenLoadTip]"
            }
        }
        widget = {
            parentanchor = bottom|hcenter
            widgetanchor = bottom|hcenter
            position = { 0 -22 }
            size = { 62% 34 }
            background = { ${box('metal',10)} }
            textbox = {
                using = text_single_template
                size = { 100% 22 }
                align = center|nobaseline
                font = StandardGameFont
                fontsize = 14
                fontcolor = { 0.78 0.96 0.66 1 }
                text = "[GetLoadingScreenStatusText]"
            }
            progressbar = {
                parentanchor = bottom|hcenter
                widgetanchor = bottom|hcenter
                position = { 0 -6 }
                size = { 97% 5 }
                min = 0
                max = 1
                noprogresstexture = "gfx/interface/colors/black.dds"
                progresstexture = "gfx/interface/owb/phosphor.dds"
                value = "[GetLoadingScreenProgress]"
            }
        }`;
for(const custom of [false,true]){
  const file='loading_screen/gui/'+(custom?'custom_':'')+'loading_screen.gui';
  const gui=read(file),cancel=custom?'CancelJoinServer':'GameCancelLoadingAndGoToFrontEnd';
  const i=gui.lastIndexOf(custom?'button_regular = {':'button = {',gui.indexOf('['+cancel+']'));
  const [,end]=range(gui,'{',i);
  const button=gui.slice(i,end+1).replace('gfx/interface/colors/mid_blue.dds','gfx/interface/owb/metal.dds');
  write(file,replace(gui,'type '+(custom?'Custom':'')+'LoadingScreen = widget',screen+(custom?'\n'+concept:'')+`
        container = {
            parentanchor = top|right
            widgetanchor = top|right
            position = { -16 16 }
            visible = "[GameIsConnectingMultiplayer]"
            ${button}
        }`));
}
// Garder tous les événements Wwise hors de la catégorie des illustrations de chargement.
const bank='loading_screen/sound/banks/windows/sb_world_logic';
const silence=new Map();
for(const line of read(bank+'.txt').split('\n')){
  const a=line.split('\t');
  if(!a[5]?.startsWith('\\ev_illustrations_loadingscreens\\')||a[2]==='frontend_bg_1')continue;
  silence.set(+a[1],a[2]);
}
assert.equal(silence.size,15);
const source=fs.readFileSync(path.join(game,bank+'.bnk'));
assert.equal(source.readUInt32LE(8),172);
const u32=n=>{const x=Buffer.alloc(4);x.writeUInt32LE(n);return x};
const chunks=[];
for(let p=0;p<source.length;){
  const name=source.subarray(p,p+4),size=source.readUInt32LE(p+4);
  let body=source.subarray(p+8,p+8+size);
  if(name.toString()==='HIRC'){
    let off=4;const parts=[body.subarray(0,4)];
    for(let i=0;i<body.readUInt32LE(0);i++){
      const n=body.readUInt32LE(off+1),id=body.readUInt32LE(off+5);
      if(body[off]===4&&silence.has(id)){
        parts.push(Buffer.from([4]),u32(12),body.subarray(off+5,off+16),Buffer.from([0]));
        silence.delete(id);
      }else parts.push(body.subarray(off,off+n+5));
      off+=n+5;
    }
    assert.equal(off,body.length);
    body=Buffer.concat(parts);
  }
  chunks.push(name,u32(body.length),body);p+=8+size;
}
assert.equal(silence.size,0);
write(bank+'.bnk',Buffer.concat(chunks));

// Panneaux partagés. Conserver les emplacements de personnalisation des vues.
const shared='main_menu/gui/shared/';
let panels=read(shared+'backgrounds.gui');
function set(name,body){panels=replace(panels,'template '+name+' {',body)}
set('top_bar_bg',bg('metal',9)+'\n    background = { '+box('MainMenuBG3',5)+' alpha = 0.22 }');
set('bg_lateralview',bg('readout')+'\n'+bg('frame'));
set('bg_small_menu',bg('metal')+'\n'+bg('frame'));
set('bg_window_default_expandable_template','    '+box('readout',12));
set('bg_window_default_frame_template','    '+box('frame',12)+'\n    margin = { -3 -3 }');
set('bg_main_inner_alt_base','    background = { '+box('inner')+' block "bg_main_inner_alt_base_extra" {} }');
for(const k of ['bg_main_inner_alt','bg_secondary_inner_alt','bg_secondary_inner_notabs_alt','bg_main_inner_top_alt','bg_age_event_inner','bg_expedition_event_inner'])set(k,bg('inner'));
set('bg_main_inner_notabs_alt',bg('inner')+'\n    block "bg_main_inner_notabs_alt_graphical_culture_pattern" {}');
set('bg_panel_bar',bg('metal',8)+'\n    background = { block "bg_panel_bar_graphical_texture" { texture = "gfx/interface/owb/MainMenuBG3.dds" } alpha = 0.12 }');
set('bg_age_event_title',`    background = {
        block "bg_event_title_texture" { ${box('metal',10)} }
        block "bg_event_title_color" {}
        block "bg_event_title_texture_overlay" {}
    }
    block "bg_event_title_line_top" {}`);
set('bg_age_event_frame',`    background = {
        using = bg_tile_shadow_squared_texture
        block "bg_age_event_shadow_margin" { margin = { 7 5 } }
    }
    background = { ${box('frame')} block "bg_age_event_frame_margin" { margin = { 2 2 } } }`);
write(shared+'backgrounds.gui',panels);
const left='in_game/gui/panels/left_panel/left_panel.gui';
let stats=read(left);
assert(stats.startsWith('template player_stat_bg {\n\tbackground ='));
stats=replace(stats,'background =',
    '        '+box('tiled_bg',9)+'\n        margin = { 2 3 }\n        alpha = 0.88');
stats=stats.replace(/texture = "\[GetGraphicalCultureTexture\('top_bar_(left|right)_divider'\)\]"/g,
    'texture = "gfx/interface/owb/metal.dds"');
write(left,stats);
let buttons=read(shared+'main_menu_buttons.gui');
buttons=replace(buttons,'template button_main_tab_texture {',
  '    texture = "gfx/interface/buttons/button_regular.dds"\n    spriteType = corneredstretched\n    spriteborder = { 14 14 }\n    frame_grid = { 4 1 }\n    texture_density = 2');
buttons=replace(buttons,'type button_main_tab_alt = button_main_tab_alt_base {',
  '        size = { -1 40 }\n        uphoverframe = 2\n        uppressedframe = 3\n        downframe = 2\n        downhoverframe = 2\n        downpressedframe = 3\n        disableframe = 4');
for(const name of ['header_button_texture','pressed_button_texture','pressed_button_texture_light']){
  buttons=replace(buttons,'template '+name+' {','    using = '+(name==='header_button_texture'?'button_regular_texture':'button_regular_green_texture'));
}
write(shared+'main_menu_buttons.gui',buttons);
let tooltip=read('loading_screen/gui/tooltip.gui');
tooltip=replace(tooltip,'template bg_tooltip {',`    alwaystransparent = no
    filter_mouse = all
    background = {
        ${box('readout',9)}
        block "bg_tooltip_alpha" { alpha = 0.98 }
    }
    background = {
        visible = "[PdxGuiWidget.IsTooltipLocked]"
        ${box('frame',9)}
        block "tooltip_bg_color" { tintcolor = "[ExtraTooltipInfo.GetTintColor]" }
    }`);
write('loading_screen/gui/tooltip.gui',tooltip);
let formats=read('loading_screen/gui/textformatting.gui');
for(const [id,rgb] of Object.entries({color_yellow:'1.0,0.79,0.39',color_white:'0.92,0.94,0.83',color_gold:'0.86,0.67,0.38',color_yellow_dark:'0.88,0.69,0.36'})){
  const re=new RegExp('(name = '+id+'\\s+)(?:#[^\\n]*\\n\\s*)?(format = "color:\\{)[^}]+');
  assert(re.test(formats),id);formats=formats.replace(re,'$1$2 '+rgb+' ');
}
write('loading_screen/gui/textformatting.gui',formats);
let defaults=read('loading_screen/gui/shared/defaults.gui');
defaults=replace(defaults,'template button_common_textobj_font {','    using = text_single_template\n    using = Font_Type_Standard');
write('loading_screen/gui/shared/defaults.gui',defaults);
let frontend=read(shared+'frontend_templates.gui');
frontend=replace(frontend,'template FrontEndBackgroundTexture {','    texture = "gfx/interface/owb/relay.dds"');
frontend=replace(frontend,'template FrontEndGameTitle {',`    widget = {
        size = { 300 192 }
        parentanchor = hcenter|vcenter
        widgetanchor = hcenter|vcenter
        background = { ${box('tiled_bg',16)} }
        textbox = {
            position = { 0 23 }
            size = { 100% 20 }
            using = text_single_template
            font = StandardGameFont
            fontsize = 14
            fontcolor = { 0.66 0.84 0.49 1 }
            align = center|nobaseline
            raw_text = "ROBCO   /   01.01.2265"
        }
        textbox = {
            position = { 0 47 }
            size = { 100% 45 }
            using = text_single_template
            font = HeadersFont
            fontsize = 38
            fontcolor = { 0.98 0.83 0.52 1 }
            align = center|nobaseline
            raw_text = "OLD WAR"
        }
        textbox = {
            position = { 0 84 }
            size = { 100% 62 }
            using = text_single_template
            font = HeadersFont
            fontsize = 52
            fontcolor = { 0.98 0.83 0.52 1 }
            align = center|nobaseline
            raw_text = "BLUES"
        }
        icon = {
            size = { 234 35 }
            position = { 0 -12 }
            parentanchor = hcenter|bottom
            widgetanchor = hcenter|bottom
            texture = "gfx/interface/owb/mainmenubox.dds"
        }
    }`);
const start=frontend.indexOf('widget = { #maybe',frontend.indexOf('type FrontEndMenu = widget'));
const end=frontend.indexOf('vbox = {\n\t\t\tmargin = { 30 45 }',start);
assert(start>0&&end>start);
frontend=frontend.slice(0,start)+`widget = {
            size = { 100% 100% }
            alwaystransparent = yes
            background = {
                texture = "gfx/interface/owb/MainMenuBG.dds"
                spriteType = corneredstretched
                spriteborder = { 10 92 }
            }
            background = {
                ${box('MainMenuBG3',8)}
                alpha = 0.42
            }
            background = { ${box('frame',12)} }
        }
        `+frontend.slice(end);
frontend=frontend.replace('size = {-1 250}','size = {-1 205}');
write(shared+'frontend_templates.gui',frontend);
// Sélection d'une sauvegarde.
const single='main_menu/gui/frontend_loadview.gui';
let solo=read(single);
if(solo.includes('FrontEndMenu = {')){
  frontend=frontend.replace('texture = "gfx/interface/owb/MainMenuBG.dds"','block "owb_menu_surface" { texture = "gfx/interface/owb/MainMenuBG.dds" }');
  solo=solo.replace('FrontEndMenu = {','FrontEndMenu = {\n        blockoverride "owb_menu_surface" { texture = "gfx/interface/owb/MainMenuBG2.dds" }');
  write(single,solo);write(shared+'frontend_templates.gui',frontend);
}
// Actualités. Récupérer la vignette du jeu avec ses deux branches et les portraits.
const ev='in_game/gui/eventwindow.gui';
let events=read(ev);
const first=events.indexOf('name = "event_window"');
const pos=events.lastIndexOf('widget = {',events.indexOf('tooltip = "[EventWindow.GetDebugInfo]"',first));
const [,picEnd]=range(events,'{',pos);
const illustration=events.slice(pos,picEnd+1).replaceAll('540 220','488 188').replaceAll('250 220','238 188')
  .replace('widget = {','widget = {\n                    position = { 72 111 }')
  .replace('using = bg_expeditions_illustration_frame','# Cadre imprimé sur la feuille');
assert(illustration.includes('GetUniqueImage')&&illustration.includes('GenerateSceneDesc'));
const news=`
# Utiliser event_window_type = owb_news_window pour publier une actualité.
window = {
    name = "owb_news_window"
    parentanchor = center
    widgetanchor = center
    layer = top
    movable = yes
    using = Animation_Show_Hide_UI
    visible = "[ShouldShowMessages]"
    using = snd_UI_eventGeneric
    size = { 644 724 }
    background = {
        texture = "gfx/interface/owb/event_news_bg.dds"
        spriteType = stretched
    }
    ${illustration}
    scrollarea = {
        position = { 53 310 }
        size = { 537 282 }
        scrollbarpolicy_horizontal = always_off
        scrollbar_vertical = { using = Scrollbar_Vertical }
        scrollwidget = {
            vbox = {
                set_parent_dimension_to_minimum = height
                spacing = 9
                margin = { 5 3 }
                text_multi = {
                    name = "owb_headline"
                    minimumsize = { 505 -1 }
                    maximumsize = { 505 -1 }
                    autoresize = yes
                    font = HeadersFont
                    fontsize = 25
                    align = center|nobaseline
                    default_format = "#black"
                    text = "[EventWindow.GetTitle]"
                    tooltip = "[EventWindow.GetDebugInfo]"
                }
                text_multi = {
                    name = "description"
                    minimumsize = { 505 -1 }
                    maximumsize = { 505 -1 }
                    autoresize = yes
                    fontsize = 16
                    default_format = "#black"
                    text = "[EventWindow.GetDescription]"
                }
                text_multi = {
                    name = "Historical_Info"
                    visible = "[Not(StringIsEmpty(EventWindow.GetHistoricalInfo))]"
                    minimumsize = { 505 -1 }
                    maximumsize = { 505 -1 }
                    autoresize = yes
                    font = FlavorFont
                    fontsize = 14
                    default_format = "#black"
                    text = "[EventWindow.GetHistoricalInfo]"
                }
            }
        }
    }
    scrollarea = {
        position = { 61 615 }
        size = { 536 84 }
        scrollbarpolicy_horizontal = always_off
        scrollbar_vertical = { using = Scrollbar_Vertical }
        scrollwidget = {
            fixedgridbox = {
                name = "option_grid"
                addcolumn = 514
                addrow = 42
                datamodel = "[EventWindow.GetOptions]"
                item = { using = event_option_entry }
            }
        }
    }
}
`;
events=events.slice(0,events.indexOf('window = {\n\tname = "expeditions_event_window"'))+news+'\n'+events.slice(events.indexOf('window = {\n\tname = "expeditions_event_window"'));
write(ev,events);
console.log('Interface, journal et chargements générés.');
