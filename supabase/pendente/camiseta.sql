-- Pendente: rodar à noite no SQL Editor antes de publicar o branch camiseta-admin
alter table public.event_settings
  add column if not exists shirt_back_url text,
  add column if not exists shirt_3d_url text,
  add column if not exists size_chart jsonb;

-- Bucket evento: permitir .glb e arquivos de até 20 MB (conferir configuração atual antes)
-- update storage.buckets set file_size_limit = 20971520,
--   allowed_mime_types = array['image/png','image/jpeg','image/webp','model/gltf-binary']
-- where id = 'evento';

-- get_public_event_info: acrescentar shirt_back_url, shirt_3d_url e size_chart ao retorno
-- (ler a definição atual com pg_get_functiondef e incluir os 3 campos)
