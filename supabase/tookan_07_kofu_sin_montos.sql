-- =============================================================================
-- RedSokappy → Tookan Digital · Paso 7: KOFU SIN MONTOS
-- Fecha: 12-dic-2026 · Correr DESPUÉS de tookan_06_metas.sql.
-- Se puede correr más de una vez.
--
-- La SGPy decidió registrar solo SI LA PERSONA APORTA O NO al kofu, sin montos.
-- Los montos quedan ocultos y se pueden volver a habilitar desde
-- Administración → Parámetros → "Registrar montos de kofu" (1 = sí, 0 = no).
--
-- Con los montos apagados:
--   * No aparecen la pantalla Contribuciones ni el permiso "Contribuciones (kofu)".
--   * Los editores de cada ámbito marcan "Aporta al kofu" en Editar ficha.
--   * "Aporta" sale solo de esa marca (los aportes cargados antes, si hubiera,
--     se conservan pero no cuentan).
-- Nada se borra: al volver a encender, todo queda como estaba.
-- =============================================================================
begin;

insert into parametros (clave, valor_num, valor_fecha, descripcion, orden) values
  ('KOFU_MONTOS', 0, null, 'Kofu: registrar montos de los aportes (1 = sí, 0 = solo si aporta o no)', 9)
on conflict (clave) do nothing;

-- Validación de parámetros: KOFU_MONTOS es 0 o 1; los precios de Seikyo pueden quedar vacíos
create or replace function public.fn_touch_parametro()
returns trigger language plpgsql as $$
begin
  new.modificado_en  := now();
  new.modificado_por := coalesce(auth.uid(), new.modificado_por);
  if new.clave = 'KOFU_MONTOS' then
    if new.valor_num is null or new.valor_num not in (0, 1) then
      raise exception 'Registrar montos de kofu: 1 = sí, 0 = no';
    end if;
  elsif new.clave like 'SEIKYO_PRECIO%' then
    if new.valor_num is not null and new.valor_num < 1 then
      raise exception 'El precio tiene que ser mayor a 0';
    end if;
  elsif new.clave <> 'INICIO_PARTICIPACION' and (new.valor_num is null or new.valor_num < 1) then
    raise exception 'El valor tiene que ser un número mayor a 0';
  end if;
  return new;
end;
$$;

create or replace function public.kofu_montos()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select valor_num from parametros where clave = 'KOFU_MONTOS'), 0) = 1;
$$;
revoke all on function public.kofu_montos() from public, anon;
grant execute on function public.kofu_montos() to authenticated;

-- Quién puede cambiar la marca "aporta":
--   con montos  → administración y contribuciones
--   sin montos  → además, los editores (la regla de personas limita a su ámbito)
create or replace function public.fn_personas_kofu()
returns trigger language plpgsql security definer set search_path = public as $f$
begin
  if new.dpto_contribuciones is distinct from old.dpto_contribuciones
     and auth.uid() is not null
     and not (public.es_contribuciones() or (not public.kofu_montos() and public.es_editor())) then
    new.dpto_contribuciones := old.dpto_contribuciones;
  end if;
  return new;
end;
$f$;

-- "Aporta": sin montos, solo la marca; con montos, la marca o un aporte reciente
create or replace view vw_kofu_aporta with (security_invoker = true) as
select p.id_persona,
       (coalesce(p.dpto_contribuciones, false)
        or (public.kofu_montos()
            and k.ultimo >= (current_date - make_interval(months =>
                 coalesce((select valor_num from parametros where clave = 'KOFU_MESES_APORTA'), 12)))::date)) as aporta,
       case when public.kofu_montos() then k.ultimo end as ultimo_aporte
from personas p
left join public.kofu_ultimo_aporte() k on k.id_persona = p.id_persona;

commit;

notify pgrst, 'reload schema';

select clave, valor_num, descripcion from parametros where clave like 'KOFU%' order by orden;
