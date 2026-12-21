# Une instance EU5 = position XYZ, quaternion XYZW, echelle XYZ.
[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory)][ValidatePattern('^owb_[a-z0-9_]+$')][string]$Id,
    [Parameter(Mandatory)][single]$X,
    [Parameter(Mandatory)][single]$Z,
    [single]$Y = 0,
    [single]$Angle = 0,
    [single]$Scale = 1
)
$ErrorActionPreference = 'Stop'
foreach ($value in @($X, $Y, $Z, $Scale, $Angle)) {
    if ([single]::IsInfinity($value) -or [single]::IsNaN($value)) { throw 'Valeur non finie.' }
}
if ($Scale -le 0 -or $X -lt 0 -or $Z -lt 0) { throw 'Verifier X, Z et la taille.' }
$Id = $Id.ToLowerInvariant()
$directory = Join-Path (Split-Path -Parent $PSScriptRoot) 'in_game\gfx\map\map_objects'
$objects = Get-Content -LiteralPath (Join-Path $directory 'owb_map_objects.txt') -Raw
if ($objects -cnotmatch ('(?m)^\s*name\s*=\s*"' + [regex]::Escape($Id) + '"')) {
    throw "Objet inconnu $Id"
}
$target = Join-Path $directory ($Id + '.bin')
$half = $Angle * [math]::PI / 360.0
[single[]]$transform = @($X, $Y, $Z, 0, [math]::Sin($half), 0, [math]::Cos($half), $Scale, $Scale, $Scale)
if ($PSCmdlet.ShouldProcess($target, "Ajouter $Id (X=$X Y=$Y Z=$Z)")) {
    $stream = [IO.File]::Open($target, 'OpenOrCreate', 'ReadWrite', 'None')
    try {
        $size = $stream.Length
        if ($size % 40) { throw 'Format inattendu. Fichier conserve sans modification.' }
        $stream.Position = $size
        $bytes = New-Object byte[] 40
        [Buffer]::BlockCopy($transform, 0, $bytes, 0, 40)
        try {
            $stream.Write($bytes, 0, 40)
            $stream.Flush()
        } catch {
            $stream.SetLength($size)
            throw
        }
        Write-Output "$Id ajoute. Nombre de placements = $($stream.Length / 40)"
    } finally { $stream.Dispose() }
}
