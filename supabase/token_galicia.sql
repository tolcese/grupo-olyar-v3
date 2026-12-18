-- ══════════════════════════════════════════════════════════════
-- v3.9.296: 🔑 TOKEN GALICIA
-- Un Apps Script en grupoolyar@gmail.com lee los mails de bancogalicia@bancogalicia.com.ar
-- ("Ingreso a Financiaciones Galicia"), saca el token y lo guarda acá con galicia_token_guardar().
-- La app lo lee con galicia_tokens_listar(), que exige una sesión válida del sistema.
-- La tabla queda cerrada (RLS sin políticas): nadie la lee ni la escribe directo con la clave pública.
-- Correr TODO junto en el SQL Editor. El resultado (lo último) es la CLAVE para pegar en el Apps Script.
-- ══════════════════════════════════════════════════════════════

create table if not exists galicia_tokens (
  id        bigint generated always as identity primary key,
  gmail_id  text not null unique,
  token     text not null,
  recibido  timestamptz not null,
  creado    timestamptz not null default now()
);
alter table galicia_tokens enable row level security;

create table if not exists galicia_token_config (
  id    int primary key default 1 check (id = 1),
  clave text not null
);
alter table galicia_token_config enable row level security;
insert into galicia_token_config (id, clave)
values (1, encode(extensions.gen_random_bytes(24), 'hex'))
on conflict (id) do nothing;

-- Lo usa el Apps Script (con la clave secreta)
create or replace function galicia_token_guardar(p_clave text, p_gmail_id text, p_token text, p_recibido timestamptz)
returns boolean
language plpgsql security definer
set search_path = public
as $$
begin
  if p_clave is null or p_clave <> (select clave from galicia_token_config where id = 1) then
    raise exception 'clave incorrecta';
  end if;
  if p_token !~ '^[0-9]{4,10}$' then
    raise exception 'token inválido';
  end if;
  insert into galicia_tokens (gmail_id, token, recibido)
  values (p_gmail_id, p_token, p_recibido)
  on conflict (gmail_id) do nothing;
  delete from galicia_tokens where recibido < now() - interval '2 days';
  return true;
end $$;

-- Lo usa la app (solo con una sesión válida del sistema)
create or replace function galicia_tokens_listar(p_token text)
returns table (token text, recibido timestamptz)
language plpgsql security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from sesiones s join usuarios u on u.usr = s.usr
    where s.token::text = p_token and s.vence > now() and u.activo
  ) then
    raise exception 'sesión inválida';
  end if;
  return query
    select g.token, g.recibido from galicia_tokens g
    order by g.recibido desc
    limit 15;
end $$;

revoke all on function galicia_token_guardar(text, text, text, timestamptz) from public;
grant execute on function galicia_token_guardar(text, text, text, timestamptz) to anon, authenticated;
revoke all on function galicia_tokens_listar(text) from public;
grant execute on function galicia_tokens_listar(text) to anon, authenticated;

-- CLAVE para el Apps Script (copiarla tal cual)
select clave as clave_para_el_apps_script from galicia_token_config where id = 1;
