-- v3.9.351: ¿la gestora tiene la prenda? (sección Prendas en curso)
-- Si es "No", se guarda la fecha de envío, un tilde de enviada y observaciones.
-- Correr en el SQL Editor del proyecto del sistema. No toca datos existentes (quedan como "Sí").
alter table solicitudes add column if not exists gestora_tiene_prenda       boolean;
alter table solicitudes add column if not exists gestora_prenda_envio_fecha date;
alter table solicitudes add column if not exists gestora_prenda_enviada     boolean default false;
alter table solicitudes add column if not exists gestora_prenda_obs         text;
notify pgrst, 'reload schema';
