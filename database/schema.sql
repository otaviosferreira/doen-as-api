-- Estrutura do banco Saúde em Dados Brasil.
-- Este arquivo espelha a migração aplicada no projeto Supabase.
-- Não inserir dados epidemiológicos fictícios: apenas metadados do catálogo.

create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;

create table if not exists public.doencas (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  nome text not null,
  descricao text,
  categoria text not null,
  endpoint_api text not null unique,
  parametros_aceitos text[] not null default '{}',
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint doencas_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

create table if not exists public.usuarios (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.consultas (
  id uuid primary key default gen_random_uuid(),
  doenca_id uuid not null references public.doencas(id) on delete restrict,
  usuario_id uuid references public.usuarios(id) on delete set null,
  uf text,
  municipio text,
  ano integer,
  quantidade_registros integer,
  parametros jsonb not null default '{}'::jsonb,
  fonte text not null default 'Ministério da Saúde — API de Dados Abertos',
  url_fonte text not null,
  periodo_referencia text,
  created_at timestamptz not null default now(),
  constraint consultas_uf_format check (uf is null or uf ~ '^[A-Z]{2}$'),
  constraint consultas_ano_range check (ano is null or ano between 1900 and 2100),
  constraint consultas_quantidade_nonnegative check (quantidade_registros is null or quantidade_registros >= 0),
  constraint consultas_parametros_object check (jsonb_typeof(parametros) = 'object')
);

create table if not exists public.historico_consultas (
  id uuid primary key default gen_random_uuid(),
  consulta_id uuid not null references public.consultas(id) on delete cascade,
  parametros jsonb not null default '{}'::jsonb,
  resultado_resumido jsonb not null default '{}'::jsonb,
  status_origem integer not null default 200,
  created_at timestamptz not null default now(),
  constraint historico_parametros_object check (jsonb_typeof(parametros) = 'object'),
  constraint historico_resultado_object check (jsonb_typeof(resultado_resumido) = 'object'),
  constraint historico_status_range check (status_origem between 100 and 599)
);

create index if not exists idx_doencas_categoria on public.doencas (categoria);
create index if not exists idx_consultas_doenca_created on public.consultas (doenca_id, created_at desc);
create index if not exists idx_consultas_uf_ano on public.consultas (uf, ano);
create index if not exists idx_consultas_usuario_created on public.consultas (usuario_id, created_at desc);
create index if not exists idx_historico_consulta_created on public.historico_consultas (consulta_id, created_at desc);

create or replace function app_private.sync_auth_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_name text;
begin
  profile_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), '')
  );
  insert into public.usuarios (id, nome, email)
  values (new.id, profile_name, new.email)
  on conflict (id) do update
    set email = excluded.email,
        nome = coalesce(excluded.nome, public.usuarios.nome),
        updated_at = now();
  return new;
end;
$$;

revoke all on function app_private.sync_auth_user_profile() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
after insert on auth.users
for each row execute function app_private.sync_auth_user_profile();
drop trigger if exists on_auth_user_updated_profile on auth.users;
create trigger on_auth_user_updated_profile
after update of email, raw_user_meta_data on auth.users
for each row execute function app_private.sync_auth_user_profile();

alter table public.doencas enable row level security;
alter table public.usuarios enable row level security;
alter table public.consultas enable row level security;
alter table public.historico_consultas enable row level security;

drop policy if exists "Catálogo de doenças é público para leitura" on public.doencas;
create policy "Catálogo de doenças é público para leitura"
on public.doencas for select to anon, authenticated using (ativo = true);
drop policy if exists "Usuário lê o próprio perfil" on public.usuarios;
create policy "Usuário lê o próprio perfil"
on public.usuarios for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "Usuário atualiza o próprio nome" on public.usuarios;
create policy "Usuário atualiza o próprio nome"
on public.usuarios for update to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

grant usage on schema public to anon, authenticated, service_role;
revoke all privileges on table
  public.doencas,
  public.usuarios,
  public.consultas,
  public.historico_consultas
from public, anon, authenticated;
grant select on public.doencas to anon, authenticated;
grant select on public.usuarios to authenticated;
grant update (nome) on public.usuarios to authenticated;
grant all on public.doencas, public.usuarios, public.consultas, public.historico_consultas to service_role;

insert into public.doencas (slug, nome, descricao, categoria, endpoint_api, parametros_aceitos)
values
  ('dengue', 'Dengue', 'Notificações de dengue por ano e município.', 'Arboviroses', '/arboviroses/dengue', array['nu_ano','id_municip','limit','offset','pagina','campos']),
  ('zika', 'Zika', 'Notificações de Zika por ano e município.', 'Arboviroses', '/arboviroses/zikavirus', array['nu_ano','id_municip','limit','offset','pagina','campos']),
  ('chikungunya', 'Chikungunya', 'Notificações de chikungunya por ano e município.', 'Arboviroses', '/arboviroses/chikungunya', array['nu_ano','id_municip','limit','offset','pagina','campos']),
  ('febre-amarela', 'Febre amarela — humanos e primatas não humanos', 'Notificações suspeitas em humanos e primatas não humanos.', 'Arboviroses', '/arboviroses/febre-amarela-humanos-primatas-nao-humanos', array['limit','offset','pagina']),
  ('febre-amarela-epizootias', 'Febre amarela — epizootias', 'Ocorrências de epizootias por local e período.', 'Arboviroses', '/arboviroses/febre-amarela-epzootias', array['macrorreg_ocor','uf_ocor','mes_ocor','ano_ocor','limit','offset','pagina']),
  ('hanseniase', 'Hanseníase', 'Microdados de notificações de hanseníase do Sinan.', 'Vigilância e Meio Ambiente', '/vigilancia-e-meio-ambiente/sinan-hanseniase', array['nu_ano','sg_uf','id_municip','limit','offset','pagina','campos']),
  ('leptospirose', 'Leptospirose', 'Microdados de notificações de leptospirose do Sinan.', 'Vigilância e Meio Ambiente', '/vigilancia-e-meio-ambiente/sinan-leptospirose', array['nu_ano','sg_uf','id_municip','limit','offset','pagina','campos']),
  ('doenca-de-chagas', 'Doença de Chagas aguda', 'Microdados de notificações de doença de Chagas aguda do Sinan.', 'Vigilância e Meio Ambiente', '/vigilancia-e-meio-ambiente/sinan-doenca-chagas', array['nu_ano','sg_uf','id_municip','limit','offset','pagina','campos'])
on conflict (slug) do update set
  nome = excluded.nome, descricao = excluded.descricao, categoria = excluded.categoria,
  endpoint_api = excluded.endpoint_api, parametros_aceitos = excluded.parametros_aceitos,
  ativo = true, updated_at = now();
