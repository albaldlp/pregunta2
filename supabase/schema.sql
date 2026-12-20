-- =====================================================================
--  LOS DE SIEMPRE · esquema de base de datos (Supabase / PostgreSQL)
--  Ejecútalo UNA vez en Supabase > SQL Editor. Es seguro repetirlo.
--
--  Seguridad:
--   * Las tablas tienen RLS activado y NINGUNA política: el navegador no puede
--     leer ni escribir nada directamente.
--   * Todo pasa por funciones (RPC) que validan el "token" secreto de cada
--     jugador. El token se guarda solo en su móvil.
--   * Los nombres y las fotos viven en la tabla `family`, solo accesible
--     mediante get_family(token), es decir, solo para quien está en una partida.
--   * El ranking global no se puede consultar hasta que la partida termina.
-- =====================================================================

create table if not exists family (
  id    smallint primary key,
  slug  text unique not null,
  name  text not null,
  photo text not null            -- data URL (jpeg en base64)
);

create table if not exists games (
  id         uuid primary key default gen_random_uuid(),
  code       text unique not null,
  status     text not null default 'lobby' check (status in ('lobby','voting','revealed','finished')),
  q_index    int  not null default 0,
  q_total    int  not null,
  created_at timestamptz not null default now()
);

create table if not exists players (
  id         uuid primary key default gen_random_uuid(),
  game_id    uuid not null references games(id) on delete cascade,
  token      uuid unique not null default gen_random_uuid(),
  family_id  smallint references family(id),
  is_admin   boolean not null default false,
  last_seen  timestamptz not null default now(),
  unique (game_id, family_id)
);

create table if not exists votes (
  game_id   uuid not null references games(id) on delete cascade,
  q_index   int  not null,
  player_id uuid not null references players(id) on delete cascade,
  target_id smallint not null references family(id),
  created_at timestamptz not null default now(),
  primary key (game_id, q_index, player_id)       -- un voto por jugador y pregunta
);

alter table family  enable row level security;
alter table games   enable row level security;
alter table players enable row level security;
alter table votes   enable row level security;
revoke all on family, games, players, votes from anon, authenticated;

-- ---------------------------------------------------------------------
create or replace function create_game(p_total int default 23) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_code text; v_game uuid; v_token uuid; v_i int;
  v_alpha text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if p_total < 1 or p_total > 100 then raise exception 'Número de preguntas no válido'; end if;
  delete from games where created_at < now() - interval '3 days';
  loop
    v_code := '';
    for v_i in 1..6 loop v_code := v_code || substr(v_alpha, 1 + floor(random() * 32)::int, 1); end loop;
    exit when not exists (select 1 from games where code = v_code);
  end loop;
  insert into games(code, q_total) values (v_code, p_total) returning id into v_game;
  insert into players(game_id, is_admin) values (v_game, true) returning token into v_token;
  return json_build_object('code', v_code, 'token', v_token);
end $$;

create or replace function join_game(p_code text) returns json
language plpgsql security definer set search_path = public as $$
declare g games; v_token uuid;
begin
  select * into g from games where code = upper(trim(p_code));
  if not found then raise exception 'Código de partida no válido'; end if;
  if g.status = 'finished' then raise exception 'Esta partida ya ha terminado'; end if;
  delete from players where game_id = g.id and family_id is null and not is_admin and last_seen < now() - interval '1 hour';
  if (select count(*) from players where game_id = g.id and family_id is null and not is_admin) >= 30 then
    raise exception 'Demasiados intentos de entrada. Espera un momento.';
  end if;
  insert into players(game_id) values (g.id) returning token into v_token;
  return json_build_object('token', v_token);
end $$;

-- Elegir quién eres entre los 12. Si esa persona ya estaba dentro pero lleva
-- más de 45 s desconectada, este dispositivo toma el relevo (recuperación).
create or replace function choose_identity(p_token uuid, p_family smallint) returns json
language plpgsql security definer set search_path = public as $$
declare me players; o players;
begin
  select * into me from players where token = p_token;
  if not found then raise exception 'Sesión no válida'; end if;
  if me.family_id is not null then raise exception 'Ya has elegido quién eres'; end if;
  if not exists (select 1 from family where id = p_family) then raise exception 'Familiar no válido'; end if;
  select * into o from players where game_id = me.game_id and family_id = p_family;
  if found then
    if o.last_seen > now() - interval '45 seconds' then
      raise exception 'Esa persona ya está dentro de la partida';
    end if;
    delete from players where id = me.id;
    update players set token = p_token, last_seen = now(), is_admin = (o.is_admin or me.is_admin) where id = o.id;
  else
    update players set family_id = p_family, last_seen = now() where id = me.id;
  end if;
  return json_build_object('ok', true);
end $$;

create or replace function get_family(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from players where token = p_token) then raise exception 'Sesión no válida'; end if;
  return (select json_agg(json_build_object('id', id, 'name', name, 'photo', photo) order by id) from family);
end $$;

create or replace function get_state(p_token uuid) returns json
language plpgsql security definer set search_path = public as $$
declare me players; g games; v_cut timestamptz := now() - interval '45 seconds';
begin
  select * into me from players where token = p_token;
  if not found then return null; end if;
  update players set last_seen = now() where id = me.id;
  select * into g from games where id = me.game_id;
  return json_build_object(
    'game', json_build_object('id', g.id, 'code', g.code, 'status', g.status, 'q_index', g.q_index, 'q_total', g.q_total),
    'me', json_build_object('family_id', me.family_id, 'is_admin', me.is_admin),
    'players', (select coalesce(json_agg(json_build_object('family_id', p.family_id, 'is_admin', p.is_admin, 'online', p.last_seen > v_cut) order by p.family_id), '[]'::json)
                  from players p where p.game_id = g.id and p.family_id is not null),
    'admin_online', (select coalesce(bool_or(last_seen > v_cut), false) from players where game_id = g.id and is_admin),
    'voted_count', (select count(*) from votes where game_id = g.id and q_index = g.q_index),
    'my_vote', (select target_id from votes where game_id = g.id and q_index = g.q_index and player_id = me.id),
    -- resultados de la pregunta: SOLO cuando el admin ha cerrado la votación
    'results', case when g.status = 'revealed' then
      (select json_agg(json_build_object('family_id', f.id, 'votes', coalesce(c.n, 0)) order by f.id)
         from family f left join (select target_id, count(*) n from votes where game_id = g.id and q_index = g.q_index group by 1) c on c.target_id = f.id) end,
    -- ranking global: SOLO cuando la partida ha terminado
    'totals', case when g.status = 'finished' then
      (select json_agg(json_build_object('family_id', f.id, 'votes', coalesce(c.n, 0)) order by f.id)
         from family f left join (select target_id, count(*) n from votes where game_id = g.id group by 1) c on c.target_id = f.id) end
  );
end $$;

create or replace function start_game(p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me players;
begin
  select * into me from players where token = p_token and is_admin;
  if not found then raise exception 'Solo el administrador puede hacer esto'; end if;
  if me.family_id is null then raise exception 'Elige primero quién eres'; end if;
  if (select count(*) from players where game_id = me.game_id and family_id is not null) < 2 then
    raise exception 'Hacen falta al menos 2 jugadores';
  end if;
  update games set status = 'voting', q_index = 0 where id = me.game_id and status = 'lobby';
end $$;

create or replace function cast_vote(p_token uuid, p_target smallint) returns void
language plpgsql security definer set search_path = public as $$
declare me players; g games;
begin
  select * into me from players where token = p_token;
  if not found or me.family_id is null then raise exception 'Sesión no válida'; end if;
  select * into g from games where id = me.game_id for share;
  if g.status <> 'voting' then raise exception 'La votación no está abierta'; end if;
  if not exists (select 1 from family where id = p_target) then raise exception 'Familiar no válido'; end if;
  begin
    insert into votes(game_id, q_index, player_id, target_id) values (g.id, g.q_index, me.id, p_target);
  exception when unique_violation then
    raise exception 'Ya has votado en esta pregunta';
  end;
end $$;

create or replace function close_voting(p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me players;
begin
  select * into me from players where token = p_token and is_admin;
  if not found then raise exception 'Solo el administrador puede hacer esto'; end if;
  update games set status = 'revealed' where id = me.game_id and status = 'voting';
end $$;

create or replace function next_question(p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me players;
begin
  select * into me from players where token = p_token and is_admin;
  if not found then raise exception 'Solo el administrador puede hacer esto'; end if;
  update games
     set status  = case when q_index + 1 >= q_total then 'finished' else 'voting' end,
         q_index = case when q_index + 1 >= q_total then q_index else q_index + 1 end
   where id = me.game_id and status = 'revealed';
end $$;

-- El admin puede liberar una plaza (por ejemplo, si alguien ajeno la ocupa).
create or replace function kick_player(p_token uuid, p_family smallint) returns void
language plpgsql security definer set search_path = public as $$
declare me players;
begin
  select * into me from players where token = p_token and is_admin;
  if not found then raise exception 'Solo el administrador puede hacer esto'; end if;
  delete from players where game_id = me.game_id and family_id = p_family and not is_admin;
end $$;

-- Permisos: la web (rol anon) solo puede llamar a estas funciones.
revoke execute on all functions in schema public from public;
grant execute on function create_game(int), join_game(text), choose_identity(uuid, smallint), get_family(uuid),
  get_state(uuid), start_game(uuid), cast_vote(uuid, smallint), close_voting(uuid), next_question(uuid),
  kick_player(uuid, smallint) to anon, authenticated;
