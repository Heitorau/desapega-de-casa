-- Execute no SQL Editor do Supabase. O site usa a chave anon/public; não coloque service_role no navegador.

create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  description text not null check (char_length(description) between 1 and 1000),
  price numeric(12,2) not null check (price >= 0),
  whatsapp text not null,
  category text not null default 'Outros',
  photos text[] not null default '{}',
  status text not null default 'disponível'
    check (status in ('disponível', 'esgotado', 'pausado')),
  created_at timestamptz not null default now()
);

create table if not exists public.listing_owner_tokens (
  listing_id uuid primary key references public.listings(id) on delete cascade,
  token text not null
);

alter table public.listings enable row level security;
alter table public.listing_owner_tokens enable row level security;

revoke all on public.listing_owner_tokens from anon, authenticated;
grant select on public.listings to anon, authenticated;
revoke insert, update, delete on public.listings from anon, authenticated;

drop policy if exists "Public can read listings" on public.listings;
create policy "Public can read listings"
  on public.listings for select to anon, authenticated
  using (true);

create or replace function public.create_listing(
  p_name text,
  p_description text,
  p_price numeric,
  p_whatsapp text,
  p_category text,
  p_photos text[],
  p_token text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid := gen_random_uuid();
begin
  if p_name is null or char_length(trim(p_name)) not between 1 and 100 then
    raise exception 'Nome inválido.';
  end if;
  if p_description is null or char_length(trim(p_description)) not between 1 and 1000 then
    raise exception 'Descrição inválida.';
  end if;
  if p_price is null or p_price < 0 then
    raise exception 'Preço inválido.';
  end if;
  if p_whatsapp is null or char_length(regexp_replace(p_whatsapp, '[^0-9]', '', 'g')) not between 10 and 15 then
    raise exception 'WhatsApp inválido.';
  end if;
  if coalesce(array_length(p_photos, 1), 0) > 10 then
    raise exception 'O limite é 10 fotos.';
  end if;
  if p_token is null or char_length(p_token) < 24 then
    raise exception 'Código de gerenciamento inválido.';
  end if;

  insert into public.listings (id, name, description, price, whatsapp, category, photos)
  values (
    new_id, trim(p_name), trim(p_description), p_price,
    regexp_replace(p_whatsapp, '[^0-9]', '', 'g'),
    coalesce(nullif(trim(p_category), ''), 'Outros'),
    coalesce(p_photos, '{}')
  );

  insert into public.listing_owner_tokens (listing_id, token)
  values (new_id, p_token);

  return new_id;
end;
$$;

create or replace function public.manage_listing(
  p_id uuid,
  p_token text,
  p_action text,
  p_status text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_token is null or not exists (
    select 1 from public.listing_owner_tokens
    where listing_id = p_id and token = p_token
  ) then
    raise exception 'Código de gerenciamento incorreto.';
  end if;

  if p_action = 'remover' then
    delete from public.listings where id = p_id;
    return true;
  elsif p_action = 'status' then
    if p_status not in ('disponível', 'esgotado', 'pausado') then
      raise exception 'Status inválido.';
    end if;
    update public.listings set status = p_status where id = p_id;
    return true;
  else
    raise exception 'Ação desconhecida.';
  end if;
end;
$$;

revoke all on function public.create_listing(text,text,numeric,text,text,text[],text) from public;
revoke all on function public.manage_listing(uuid,text,text,text) from public;
grant execute on function public.create_listing(text,text,numeric,text,text,text[],text) to anon, authenticated;
grant execute on function public.manage_listing(uuid,text,text,text) to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-photos', 'listing-photos', true, 5242880, array['image/jpeg'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can upload listing photos" on storage.objects;
create policy "Anyone can upload listing photos"
  on storage.objects for insert to anon
  with check (bucket_id = 'listing-photos');
