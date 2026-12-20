# Instala el Open Source Starter Kit (0BSD) en un repositorio. Equivalente a install-starter-kit.sh.
# Nunca sobrescribe: los conflictos van a .opensource-kit/propuestas/ y .opensource-kit/CONFLICTOS.md.
# Uso: pwsh install-starter-kit.ps1 -Destino C:\ruta\repo [-Nombre "Mi app"] [-Descripcion "..."]
#        [-Contacto "..."] [-Titular "Nombre"] [-ReadmeLicencia] [-DryRun]
param(
  [Parameter(Mandatory=$true)][string]$Destino,
  [string]$Nombre, [string]$Descripcion = "Descripción del proyecto.",
  [string]$Contacto = "la pestaña Security → Report a vulnerability del repositorio",
  [string]$Titular, [switch]$ReadmeLicencia, [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
$Kit = Split-Path -Parent $PSScriptRoot
$Destino = (Resolve-Path $Destino).Path
if (-not $Nombre) { $Nombre = Split-Path -Leaf $Destino }
Set-Location $Destino
$Estado = '.opensource-kit'
$creados = @(); $iguales = @(); $conflictos = @()
$utf8 = New-Object System.Text.UTF8Encoding($false)
$tmp = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid()); New-Item -ItemType Directory $tmp | Out-Null

$tec = @(); $eco = @()
if (Test-Path package.json) { $tec += 'node'; $eco += 'npm' }
if (Test-Path pom.xml) { $tec += 'maven'; $eco += 'maven' }
if ((Test-Path build.gradle) -or (Test-Path build.gradle.kts)) { $tec += 'gradle'; $eco += 'gradle' }
if ((Test-Path requirements.txt) -or (Test-Path pyproject.toml)) { $tec += 'python'; $eco += 'pip' }
if (Test-Path project.godot) { $tec += 'godot' }
if (Test-Path Dockerfile) { $eco += 'docker' }
if (-not $tec) { $tec = @('web-estatica') }
Write-Host "Tecnología detectada: $($tec -join ' ')"

function Gen($origen, $rel) {
  $t = [IO.File]::ReadAllText($origen).Replace('{{NOMBRE}}', $Nombre).Replace('{{DESCRIPCION}}', $Descripcion).Replace('{{CONTACTO}}', $Contacto)
  $p = Join-Path $tmp $rel; New-Item -ItemType Directory -Force (Split-Path $p) | Out-Null
  [IO.File]::WriteAllText($p, $t, $utf8); return $p
}
function Poner($src, $dst) {
  if (-not (Test-Path $dst)) {
    if ($DryRun) { Write-Host "[dry-run] crear $dst" } else { New-Item -ItemType Directory -Force (Split-Path -Parent (Join-Path $Destino $dst)) | Out-Null; Copy-Item $src $dst }
    $script:creados += $dst
  } elseif ((Get-FileHash $src).Hash -eq (Get-FileHash $dst).Hash) { $script:iguales += $dst }
  else {
    $prop = Join-Path $Estado "propuestas/$dst"
    if (-not $DryRun) { New-Item -ItemType Directory -Force (Split-Path $prop) | Out-Null; Copy-Item $src $prop }
    $script:conflictos += $dst
  }
}

$otra = $null
foreach ($l in 'LICENSE','LICENSE.md','LICENSE.txt','COPYING') {
  if ((Test-Path $l) -and -not (Select-String -Path $l -SimpleMatch 'Permission to use, copy, modify, and/or distribute this software for any' -Quiet)) { $otra = $l }
}
$lic = Gen "$Kit/templates/LICENSE" 'LICENSE'
if ($Titular) { (Get-Content $lic) -replace '^Copyright \(c\) .*', "Copyright (c) $((Get-Date).Year) $Titular" | Set-Content $lic -Encoding utf8NoBOM }
if ($otra) { $conflictos += "$otra (licencia distinta de 0BSD: cambiarla requiere autorización)" } else { Poner $lic 'LICENSE' }
foreach ($f in 'README.md','CONTRIBUTING.md','SECURITY.md','CHANGELOG.md','THIRD-PARTY-NOTICES.md') { Poner (Gen "$Kit/templates/$f" $f) $f }
Poner "$Kit/CODE_OF_CONDUCT.md" 'CODE_OF_CONDUCT.md'
Poner "$Kit/github/PULL_REQUEST_TEMPLATE.md" '.github/PULL_REQUEST_TEMPLATE.md'
Get-ChildItem "$Kit/github/ISSUE_TEMPLATE" | ForEach-Object { Poner $_.FullName ".github/ISSUE_TEMPLATE/$($_.Name)" }
Get-ChildItem "$Kit/github/workflows" -Filter *.yml | ForEach-Object { Poner $_.FullName ".github/workflows/$($_.Name)" }
$dep = [IO.File]::ReadAllText("$Kit/github/dependabot.yml")
foreach ($e in $eco) { $dep += "  - package-ecosystem: $e`n    directory: /`n    schedule: {interval: weekly}`n" }
$dp = Join-Path $tmp 'dependabot.yml'; [IO.File]::WriteAllText($dp, $dep, $utf8); Poner $dp '.github/dependabot.yml'
Poner "$Kit/scripts/audit-project.sh" "$Estado/audit-project.sh"

if ((Test-Path README.md) -and ($creados -notcontains 'README.md') -and -not (Select-String README.md -Pattern '^#+ *(licen[cs]ia|license)' -Quiet)) {
  if ($ReadmeLicencia) {
    $plantilla = [IO.File]::ReadAllText("$Kit/templates/README.md")
    $sec = [regex]::Match($plantilla, '(?s)## Licencia.*?(?=## Contribuir)').Value.TrimEnd()
    if (-not $DryRun) { [IO.File]::AppendAllText((Join-Path $Destino 'README.md'), "`n$sec`n", $utf8) }
    Write-Host 'README.md: añadida la sección «Licencia» al final.'
  } else { $conflictos += 'README.md sin sección «Licencia» (vuelve a ejecutar con -ReadmeLicencia para añadirla al final)' }
}
if ($conflictos -and -not $DryRun) {
  New-Item -ItemType Directory -Force $Estado | Out-Null
  $txt = "# Conflictos con el Starter Kit`n`nArchivos que ya existían y no se han tocado. La versión del kit está en ``$Estado/propuestas/``.`nPropuesta: comparar y fusionar a mano lo que aporte (por ejemplo, añadir la sección que falte), sin borrar la configuración actual.`n`n" + (($conflictos | ForEach-Object { "- $_" }) -join "`n") + "`n"
  [IO.File]::WriteAllText((Join-Path $Destino "$Estado/CONFLICTOS.md"), $txt, $utf8)
}
Remove-Item -Recurse -Force $tmp
Write-Host "`nCreados ($($creados.Count)):"; $creados | ForEach-Object { "  $_" }
Write-Host "Ya iguales ($($iguales.Count))"; Write-Host "Conflictos ($($conflictos.Count)):"; $conflictos | ForEach-Object { "  $_" }
Write-Host "`nSiguiente: rellenar THIRD-PARTY-NOTICES.md y revisar la auditoría: pwsh audit-project.ps1 ."
