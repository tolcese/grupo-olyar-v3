-- Base del sistema (créditos, zohniclbfhvqmurtrhka) · Vinos › Lugares: reparto a elegir y borrar un lugar sin historia.
-- NO APLICADO. Se corre solo con el sí de Terce. Deshacer: 1-deshacer.sql
-- No toca las reglas solo_vinos que puso v3.9.376: solo agrega columnas y una función.

alter table public.c2_vino_lugares
  add column if not exists reparto text not null default 'ganancia',
  add column if not exists pct_entrega numeric,
  add column if not exists entregas jsonb not null default '{}'::jsonb;

alter table public.c2_vino_lugares drop constraint if exists c2_vino_lugares_reparto_check;
alter table public.c2_vino_lugares add constraint c2_vino_lugares_reparto_check check (reparto in ('ganancia', 'comision', 'fijo'));
alter table public.c2_vino_lugares drop constraint if exists c2_vino_lugares_pct_entrega_check;
alter table public.c2_vino_lugares add constraint c2_vino_lugares_pct_entrega_check check (pct_entrega is null or (pct_entrega >= 0 and pct_entrega <= 100));
alter table public.c2_vino_lugares drop constraint if exists c2_vino_lugares_entregas_check;
alter table public.c2_vino_lugares add constraint c2_vino_lugares_entregas_check check (jsonb_typeof(entregas) = 'object');

comment on column public.c2_vino_lugares.reparto is 'ganancia: el local se queda pct_local % de (precio − costo) · comision: pct_local % del precio · fijo: Cava 45 cobra pct_entrega % del precio (o el monto de entregas[vino]) y el resto es del local';
comment on column public.c2_vino_lugares.entregas is 'Precio de entrega por vino cuando reparto = fijo: { "<vino_id>": monto }';

-- Borrar un lugar: solo si nunca tuvo visitas ni movimientos (si no, solo se da de baja). El cliente queda en Clientes.
create or replace function public.vino_lugar_borrar(p_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare l c2_vino_lugares;
begin
  if not public.vino_puede() then return jsonb_build_object('ok', false, 'error', 'No autorizado'); end if;
  select * into l from c2_vino_lugares where id = p_id for update;
  if l.id is null then return jsonb_build_object('ok', false, 'error', 'No existe ese lugar'); end if;
  if exists (select 1 from c2_vino_visitas where lugar_id = l.id) or exists (select 1 from c2_vino_lugar_movs where lugar_id = l.id) then
    return jsonb_build_object('ok', false, 'error', 'Ese lugar ya tuvo visitas: solo se puede dar de baja');
  end if;
  delete from c2_vino_estantes where lugar_id = l.id;
  delete from c2_vino_lugares where id = l.id;
  return jsonb_build_object('ok', true, 'cliente_id', l.cliente_id);
end $$;

revoke all on function public.vino_lugar_borrar(bigint) from public;
grant execute on function public.vino_lugar_borrar(bigint) to anon, authenticated;   -- igual que vino_visita_guardar: el chequeo es vino_puede() (sesión x-sesion)
