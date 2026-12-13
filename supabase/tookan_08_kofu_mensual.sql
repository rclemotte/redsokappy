-- =============================================================================
-- RedSokappy → Tookan Digital · Paso 8: KOFU POR MES (sí / no)
-- Fecha: 12-dic-2026 · Correr DESPUÉS de tookan_07_kofu_sin_montos.sql.
-- Se puede correr más de una vez.
--
-- Cada persona tiene una FRECUENCIA de aporte (mensual, trimestral, semestral,
-- anual) y se marca, mes por mes, si aportó (un tilde por mes, sin montos).
--
--   * "Al día": tiene un tilde dentro de su período (el mes actual para
--     mensual, los últimos 3 meses para trimestral, 6 semestral, 12 anual).
--   * "Aporta" (para estadísticas y metas): tiene algún tilde en los últimos
--     KOFU_MESES_APORTA meses (12). Quien todavía no tiene ningún tilde sigue
--     con la marca de la planilla.
--   * Marcan los editores de cada ámbito (y contribuciones). Lo ve quien ve
--     a la persona.
-- =============================================================================
begin;

alter table personas add column if not exists kofu_frecuencia varchar(12);
alter table personas drop constraint if exists ck_personas_kofu_frecuencia;
alter table personas add constraint ck_personas_kofu_frecuencia
  check (kofu_frecuencia in ('MENSUAL', 'TRIMESTRAL', 'SEMESTRAL', 'ANUAL'));

create table if not exists kofu_mes (
  id_persona     bigint not null references personas(id_persona) on delete cascade,
  anho           smallint not null check (anho between 2000 and 2100),
  mes            smallint not null check (mes between 1 and 12),
  registrado_por uuid default auth.uid(),
  creado_en      timestamptz not null default now(),
  primary key (id_persona, anho, mes)
);

alter table kofu_mes enable row level security;
drop policy if exists amb_sel on kofu_mes;
drop policy if exists amb_mod on kofu_mes;
create policy amb_sel on kofu_mes for select to authenticated using (
  exists (select 1 from personas p where p.id_persona = kofu_mes.id_persona));
create policy amb_mod on kofu_mes for all to authenticated
  using (((select public.es_editor()) or (select public.es_contribuciones()))
         and exists (select 1 from personas p where p.id_persona = kofu_mes.id_persona))
  with check (((select public.es_editor()) or (select public.es_contribuciones()))
         and exists (select 1 from personas p where p.id_persona = kofu_mes.id_persona));

grant select, insert, update, delete on kofu_mes to authenticated;
revoke all on kofu_mes from anon;

-- Estado de kofu de cada persona (las columnas nuevas van al final para no
-- tocar las vistas que ya la usan)
create or replace view vw_kofu_aporta with (security_invoker = true) as
with par as (
  select coalesce((select valor_num from parametros where clave = 'KOFU_MESES_APORTA'), 12)::int as meses
),
m as (
  select id_persona, max(make_date(anho, mes, 1)) as ultimo_mes from kofu_mes group by id_persona
)
select p.id_persona,
       (case when m.ultimo_mes is not null
             then m.ultimo_mes >= (date_trunc('month', current_date) - make_interval(months => par.meses - 1))::date
             else coalesce(p.dpto_contribuciones, false) end
        or (public.kofu_montos()
            and k.ultimo >= (current_date - make_interval(months => par.meses))::date)) as aporta,
       case when public.kofu_montos() then k.ultimo end as ultimo_aporte,
       p.kofu_frecuencia as frecuencia,
       m.ultimo_mes,
       case when m.ultimo_mes is null or p.kofu_frecuencia is null then null
            else m.ultimo_mes >= (date_trunc('month', current_date) - make_interval(months =>
                   case p.kofu_frecuencia when 'MENSUAL' then 0 when 'TRIMESTRAL' then 2
                                          when 'SEMESTRAL' then 5 else 11 end))::date
       end as al_dia
from personas p
cross join par
left join m on m.id_persona = p.id_persona
left join public.kofu_ultimo_aporte() k on k.id_persona = p.id_persona;

grant select on vw_kofu_aporta to authenticated;
revoke all on vw_kofu_aporta from anon;

commit;
