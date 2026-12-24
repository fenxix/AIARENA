create table public.profiles (id uuid primary key references auth.users on delete cascade, nickname text not null check (char_length(nickname) between 2 and 20));
create table public.rooms (id uuid primary key default gen_random_uuid(), code text not null unique, host uuid not null references auth.users on delete cascade, guest uuid references auth.users on delete set null, created_at timestamptz not null default now());
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
create policy "read profiles" on public.profiles for select to authenticated using (true);
create policy "add own profile" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "edit own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "members read room" on public.rooms for select to authenticated using (auth.uid() in (host, guest));
-- комнаты меняются только этими функциями
create function public.create_room() returns public.rooms language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  if auth.uid() is null then raise exception 'Нужен вход'; end if;
  delete from rooms where host = auth.uid() or created_at < now() - interval '1 day';
  loop
    begin
      insert into rooms (code, host) values (lpad(floor(random() * 1000000)::int::text, 6, '0'), auth.uid()) returning * into r;
      return r;
    exception when unique_violation then null;
    end;
  end loop;
end $$;
create function public.join_room(p_code text) returns public.rooms language plpgsql security definer set search_path = public as $$
declare r rooms;
begin
  if auth.uid() is null then raise exception 'Нужен вход'; end if;
  update rooms set guest = auth.uid() where code = p_code and host <> auth.uid() and (guest is null or guest = auth.uid()) returning * into r;
  if r.id is null then raise exception 'Комната не найдена или занята'; end if;
  return r;
end $$;
create function public.leave_room(p_id uuid) returns void language sql security definer set search_path = public as $$
  delete from rooms where id = p_id and host = auth.uid();
  update rooms set guest = null where id = p_id and guest = auth.uid();
$$;
revoke execute on function public.create_room(), public.join_room(text), public.leave_room(uuid) from public, anon;
grant execute on function public.create_room(), public.join_room(text), public.leave_room(uuid) to authenticated;

-- Права на таблицы (без них: permission denied for table profiles)
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.rooms to authenticated;
