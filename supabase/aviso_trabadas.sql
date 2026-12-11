-- v3.9.205 · Tarea programada del AVISO DIARIO DE PRENDAS TRABADAS
-- Corre la función aviso-trabadas de lunes a viernes a las 8:00 (Argentina = 11:00 UTC).
-- Antes de correr esto:
--   1. Publicar la función: supabase functions deploy aviso-trabadas --no-verify-jwt
--   2. Cargar sus Secrets (RESEND_API_KEY, AVISO_FROM, AVISO_ADMIN, AVISO_SECRET). Ver el comentario al principio de la función.
--   3. Probarla sin mandar nada (devuelve a quién mandaría):
--        curl -H "x-aviso-secret: TU_SECRETO" "https://zohniclbfhvqmurtrhka.supabase.co/functions/v1/aviso-trabadas?prueba=1"
--   4. Reemplazar TU_SECRETO abajo por el mismo valor de AVISO_SECRET y correr este SQL en Supabase → SQL Editor.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- si ya existía, la reemplaza
select cron.unschedule('aviso-trabadas') where exists (select 1 from cron.job where jobname = 'aviso-trabadas');

select cron.schedule(
  'aviso-trabadas',
  '0 11 * * 1-5',
  $$
  select net.http_post(
    url     := 'https://zohniclbfhvqmurtrhka.supabase.co/functions/v1/aviso-trabadas',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-aviso-secret', 'TU_SECRETO'),
    body    := '{}'::jsonb
  );
  $$
);

-- Para apagarlo: select cron.unschedule('aviso-trabadas');
