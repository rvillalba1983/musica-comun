# Instalación

## Requisitos

- **Linux/macOS:** Bash 4+, `git`. Opcional: [Gitleaks](https://github.com/gitleaks/gitleaks) para buscar secretos en local.
- **Windows:** PowerShell 7 (`pwsh`), `git`. Opcional: Gitleaks.
- No hace falta GitHub CLI ni permisos de administración: los scripts solo trabajan en la carpeta local.

## Pasos

```bash
git clone https://github.com/rvillalba1983/musica-comun.git
# 1) Auditoría previa (solo lee)
bash musica-comun/opensource/scripts/audit-project.sh ruta/al/repo > informe.md
# 2) Ver qué haría la instalación
bash musica-comun/opensource/scripts/install-starter-kit.sh ruta/al/repo --dry-run
# 3) Instalar
bash musica-comun/opensource/scripts/install-starter-kit.sh ruta/al/repo \
  --nombre "Mi app" --descripcion "Qué hace" --readme-licencia
```

Windows:

```powershell
pwsh musica-comun/opensource/scripts/audit-project.ps1 ruta\al\repo > informe.md
pwsh musica-comun/opensource/scripts/install-starter-kit.ps1 -Destino ruta\al\repo -Nombre "Mi app" -ReadmeLicencia
```

## Qué hace el instalador

1. Detecta la tecnología (web estática, Node/TS/Angular, Maven/Gradle/Spring, Python, Godot, Docker).
2. Copia LICENSE (0BSD), README, CONTRIBUTING, SECURITY, CHANGELOG, THIRD-PARTY-NOTICES, CODE_OF_CONDUCT,
   plantillas de GitHub, workflows y `dependabot.yml` con los ecosistemas detectados.
3. **No sobrescribe nada.** Si un archivo existe y es distinto, deja la versión del kit en
   `.opensource-kit/propuestas/` y lo anota en `.opensource-kit/CONFLICTOS.md`.
4. Si ya hay una licencia distinta de 0BSD, no la toca y lo marca como conflicto (cambiarla requiere autorización).
5. Copia el auditor a `.opensource-kit/audit-project.sh` para que los workflows no dependan de la red.
6. No hace commits, pushes, releases ni cambios en GitHub.

## Workflows instalados

| Workflow | Qué comprueba | Herramienta |
|---|---|---|
| `ci.yml` | Compilación y tests según la tecnología; en webs estáticas, sintaxis de JS y JSON | node, npm, Maven, Gradle, pip/pytest |
| `security.yml` | Secretos en todo el historial; dependencias vulnerables en PR; análisis de código | Gitleaks, Dependency Review, CodeQL |
| `license-audit.yml` | LICENSE presente, SPDX válidos, código y recursos de terceros, informe | `audit-project.sh` + lista oficial SPDX |
| `sbom.yml` | SBOM en formato SPDX | Syft (anchore/sbom-action) |
| `release.yml` | Prepara una release **borrador** con SBOM, informe y licencias | manual (`workflow_dispatch`) |
| `dependabot.yml` | Actualiza las Actions y las dependencias detectadas | Dependabot |

**ORT** (OSS Review Toolkit) no se instala por defecto: necesita Docker/JVM y tarda minutos, y no aporta
nada a proyectos sin gestor de dependencias. Para proyectos con muchas dependencias, ver `MAINTENANCE.md`.

**Godot:** el CI deja un aviso; añade la exportación en modo headless de tu proyecto en `ci.yml`.

## Falsos positivos de Gitleaks

Las claves públicas de cliente (p. ej. la `anon` de Supabase) son públicas por diseño. Si Gitleaks
las marca, compruébalo y añade su *fingerprint* (lo muestra Gitleaks) a `.gitleaksignore`, una por línea.
Nunca ignores una clave `service_role` ni un token privado: revócalo.
