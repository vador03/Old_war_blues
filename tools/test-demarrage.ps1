# Test du mod réel dans un profil temporaire. Aucun changement de profil utilisateur.
[CmdletBinding()]
param([string] $Binaries = 'D:\SteamLibrary\steamapps\common\Europa Universalis V\binaries', [switch]$Trace)
$ErrorActionPreference = 'Stop'
if (Get-Process -Name eu5 -ErrorAction SilentlyContinue) { throw 'EU5 est déjà ouvert.' }
$mod = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path.Replace('\','/') + '/'
$profil = Join-Path ([IO.Path]::GetPathRoot($PSScriptRoot)) ('OWB-start-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $profil | Out-Null
Write-Output $profil
$playset = @{ file_version='1.0.0'; playsets=@(@{
    name='OWB'; isActive=$true; isAutomaticallySorted=$false
    orderedListMods=@(@{path=$mod; isEnabled=$true})
    DLC=@('d000_shared','d015_ancient_monuments_pack','d017_sacred_sites_pack','d008_fate_of_the_phoenix','d009_across_the_pillars' |
        ForEach-Object { @{paradoxAppId=$_; isEnabled=$true} })
}) }
if ($Trace) {
    $probe = Join-Path $profil 'mod\OWB_Test'
    New-Item -ItemType Directory -Path "$probe\.metadata","$probe\in_game\common\on_action" -Force | Out-Null
    [IO.File]::WriteAllText("$probe\.metadata\metadata.json",'{"name":"OWB Startup Trace","id":"owb_trace","version":"1","supported_game_version":"1.4.*","short_description":"Temporary startup test","tags":["Utilities"],"relationships":[],"game_custom_data":{}}')
    $action = @'
on_game_start = { on_actions = { owb_diagnostic_start } }
owb_diagnostic_start = {
    effect = {
        if = {
            limit = { current_year = 2265 }
            error_log = "OWB_START_2265_OK"
        }
        else = { error_log = "OWB_START_DATE_ERROR" }
    }
}
'@
    [IO.File]::WriteAllText("$probe\in_game\common\on_action\zzz_owb_trace.txt",$action,[Text.UTF8Encoding]::new($true))
    $playset.playsets[0].orderedListMods += @{path=$probe.Replace('\','/')+'/'; isEnabled=$true}
}
$audio = @{'volume.bus:/'=0}
foreach ($key in 'MUSIC','UI','UI_CLOCK','SFX','AMBIENT_MAP','ARMIES','AMBIENT_MAP_BACKGROUND','AMBIENT_OBJECTS','AMBIENT_PANEL','MUSIC_DENSITY') {
    $audio["volume.vca:/$key"]=0
}
$settings = @{Audio=$audio; System=@{language='l_french'}
    Game=@{first_time_playing=$false;skip_welcome_new_game=$true}
    Graphics=@{resolution='1280x720';texture_quality='low';texture_streaming=$true;quality='low'}}
[IO.File]::WriteAllText("$profil\playsets.json",($playset | ConvertTo-Json -Depth 9))
[IO.File]::WriteAllText("$profil\pdx_settings.json",($settings | ConvertTo-Json -Depth 5))
# Le mode -nographics se bloque avant la génération. Utiliser un bureau distinct
# jamais affiché, sans basculer le bureau actif ni changer le volume de Windows.
Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
public static class OWBStartup {
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
    struct Startup {
        public int size;
        public string reserved,desktop,title;
        public int x,y,w,h,cols,rows,attributes,flags;
        public short show,extra;
        public IntPtr bytes,input,output,error;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Info { public IntPtr process,thread; public int pid,tid; }
    [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
    static extern IntPtr CreateDesktop(string name,IntPtr device,IntPtr mode,int flags,int access,IntPtr security);
    [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr desktop);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
    static extern bool CreateProcess(string file,StringBuilder args,IntPtr pa,IntPtr ta,bool inherit,
        int flags,IntPtr env,string cwd,ref Startup si,out Info pi);
    static IntPtr desk;
    public static void Release() { if (desk!=IntPtr.Zero) CloseDesktop(desk); }
    public static Process Run(string directory,string profile,bool trace) {
        string name="OWBTest"+Guid.NewGuid().ToString("N");
        desk=CreateDesktop(name,IntPtr.Zero,IntPtr.Zero,0,0x1FF,IntPtr.Zero);
        if(desk==IntPtr.Zero) throw new System.ComponentModel.Win32Exception();
        try {
            string file=System.IO.Path.Combine(directory,"eu5.exe");
            var args=new StringBuilder("\""+file+"\" -debug -userdir \""+profile+"\" -windowed -nosound -noaudio -nocrashreporter"+(trace?" -nographics":""));
            var si=new Startup{size=Marshal.SizeOf(typeof(Startup)),desktop=name,flags=1,show=0};
            Info pi;
            if(!CreateProcess(file,args,IntPtr.Zero,IntPtr.Zero,false,0,IntPtr.Zero,directory,ref si,out pi))
                throw new System.ComponentModel.Win32Exception();
            try { return Process.GetProcessById(pi.pid); }
            finally { CloseHandle(pi.thread); CloseHandle(pi.process); }
        } catch { Release(); throw; }
    }
}
'@
$eu = [OWBStartup]::Run($Binaries,$profil,$Trace.IsPresent)
try {
    $fin = (Get-Date).AddMinutes($(if ($Trace) { 6 } else { 16 }))
    $transition = $null
    while ((Get-Date) -lt $fin) {
        Start-Sleep -Seconds 4
        if ($eu.HasExited) { throw "EU5 a quitté le test ($($eu.ExitCode))" }
        if (!(Test-Path "$profil\logs\debug.log")) { continue }
        $debug = Get-Content "$profil\logs\debug.log" -Raw
        if ($debug -match 'Invalid Element Index|Failed to read key reference: (USA_group|Supermutant_group|english:)|Failed to assign default gfx culture .*Enclave_culture') {
            throw 'Référence incorrecte pendant la création du monde.'
        }
        if ($debug -match 'OWB_START_DATE_ERROR') { throw 'Date de départ inattendue.' }
        if (!$transition -and (($Trace -and $debug -match 'OWB_START_2265_OK') -or (!$Trace -and $debug -match 'Commit MainMenu->Game took'))) {
            if (!$debug.Contains($mod+'in_game')) { throw 'Mod absent.' }
            $transition = Get-Date
            Write-Output 'Transition vers la partie terminée.'
        }
        if ($transition -and (Get-Date) -gt $transition.AddSeconds(65)) {
            Write-Output 'EU5 actif 65 secondes après la transition.'
            return
        }
    }
    throw 'Délai dépassé.'
} finally {
    if (!$eu.HasExited) { $eu.Kill(); $eu.WaitForExit() }
    [OWBStartup]::Release()
}
