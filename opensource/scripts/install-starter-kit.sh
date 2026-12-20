#!/usr/bin/env bash
# Instala el Open Source Starter Kit (0BSD) en un repositorio existente o nuevo.
# Nunca sobrescribe: si un archivo ya existe y es distinto, deja la propuesta en
# .opensource-kit/propuestas/ y lo anota en .opensource-kit/CONFLICTOS.md.
# No toca la lógica de la app, ni dependencias, ni configuraciones existentes,
# ni hace commits, pushes o publicaciones.
#
# Uso: install-starter-kit.sh <carpeta-del-repo> [opciones]
#   --nombre "Mi app"         Título para README nuevo y textos (por defecto, nombre de la carpeta)
#   --descripcion "..."       Descripción para un README nuevo
#   --contacto "correo/url"   Contacto de seguridad (por defecto, el aviso privado de GitHub)
#   --titular "Nombre"        Titular del copyright en LICENSE (por defecto, el del kit)
#   --readme-licencia         Añade al final de un README existente una sección «Licencia» si no la tiene
#   --dry-run                 Solo muestra lo que haría
set -euo pipefail
KIT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ $# -ge 1 ] || { sed -n '2,16p' "$0"; exit 1; }
DEST="$(cd "$1" && pwd)"; shift
NOMBRE="$(basename "$DEST")"; DESC="Descripción del proyecto."; CONTACTO="la pestaña Security → Report a vulnerability del repositorio"; TITULAR=""; README_LIC=0; DRY=0
while [ $# -gt 0 ]; do case "$1" in
  --nombre) NOMBRE="$2"; shift 2;; --descripcion) DESC="$2"; shift 2;; --contacto) CONTACTO="$2"; shift 2;;
  --titular) TITULAR="$2"; shift 2;; --readme-licencia) README_LIC=1; shift;; --dry-run) DRY=1; shift;;
  *) echo "Opción desconocida: $1"; exit 1;; esac; done
cd "$DEST"
ESTADO=".opensource-kit"; CONF="$ESTADO/CONFLICTOS.md"
creados=(); iguales=(); conflictos=()
hacer() { if [ $DRY -eq 1 ]; then echo "[dry-run] $*"; else "$@"; fi; }
rellenar() { sed -e "s|{{NOMBRE}}|$NOMBRE|g" -e "s|{{DESCRIPCION}}|$DESC|g" -e "s|{{CONTACTO}}|$CONTACTO|g" "$1"; }

# Detección de tecnología (para Dependabot y el resumen)
TEC=(); ECO=()
[ -f package.json ] && TEC+=(node) && ECO+=(npm)
[ -f pom.xml ] && TEC+=(maven) && ECO+=(maven)
{ [ -f build.gradle ] || [ -f build.gradle.kts ]; } && TEC+=(gradle) && ECO+=(gradle)
{ [ -f requirements.txt ] || [ -f pyproject.toml ]; } && TEC+=(python) && ECO+=(pip)
[ -f project.godot ] && TEC+=(godot)
[ -f Dockerfile ] && ECO+=(docker)
[ ${#TEC[@]} -eq 0 ] && TEC+=(web-estatica)
echo "Tecnología detectada: ${TEC[*]}"

poner() { # poner <origen-ya-generado> <destino>
  local src="$1" dst="$2"
  if [ ! -e "$dst" ]; then hacer mkdir -p "$(dirname "$dst")"; hacer cp "$src" "$dst"; creados+=("$dst")
  elif cmp -s "$src" "$dst"; then iguales+=("$dst")
  else hacer mkdir -p "$ESTADO/propuestas/$(dirname "$dst")"; hacer cp "$src" "$ESTADO/propuestas/$dst"; conflictos+=("$dst"); fi
}
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
gen() { mkdir -p "$TMP/$(dirname "$2")"; rellenar "$1" > "$TMP/$2"; echo "$TMP/$2"; }

# LICENSE: si ya hay otra licencia, no se toca nunca (requiere autorización)
OTRA_LIC=""
for l in LICENSE LICENSE.md LICENSE.txt COPYING; do
  [ -f "$l" ] && ! grep -q "Permission to use, copy, modify, and/or distribute this software for any" "$l" && OTRA_LIC="$l"
done
src=$(gen "$KIT/templates/LICENSE" LICENSE)
[ -n "$TITULAR" ] && sed -i "s|^Copyright (c) .*|Copyright (c) $(date +%Y) $TITULAR|" "$src"
if [ -n "$OTRA_LIC" ]; then conflictos+=("$OTRA_LIC (licencia distinta de 0BSD: cambiarla requiere autorización)"); else poner "$src" LICENSE; fi

for f in README.md CONTRIBUTING.md SECURITY.md CHANGELOG.md THIRD-PARTY-NOTICES.md; do poner "$(gen "$KIT/templates/$f" "$f")" "$f"; done
poner "$KIT/CODE_OF_CONDUCT.md" CODE_OF_CONDUCT.md
poner "$KIT/github/PULL_REQUEST_TEMPLATE.md" .github/PULL_REQUEST_TEMPLATE.md
for f in "$KIT"/github/ISSUE_TEMPLATE/*; do poner "$f" ".github/ISSUE_TEMPLATE/$(basename "$f")"; done
for f in "$KIT"/github/workflows/*.yml; do poner "$f" ".github/workflows/$(basename "$f")"; done

# Dependabot con los ecosistemas detectados
{ cat "$KIT/github/dependabot.yml"; for e in "${ECO[@]+"${ECO[@]}"}"; do printf '  - package-ecosystem: %s\n    directory: /\n    schedule: {interval: weekly}\n' "$e"; done; } > "$TMP/dependabot.yml"
poner "$TMP/dependabot.yml" .github/dependabot.yml

# Auditor local para que los workflows no dependan de la red
poner "$KIT/scripts/audit-project.sh" "$ESTADO/audit-project.sh"

# README existente: sección de licencia opcional (añadir al final, sin cambiar nada más)
if [ -f README.md ] && [[ ! " ${creados[*]-} " =~ " README.md " ]] && ! grep -qiE '^#+ *(licen[cs]ia|license)' README.md; then
  if [ $README_LIC -eq 1 ]; then
    hacer bash -c "printf '\n%s\n' \"\$(sed -n '/^## Licencia/,/^## Contribuir/{/^## Contribuir/!p}' '$KIT/templates/README.md')\" >> README.md"
    echo "README.md: añadida la sección «Licencia» al final."
  else conflictos+=("README.md sin sección «Licencia» (vuelve a ejecutar con --readme-licencia para añadirla al final)"); fi
fi

# Informe de conflictos
if [ ${#conflictos[@]} -gt 0 ] && [ $DRY -eq 0 ]; then
  mkdir -p "$ESTADO"
  { echo "# Conflictos con el Starter Kit"; echo; echo "Archivos que ya existían y no se han tocado. La versión del kit está en \`$ESTADO/propuestas/\`."; echo "Propuesta: comparar y fusionar a mano lo que aporte (por ejemplo, añadir la sección que falte), sin borrar la configuración actual."; echo
    for c in "${conflictos[@]}"; do echo "- $c"; done; } > "$CONF"
fi
echo; echo "Creados (${#creados[@]}):"; printf '  %s\n' "${creados[@]-}"
echo "Ya iguales (${#iguales[@]})"; echo "Conflictos (${#conflictos[@]}):"; printf '  %s\n' "${conflictos[@]-}"
echo; echo "Siguiente: rellenar THIRD-PARTY-NOTICES.md y revisar la auditoría:"
echo "  bash $ESTADO/audit-project.sh . > informe-auditoria.md"
