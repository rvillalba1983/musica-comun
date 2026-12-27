#!/bin/sh
# Vuelve a generar instalar-desde-cero.sql uniendo los SQL en orden. Uso: sh supabase/generar-instalar.sh
cd "$(dirname "$0")" || exit 1
ORDEN="jaleos marcajes secuencias jaleos-borrar-archivos audio-250kb comunidad limites webs estilos limites-jaleos privacidad"
cabecera=$(sed -n '1,/^-- *· Ver docs\/CONFIGURACION.md/p' instalar-desde-cero.sql)
{
  printf '%s\n' "$cabecera"
  for f in $ORDEN; do
    printf '\n\n-- ============================================================\n-- metronomo/%s.sql\n-- ============================================================\n' "$f"
    cat "metronomo/$f.sql"
  done
  printf '\n\n-- ============================================================\n-- metricas.sql\n-- ============================================================\n'
  cat metricas.sql
  printf '\n\n-- ============================================================\n-- enlaces-cortos.sql\n-- ============================================================\n'
  cat enlaces-cortos.sql
  printf '\n\n-- ============================================================\n-- avisos.sql\n-- ============================================================\n'
  cat avisos.sql
  printf '\n\n-- ============================================================\n-- metricas-personas.sql\n-- ============================================================\n'
  cat metricas-personas.sql
} > instalar-desde-cero.tmp && mv instalar-desde-cero.tmp instalar-desde-cero.sql
echo "instalar-desde-cero.sql regenerado"
