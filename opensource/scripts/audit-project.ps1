# Auditoría legal y técnica de un repositorio (Open Source Starter Kit, 0BSD).
# Equivalente nativo de audit-project.sh para Windows/PowerShell 7.
# Uso: pwsh audit-project.ps1 [carpeta] [-SpdxJson licenses.json] > informe-auditoria.md
# Sale con código 2 si hay problemas CRÍTICOS. Solo lee: no modifica nada ni envía datos.
param([string]$Carpeta = '.', [string]$SpdxJson = $env:SPDX_JSON)
Set-Location $Carpeta
$nombre = Split-Path -Leaf (Get-Location)
$lista = if (git rev-parse --is-inside-work-tree 2>$null) { git ls-files -co --exclude-standard } else {
  Get-ChildItem -Recurse -File | Where-Object FullName -notmatch '[\\/](\.git|node_modules)[\\/]' | ForEach-Object { (Resolve-Path -Relative $_.FullName) -replace '^\.[\\/]', '' -replace '\\', '/' } }
$lista = @($lista | Where-Object { $_ -notmatch '^(\.opensource-kit/|informe-auditoria\.md$)|(^|/)(opensource/scripts/|audit-project\.(sh|ps1)$)' })
$C = @(); $A = @(); $M = @(); $B = @()
function Hay($re) { $lista | Where-Object { $_ -match $re } }
function ConTexto($re, [switch]$Mayus) { $lista | Where-Object { (Test-Path $_ -PathType Leaf) -and (Select-String -Path $_ -Pattern $re -Quiet -CaseSensitive:$Mayus -ErrorAction SilentlyContinue) } }

$tec = @()
if (Test-Path package.json) { $tec += 'Node/JavaScript' }; if (Test-Path tsconfig.json) { $tec += 'TypeScript' }; if (Test-Path angular.json) { $tec += 'Angular' }
if ((Test-Path pom.xml) -or (Test-Path build.gradle) -or (Test-Path build.gradle.kts)) { $tec += 'Java/JVM' }
if ((Test-Path pyproject.toml) -or (Test-Path requirements.txt)) { $tec += 'Python' }; if (Test-Path project.godot) { $tec += 'Godot/GDScript' }
if (Hay '\.html$') { $tec += 'Web (HTML/CSS/JS)' }; if ((Test-Path manifest.webmanifest) -or (Test-Path manifest.json)) { $tec += 'PWA' }
if (-not $tec) { $tec = @('Desconocida') }

$lf = @('LICENSE','LICENSE.md','LICENSE.txt','COPYING') | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $lf) { $C += 'No hay archivo LICENSE: sin licencia nadie puede usar el código legalmente. Instalar el kit (0BSD).'; $lic = 'ninguna' }
elseif ((Select-String -Path $lf -SimpleMatch -Pattern 'Permission to use, copy, modify, and/or distribute this software for any' -Quiet) -and -not (Select-String -Path $lf -SimpleMatch -Pattern 'above copyright notice' -Quiet)) { $lic = '0BSD' }
else { $lic = 'otra'; $A += "LICENSE ($lf) no es 0BSD: cambiar una licencia existente requiere autorización del titular y de quienes contribuyeron." }

$terceros = @(Hay '(^|/)(lib|libs|vendor|third[_-]?party|node_modules)/|\.min\.(js|css)$' | Where-Object { $_ -notmatch '(?i)(licen[cs]|leeme|readme|copying|\.txt$)' })
foreach ($f in $terceros) {
  $d = Split-Path $f; $lics = @(Get-ChildItem $d -File | Where-Object Name -match '(?i)licen|copying|leeme')
  $textos = @($f) + ($lics | ForEach-Object FullName)
  if (Select-String -Path $textos -Pattern 'GNU (LESSER|LIBRARY) GENERAL PUBLIC|LGPL' -Quiet) { $A += "Código de terceros con licencia copyleft (LGPL) en ``$f``: NO se puede relicenciar a 0BSD. Mantener su licencia, el aviso y la posibilidad de sustituirlo; declararlo en THIRD-PARTY-NOTICES." }
  elseif (Select-String -Path $f -Pattern '\bGPL\b|GNU GENERAL PUBLIC|AGPL' -Quiet) { $C += "Código GPL/AGPL incrustado en ``$f``: incompatible con la política 0BSD." }
  elseif ($lics) { $M += "Código de terceros ``$f`` con licencia propia ($($lics.Name -join ' ')): conservar su aviso; no pasa a 0BSD." }
  else { $A += "Código de terceros ``$f`` sin licencia identificada junto a él: identificar origen y licencia." }
}
foreach ($man in 'package.json','pom.xml','build.gradle','build.gradle.kts','requirements.txt','pyproject.toml','go.mod','Cargo.toml','composer.json') {
  if (Test-Path $man) { $M += "Dependencias declaradas en ``$man``: revisar sus licencias con el SBOM (Syft) y, si son muchas, con ORT." } }

$fuentes = @(Hay '\.(woff2?|ttf|otf)$'); $img = @(Hay '\.(png|jpe?g|gif|svg|webp|ico)$'); $vid = @(Hay '\.(mp4|mov)$')
$audio = @(Hay '\.(mp3|wav|ogg|m4a|flac|webm|opus)$').Count + @(Hay '(^|/)(voz|voces|voices|audio|sonidos|sounds|samples)/' | Where-Object { $_ -notmatch '\.(mp3|wav|ogg|m4a|flac|webm|opus|js|css|md|txt)$' }).Count + @(ConTexto 'data:audio|μ-law' | Where-Object { $_ -match '\.(js|ts|json)$' }).Count
if ($fuentes) {
  $sin = $fuentes | ForEach-Object { Split-Path $_ } | Sort-Object -Unique | Where-Object { -not (Get-ChildItem $_ -File | Where-Object Name -match '(?i)ofl|licen') }
  if ($sin) { $A += "Tipografías sin licencia al lado en: $($sin -join ' ')." } else { $B += "$($fuentes.Count) archivos de tipografía con su licencia (OFL) al lado: declararlas en THIRD-PARTY-NOTICES." } }
if ($audio) { $M += "$audio archivos de audio: acreditar procedencia y licencia de cada grupo (grabación propia, CC0, voz sintética…). Las voces de servicios TTS dependen de los términos del servicio." }
if ($vid) { $M += "$($vid.Count) vídeos: acreditar procedencia." }
if ($img) { $B += "$($img.Count) imágenes: confirmar que son propias o tienen licencia compatible (iconos, capturas)." }

$gl = 'patrones internos (Gitleaks no instalado; en CI sí se ejecuta)'
if (Get-Command gitleaks -ErrorAction SilentlyContinue) { $gl = 'Gitleaks'; gitleaks dir . --redact --no-banner --exit-code 1 *> $null; if ($LASTEXITCODE -ne 0) { $C += 'Gitleaks ha encontrado posibles secretos (ver su salida, valores ocultos).' } }
foreach ($f in ConTexto '-----BEGIN ([A-Z]+ )?PRIVATE KEY-----|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{36}|sk_live_[0-9a-zA-Z]{20,}|xox[baprs]-[0-9A-Za-z-]{10,}|AIza[0-9A-Za-z_-]{35}' -Mayus) { $C += "Posible clave privada o token en ``$f``." }
foreach ($f in ConTexto 'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}' -Mayus) {
  $pl = Select-String -Path $f -Pattern 'eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})' -AllMatches -CaseSensitive | ForEach-Object { $_.Matches } | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique
  foreach ($p in $pl) {
    $s = $p.Replace('-', '+').Replace('_', '/'); while ($s.Length % 4) { $s += '=' }
    $rol = try { ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($s)) | ConvertFrom-Json).role } catch { $null }
    switch ($rol) {
      'service_role' { $C += "Clave ``service_role`` de Supabase en ``$f``: da acceso total. Revocarla y quitarla del historial (con autorización)." }
      'anon' { $B += "Clave ``anon`` de Supabase en ``$f``: es pública por diseño; la seguridad depende de las políticas RLS del servidor (revisarlas)." }
      default { $M += "Token JWT en ``$f`` (rol: $(if ($rol) { $rol } else { 'desconocido' })): comprobar que no es secreto." }
    } } }
foreach ($f in Hay '(^|/)\.env(\.|$)|\.pem$|\.p12$|\.keystore$|id_rsa') { $C += "Archivo sensible versionado: ``$f``." }

$em = ConTexto '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}' | ForEach-Object { Select-String -Path $_ -Pattern '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}' -AllMatches | ForEach-Object { $_.Matches.Value } } |
  Where-Object { $_ -notmatch '(?i)noreply|example\.|\.(png|jpg|svg|js)$|@[0-9]+x\.' } | ForEach-Object { $_ -replace '^(.)[^@]*@', '$1***@' } | Sort-Object -Unique
if ($em) { $M += "Direcciones de correo en el código: $($em -join ' ') — confirmar que son públicas con permiso de su titular." }
$datos = @(Hay '\.(csv|sql|xlsx|db|sqlite)$'); if ($datos) { $M += "Archivos de datos (csv/sql/db): comprobar que no contienen datos personales reales: $(($datos | Select-Object -First 5) -join ' ')" }
if (ConTexto 'fonts\.googleapis\.com') { $M += 'Carga tipografías desde Google Fonts: envía la IP de cada visitante a Google (RGPD). Servirlas desde el propio sitio.' }
$serv = @(); $mapa = [ordered]@{ 'supabase\.co'='Supabase'; 'googleapis\.com|gstatic\.com'='Google APIs/Fonts'; 'translate\.google|translate_tts'='Google Translate TTS'; 'firebase'='Firebase'; 'speech\.microsoft|cognitiveservices|azure'='Microsoft Azure'; 'api\.openai|anthropic\.com'='API de IA'; 'stripe\.com'='Stripe'; 'youtube\.com|ytimg'='YouTube'; 'freesound\.org'='Freesound' }
foreach ($k in $mapa.Keys) { if (ConTexto $k | Select-Object -First 1) { $serv += $mapa[$k] } }
if ($serv) { $M += "Servicios externos referenciados: $($serv -join ', '). Sus términos siguen aplicando a quien reutilice el proyecto (cuentas, cuotas, uso comercial); el fork debe usar sus propias claves." }
$ia = 0; if (git rev-parse --is-inside-work-tree 2>$null) { $ia = @(git log --format='%b%n%an' | Select-String -Pattern 'claude|copilot|chatgpt|openai|cursor|gemini').Count }
if ($ia) { $M += "Hay $ia indicios de commits asistidos por IA. El titular debe revisar y asumir ese código; no se presume que sea relicenciable si reproduce código ajeno (buscar fragmentos largos idénticos a proyectos conocidos)." }
else { $B += 'Si se usó IA sin dejar rastro en los commits, declararlo en THIRD-PARTY-NOTICES (tipo IA) tras revisarlo.' }

$ids = ConTexto 'SPDX-License-Identifier:' | ForEach-Object { Select-String -Path $_ -Pattern 'SPDX-License-Identifier: *([A-Za-z0-9.+()-]+)' -AllMatches | ForEach-Object { $_.Matches } | ForEach-Object { $_.Groups[1].Value } } | Sort-Object -Unique
if ($ids) {
  $spdxr = "encontrados: $($ids -join ' ')"
  if ($SpdxJson -and (Test-Path $SpdxJson)) {
    $j = Get-Content $SpdxJson -Raw | ConvertFrom-Json; $validos = @($j.licenses.licenseId)
    foreach ($id in $ids) { foreach ($p in ($id -replace '[()]', ' ' -split ' (?:AND|OR|WITH) | ' | Where-Object { $_ })) { if ($validos -notcontains $p) { $M += "Identificador SPDX no válido: ``$p``." } } }
  } else { $spdxr += ' (sin validar: falta SpdxJson)' }
} else { $spdxr = 'ninguno (opcional; LICENSE en la raíz basta)' }
foreach ($d in 'README.md','CONTRIBUTING.md','SECURITY.md','CHANGELOG.md') { if (-not (Test-Path $d)) { $B += "Falta ``$d`` (lo crea install-starter-kit)." } }
if (-not ((Test-Path THIRD-PARTY-NOTICES.md) -or (Test-Path NOTICE))) {
  if ($terceros -or $fuentes -or $audio -or $serv) { $A += 'Falta THIRD-PARTY-NOTICES.md y hay componentes de terceros: crearlo antes de publicar.' } else { $B += 'Falta THIRD-PARTY-NOTICES.md.' } }
if (-not (Test-Path .github/workflows/security.yml)) { $B += 'Sin workflow de seguridad del kit (.github/workflows/security.yml).' }

"# Informe de auditoría: $nombre`n"
"Generado por el Open Source Starter Kit el $((Get-Date).ToUniversalTime().ToString('yyyy-MM-dd')). Revisión automática: no sustituye a la revisión humana.`n"
"| Dato | Valor |`n|---|---|"
"| Tecnología | $($tec -join ' ') |"; "| Licencia | $lic |"; "| Archivos versionados | $($lista.Count) |"; "| Código de terceros | $($terceros.Count) archivos |"
"| Multimedia | $($img.Count) imágenes, $audio audios, $($vid.Count) vídeos, $($fuentes.Count) tipografías |"; "| Secretos | revisado con $gl |"; "| SPDX | $spdxr |`n"
function Sec($t, $xs) { "## $t`n"; if ($xs) { $xs | ForEach-Object { "- $_" } } else { 'Nada.' }; '' }
Sec 'CRÍTICO (impide publicar)' $C; Sec 'ALTO (requiere resolución o autorización)' $A; Sec 'MEDIO (requiere revisión)' $M; Sec 'BAJO (recomendación)' $B
if ($C) { '**Estado: NO preparado para publicar.**'; exit 2 } elseif ($A) { '**Estado: pendiente de resolver o autorizar los puntos ALTOS.**' } else { '**Estado: sin bloqueos automáticos; falta la aprobación humana.**' }
exit 0
