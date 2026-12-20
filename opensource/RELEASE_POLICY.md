# Política de publicación

Publicar es siempre una acción **explícitamente autorizada** por el titular.
Ningún workflow publica por sí solo: `release.yml` solo crea un **borrador**.

Orden obligatorio:

1. Auditoría inicial (`scripts/audit-project.sh`).
2. Identificación de componentes propios y externos.
3. Revisión de compatibilidad de licencias.
4. Documentación (README, LICENSE, THIRD-PARTY-NOTICES, CHANGELOG).
5. Automatizaciones instaladas.
6. Tests en verde (CI).
7. Validación de seguridad (Gitleaks, CodeQL) en verde.
8. SBOM generado.
9. Informe final sin problemas CRÍTICOS y con los ALTOS resueltos o autorizados.
10. Aprobación humana (escrita, en el PR o la incidencia).
11. Publicación: el titular publica el borrador de release o cambia la visibilidad.

Versionado: [SemVer](https://semver.org/lang/es/). Cada versión añade su entrada en
`CHANGELOG.md` antes de la release.

Requieren aprobación previa: crear repos públicos, cambiar visibilidad, publicar
releases, cambiar licencias existentes, borrar archivos, reescribir historial,
cambiar permisos y subir información a servicios externos.
