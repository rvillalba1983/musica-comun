# Incorporar un proyecto existente

1. Ejecuta la auditoría (`audit-project.sh`) y guarda el informe.
2. Resuelve los **CRÍTICOS** (secretos, GPL incrustada, falta de LICENSE…).
3. Ejecuta el instalador con `--dry-run`, revisa y ejecútalo de verdad en una rama.
4. Revisa `.opensource-kit/CONFLICTOS.md`: fusiona a mano lo que aporte cada propuesta, sin borrar
   configuración existente. Borra `.opensource-kit/propuestas/` cuando termines.
5. Rellena `THIRD-PARTY-NOTICES.md` con todo lo que el informe marca como de terceros.
6. Si el proyecto ya tenía otra licencia, **no la cambies** sin autorización del titular y de quienes
   contribuyeron.
7. Abre un PR con el informe; tras la revisión humana, fusiona.
