# Open Source Starter Kit (0BSD)

Kit reutilizable para publicar cualquier proyecto con la política abierta de Lito:
licencia **0BSD**, documentación común, plantillas de GitHub, automatizaciones de
seguridad/licencias/SBOM y un procedimiento de publicación con aprobación humana.

No depende de ningún lenguaje: los scripts detectan la tecnología (web estática,
Node/TypeScript/Angular, Java/Spring, Python, Godot…) y adaptan el CI.

| Carpeta | Qué hay |
|---|---|
| `LICENSE` | Texto oficial íntegro de 0BSD |
| `OPEN_SOURCE_POLICY.md` | Filosofía del ecosistema |
| `RELEASE_POLICY.md` | Cómo se publica (siempre con aprobación) |
| `CODE_OF_CONDUCT.md` | Código de conducta |
| `templates/` | Archivos que se copian a cada repo (README, LICENSE, CONTRIBUTING, SECURITY, CHANGELOG, THIRD-PARTY-NOTICES) |
| `github/` | Plantillas de incidencias y PR, Dependabot y workflows |
| `scripts/` | `install-starter-kit` y `audit-project` en Bash y PowerShell |
| `docs/` | Instalación, proyecto nuevo, proyecto existente, checklist, mantenimiento y costes, uso comercial |

Empieza por [docs/INSTALLATION.md](docs/INSTALLATION.md).

Este kit se distribuye bajo 0BSD (ver `LICENSE`).
