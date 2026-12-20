# Mantenimiento y costes

## Costes

| Concepto | Coste |
|---|---|
| Licencia 0BSD, kit, scripts | 0 € |
| GitHub Actions en repos públicos | 0 € (minutos ilimitados en runners estándar) |
| GitHub Actions en repos privados (cuenta gratuita) | 2.000 min/mes incluidos; este kit gasta ~3-6 min por push en una web estática |
| Gitleaks, Syft, CodeQL (repos públicos), Dependabot | 0 € |
| CodeQL en repos privados | requiere GitHub Advanced Security (de pago); el job se puede quitar |

## Tiempo estimado

- Instalar en un repo existente: 15-30 min (sobre todo rellenar THIRD-PARTY-NOTICES).
- Mensual: 10-15 min revisando PRs de Dependabot y alertas de seguridad.
- Por release: 10 min (CHANGELOG, lanzar `release.yml`, revisar borrador y publicar).
- Al añadir un componente de terceros: 2 min para apuntarlo en THIRD-PARTY-NOTICES.

## Actualizar el kit

Los repos tienen copia de las plantillas: un cambio en el kit no llega solo. Para actualizar, vuelve a
ejecutar el instalador: los archivos iguales se saltan y los distintos aparecen como propuestas.

## ORT para proyectos con muchas dependencias

```yaml
- uses: oss-review-toolkit/ort-ci-github-action@v1
  with: {run: 'cache-dependencies,analyzer,evaluator,reporter'}
```

Añádelo a `license-audit.yml` solo si el proyecto tiene decenas de dependencias transitivas.
