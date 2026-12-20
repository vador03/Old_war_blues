# Lancer uniquement la copie de test. Le profil de jeu normal reste intact.
[CmdletBinding()]
param(
    [string] $Repertoire = 'E:\',
    [string] $Binaries = 'D:\SteamLibrary\steamapps\common\Europa Universalis V\binaries',
    [ValidateRange(1,60)][int] $Minutes = 12
)
$ErrorActionPreference = 'Stop'
$executable = Join-Path $Binaries 'eu5.exe'
$outil = Join-Path $PSScriptRoot 'essai-reserves.mjs'
if (!(Test-Path -LiteralPath $executable -PathType Leaf)) { throw 'Exécutable EU5 introuvable.' }
if (Get-Process -Name eu5 -ErrorAction SilentlyContinue) { throw 'EU5 fonctionne déjà. Aucune autre instance ne sera lancée.' }
$profil = node $outil $Repertoire --startup
if ($LASTEXITCODE -ne 0 -or !$profil -or $profil -notmatch 'OWB-QA-[a-zA-Z0-9]{6}$') { throw 'Échec de la création du profil.' }
$audio = (Get-Content -LiteralPath (Join-Path $profil 'pdx_settings.json') -Raw | ConvertFrom-Json).Audio
if ($audio.'volume.bus:/' -ne 0 -or ($audio.PSObject.Properties | Where-Object { $_.Name -like 'volume.*' -and $_.Value -ne 0 })) {
    throw 'Volumes non nuls. Test annulé avant ouverture du jeu.'
}
Write-Output "Profil de test silencieux $profil"
$journal = Join-Path $profil 'logs\error.log'
$options = @('-debug','-userdir',('"' + $profil + '"'),'-nographics','-nosound','-noaudio','-windowed')
$jeu = Start-Process -FilePath $executable -WorkingDirectory $Binaries -WindowStyle Hidden -ArgumentList $options -PassThru
try {
    $limite = (Get-Date).AddMinutes($Minutes)
    while (!$jeu.HasExited -and (Get-Date) -lt $limite) {
        Start-Sleep -Seconds 4
        if (!(Test-Path -LiteralPath $journal)) { continue }
        $resultats = Select-String -LiteralPath $journal -Pattern 'OWB_QA (PASS|FAIL|BLOCKED) owb_'
        if (@($resultats).Count -ge 8) { break }
    }
} finally {
    # L'objet Process représente seulement le processus démarré par ce script.
    if (!$jeu.HasExited) { $jeu.Kill(); $jeu.WaitForExit() }
}
if (!(Test-Path -LiteralPath $journal)) { throw 'Aucun journal produit par EU5.' }
node $outil --check $profil
if ($LASTEXITCODE -ne 0) { throw 'Test incomplet ou échec. Consulter le journal du profil temporaire.' }
