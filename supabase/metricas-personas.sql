-- metricas-personas.sql (27-dic, pedido de Lito) — Cuántas personas entran con su cuenta y quién es asiduo.
-- Ejecutar una vez en Supabase → SQL Editor, después de limites.sql, privacidad.sql y metricas.sql.
-- Se puede repetir sin problema. No toca auth.users (las cuentas las comparte Siguiente Capítulo).
--
-- Qué se guarda: un apunte por persona y día en que entra con su cuenta en un metrónomo (solo la fecha, sin hora,
-- sin app y sin lo que hace). Se borra con la persona («Borrar mis datos» o un mes sin entrar) y, si no, al año.
-- Solo el administrador lo ve, con metricas_personas(). Las métricas anónimas (metricas_uso) NO se cruzan con esto.

create table if not exists public.metronomo_accesos (
  user_id uuid not null references public.metronomo_usuarios (user_id) on delete cascade,
  dia     date not null,
  primary key (user_id, dia)
);
create index if not exists metronomo_accesos_dia on public.metronomo_accesos (dia);
alter table public.metronomo_accesos enable row level security;
revoke all on public.metronomo_accesos from anon, authenticated;

-- metronomo_entrar() ya apunta el último acceso cada vez que alguien abre un metrónomo con su cuenta: de ahí sale el día.
create or replace function public.metronomo_apuntar_acceso()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into metronomo_accesos (user_id, dia)
    values (new.user_id, (new.ultimo_acceso at time zone 'Europe/Madrid')::date) on conflict do nothing;
  delete from metronomo_accesos where user_id = new.user_id and dia < current_date - interval '1 year';
  return null;
end $$;
revoke execute on function public.metronomo_apuntar_acceso() from public, anon, authenticated;
drop trigger if exists metronomo_apuntar_acceso on public.metronomo_usuarios;
create trigger metronomo_apuntar_acceso after insert or update of ultimo_acceso on public.metronomo_usuarios
  for each row execute function public.metronomo_apuntar_acceso();

-- Lo que ya se sabe de antes: el día de alta y el del último acceso
insert into public.metronomo_accesos (user_id, dia)
  select user_id, (alta at time zone 'Europe/Madrid')::date from public.metronomo_usuarios
  union select user_id, (ultimo_acceso at time zone 'Europe/Madrid')::date from public.metronomo_usuarios
on conflict do nothing;

-- Para la página /musica-comun/metricas/ (solo el administrador).
-- «Asiduo» = 4 días distintos o más en los 30 días que acaban en p_hasta. El autor no cuenta entre las cuentas.
create or replace function public.metricas_personas(p_desde date, p_hasta date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.es_admin_metronomo() then
    raise exception 'Solo el administrador puede ver las métricas' using errcode = '42501';
  end if;
  with
  personas as (
    select u.user_id, u.nombre,
           (u.alta at time zone 'Europe/Madrid')::date as alta,
           (u.ultimo_acceso at time zone 'Europe/Madrid')::date as ultimo,
           (select count(*) from metronomo_accesos a where a.user_id = u.user_id and a.dia between p_desde and p_hasta) as dias_rango,
           (select count(*) from metronomo_accesos a where a.user_id = u.user_id and a.dia between p_hasta - 29 and p_hasta) as dias30
    from metronomo_usuarios u where u.user_id not in (select user_id from metronomo_admins)
  ),
  dias_app as (
    select case when grouping(app) = 1 then '*' else app end as app, visitante, count(distinct dia) as dias
    from metricas_uso where dia between p_hasta - 29 and p_hasta and app <> 'prueba'
    group by grouping sets ((app, visitante), (visitante))
  ),
  navegadores as (
    select app, count(*) as usuarios,
           count(*) filter (where dias = 1) as d1, count(*) filter (where dias between 2 and 3) as d2,
           count(*) filter (where dias between 4 and 9) as d4, count(*) filter (where dias >= 10) as d10
    from dias_app group by app
  )
  select jsonb_build_object(
    'cuentas', (select jsonb_build_object(
        'total', count(*), 'entraron', count(*) filter (where dias_rango > 0),
        'nuevas', count(*) filter (where alta between p_desde and p_hasta),
        'asiduas', count(*) filter (where dias30 >= 4)) from personas),
    'lista', coalesce((select jsonb_agg(jsonb_build_object('nombre', nombre, 'dias', dias30, 'ultimo', ultimo, 'alta', alta)
        order by dias30 desc, ultimo desc, alta) from (select * from personas where dias30 > 0 order by dias30 desc, ultimo desc, alta limit 50) t), '[]'::jsonb),
    'navegadores', coalesce((select jsonb_agg(to_jsonb(n)) from navegadores n), '[]'::jsonb)
  ) into r;
  return r;
end $$;
revoke all on function public.metricas_personas(date, date) from public, anon;
grant execute on function public.metricas_personas(date, date) to authenticated;
