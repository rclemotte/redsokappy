-- =============================================================================
-- RedSokappy → Tookan Digital · Paso 6: METAS POR HAN
-- Fecha: 19-nov-2026 · Correr DESPUÉS de tookan_05_kofu_seikyo.sql.
-- Se puede correr más de una vez.
--
-- Metas anuales de cada han (las carga el ADMINISTRADOR en Administración):
--   * Miembros activos ....... % de los miembros del han
--   * Nuevos amigos .......... cantidad (los que hay en el momento)
--   * Amigos Soka ............ cantidad (los que hay en el momento)
--   * Entregas de membresía .. cantidad en el año
--   * Entregas de Gohonzon ... cantidad en el año
--   * Aportan al kofu ........ % de los miembros del han
--   * Paraguay Seikyo ........ suscriptores y revistas
--
-- Para contar las entregas del año, la persona guarda la fecha en que se
-- marcó con membresía o Gohonzon (se completa sola al marcarlo). Las personas
-- que ya venían con membresía o Gohonzon de las planillas no tienen fecha y
-- no cuentan como entregas de este año.
-- =============================================================================
begin;

-- -----------------------------------------------------------------------------
-- A. Fechas de membresía y Gohonzon
-- -----------------------------------------------------------------------------
alter table personas add column if not exists fecha_membresia date;
alter table personas add column if not exists fecha_gohonzon  date;

-- Corre después de trg_personas_membresia (los BEFORE van en orden alfabético)
create or replace function public.fn_personas_fechas_entrega()
returns trigger language plpgsql as $f$
begin
  if new.membresia and (tg_op = 'INSERT' or not coalesce(old.membresia, false)) then
    new.fecha_membresia := coalesce(new.fecha_membresia, current_date);
  elsif not new.membresia then
    new.fecha_membresia := null;
  end if;
  if new.titular_gohonzo = 1 and (tg_op = 'INSERT' or coalesce(old.titular_gohonzo, 0) <> 1) then
    new.fecha_gohonzon := coalesce(new.fecha_gohonzon, current_date);
  elsif coalesce(new.titular_gohonzo, 0) <> 1 then
    new.fecha_gohonzon := null;
  end if;
  return new;
end;
$f$;
drop trigger if exists trg_personas_zfechas on personas;
create trigger trg_personas_zfechas before insert or update of membresia, titular_gohonzo on personas
  for each row execute function public.fn_personas_fechas_entrega();

-- -----------------------------------------------------------------------------
-- B. Metas nuevas
-- -----------------------------------------------------------------------------
alter table objetivos add column if not exists amigos_soka    integer;
alter table objetivos add column if not exists porcentaje_kofu integer;
comment on column objetivos.porcentaje_participacion is 'Meta: % de miembros activos';
comment on column objetivos.nuevo_amigo   is 'Meta: cantidad de nuevos amigos';
comment on column objetivos.amigos_soka   is 'Meta: cantidad de amigos Soka';
comment on column objetivos.membresia     is 'Meta: entregas de membresía en el año';
comment on column objetivos.gohonzon      is 'Meta: entregas de Gohonzon en el año';
comment on column objetivos.porcentaje_kofu is 'Meta: % de miembros que aportan al kofu';

-- -----------------------------------------------------------------------------
-- C. Metas y valores reales por han y año
-- -----------------------------------------------------------------------------
create or replace view vw_metas_han with (security_invoker = true) as
with anhos as (
  select distinct anho from objetivos where anho is not null and mes is null
  union select extract(year from current_date)::smallint
),
reales as (
  select p.id_han,
         count(*) filter (where ep.estado in ('MIEMBRO_ACTIVO', 'MIEMBRO_INACTIVO')) as miembros,
         count(*) filter (where ep.estado = 'MIEMBRO_ACTIVO')                      as activos,
         count(*) filter (where ep.estado = 'NUEVO_AMIGO')                         as nuevos_amigos,
         count(*) filter (where ep.estado = 'AMIGO_SOKA')                          as amigos_soka,
         count(*) filter (where ep.estado in ('MIEMBRO_ACTIVO', 'MIEMBRO_INACTIVO') and k.aporta) as miembros_kofu
    from personas p
    join vw_estado_persona ep on ep.id_persona = p.id_persona
    left join vw_kofu_aporta k on k.id_persona = p.id_persona
   where p.activo and p.id_han is not null
   group by p.id_han
),
entregas as (
  select p.id_han, a.anho,
         count(*) filter (where extract(year from p.fecha_membresia) = a.anho) as membresias,
         count(*) filter (where extract(year from p.fecha_gohonzon)  = a.anho) as gohonzones
    from personas p cross join anhos a
   where p.id_han is not null
   group by p.id_han, a.anho
)
select est.id_region, est.region, est.id_cabildo, est.cabildo,
       est.id_distrito, est.distrito, est.id_han, est.han,
       a.anho,
       o.id_objetivo,
       -- metas
       o.porcentaje_participacion as meta_activos_pct,
       o.nuevo_amigo              as meta_nuevos_amigos,
       o.amigos_soka              as meta_amigos_soka,
       o.membresia                as meta_membresias,
       o.gohonzon                 as meta_gohonzones,
       o.porcentaje_kofu          as meta_kofu_pct,
       o.suscripciones_sekyo      as meta_suscriptores,
       o.revistas_sekyo           as meta_revistas,
       -- reales
       coalesce(r.miembros, 0)      as miembros,
       coalesce(r.activos, 0)       as activos,
       coalesce(r.nuevos_amigos, 0) as nuevos_amigos,
       coalesce(r.amigos_soka, 0)   as amigos_soka,
       coalesce(e.membresias, 0)    as membresias,
       coalesce(e.gohonzones, 0)    as gohonzones,
       coalesce(r.miembros_kofu, 0) as miembros_kofu,
       coalesce(s.suscriptores, 0)  as suscriptores,
       coalesce(s.revistas, 0)      as revistas
from vw_estructura est
cross join anhos a
left join objetivos o on o.id_han = est.id_han and o.anho = a.anho and o.mes is null
left join reales r    on r.id_han = est.id_han
left join entregas e  on e.id_han = est.id_han and e.anho = a.anho
left join vw_seikyo_han s on s.id_han = est.id_han and s.anho = a.anho
where (select public.es_admin()) or est.id_han = any ((select public.mis_hanes())::bigint[]);

grant select on vw_metas_han to authenticated;
revoke all on vw_metas_han from anon;

commit;

notify pgrst, 'reload schema';

-- Verificación
select count(*) as hanes, count(id_objetivo) as con_meta from vw_metas_han
 where anho = extract(year from current_date);
