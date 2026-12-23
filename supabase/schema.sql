-- =====================================================================
--  LOS DE SIEMPRE · esquema de base de datos (Supabase / PostgreSQL)
--  Ejecútalo en Supabase > SQL Editor. Es seguro repetirlo y también
--  sirve para actualizar una instalación anterior sin borrar partidas.
--
--  Seguridad:
--   * Las tablas tienen RLS activado y NINGUNA política: el navegador no puede
--     leer ni escribir nada directamente.
--   * Todo pasa por funciones (RPC) que validan el "token" secreto de cada
--     jugador. El token se guarda solo en su móvil.
--   * Los nombres y las fotos viven en la tabla `family`, solo accesible
--     mediante get_family(token), es decir, solo para quien está en una partida.
--   * Los resultados y quién ha votado a quién no se entregan hasta que
--     termina la cuenta atrás de revelación.
--   * El ranking global no se puede consultar hasta el final. Los votos de
--     la carta «Al revés» y los votos extra del duelo no cuentan en él.
-- =====================================================================

create table if not exists family (
  id    smallint primary key,
  slug  text unique not null,
  name  text not null,
  photo text not null            -- data URL (jpeg en base64)
);

create table if not exists games (
  id             uuid primary key default gen_random_uuid(),
  code           text unique not null,
  status         text not null default 'lobby',
  q_index        int  not null default 0,
  q_total        int  not null,
  created_at     timestamptz not null default now(),
  reveal_at      timestamptz,
  duel_finalists smallint[] not null default '{}'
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

-- Preguntas propuestas por la familia en la sala de espera. La autoría
-- nunca se devuelve al navegador: el administrador solo ve texto y estado.
create table if not exists family_questions (
  id           uuid primary key default gen_random_uuid(),
  game_id      uuid not null references games(id) on delete cascade,
  player_id    uuid not null references players(id) on delete cascade,
  text         text not null check (char_length(text) between 5 and 140),
  status       text not null default 'pending'
               check (status in ('pending', 'approved', 'rejected', 'used')),
  used_q_index int,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (game_id, player_id)                     -- una propuesta por jugador
);

-- Carta especial asignada a cada ronda múltiplo de cinco. Se decide al
-- empezar la partida y queda guardada para que todos vean la misma.
create table if not exists game_rounds (
  game_id            uuid not null references games(id) on delete cascade,
  q_index            int  not null check (q_index >= 0),
  card_type          text not null
                     check (card_type in ('reverse', 'imitation', 'anecdote', 'duel', 'family')),
  question_text      text,
  family_question_id uuid unique references family_questions(id) on delete set null,
  primary key (game_id, q_index)
);

-- La antigua carta de imitación ya no se usa: si una partida creada antes
-- la tenía asignada, pasa a ser «Prueba viviente» (anecdote).
update game_rounds set card_type = 'anecdote' where card_type = 'imitation';

create table if not exists confessions (
  game_id    uuid not null references games(id) on delete cascade,
  q_index    int  not null,
  player_id  uuid not null references players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (game_id, q_index, player_id)       -- un «Yo también» por jugador
);

create table if not exists duel_votes (
  game_id    uuid not null references games(id) on delete cascade,
  q_index    int  not null,
  player_id  uuid not null references players(id) on delete cascade,
  target_id  smallint not null references family(id),
  created_at timestamptz not null default now(),
  primary key (game_id, q_index, player_id)       -- un voto de duelo por jugador
);

-- Migración de instalaciones anteriores.
alter table games add column if not exists reveal_at timestamptz;
alter table games add column if not exists duel_finalists smallint[] not null default '{}';
alter table games drop constraint if exists games_status_check;
alter table games add constraint games_status_check check (status in (
  'lobby', 'card', 'voting', 'revealing', 'revealed',
  'duel_voting', 'duel_revealing', 'duel_revealed', 'finished'
));

create index if not exists family_questions_game_status_idx
  on family_questions(game_id, status);
create index if not exists confessions_game_q_idx
  on confessions(game_id, q_index);
create index if not exists duel_votes_game_q_idx
  on duel_votes(game_id, q_index);

alter table family           enable row level security;
alter table games            enable row level security;
alter table players          enable row level security;
alter table votes            enable row level security;
alter table family_questions enable row level security;
alter table game_rounds      enable row level security;
alter table confessions      enable row level security;
alter table duel_votes       enable row level security;
revoke all on family, games, players, votes, family_questions,
  game_rounds, confessions, duel_votes from anon, authenticated;

-- ---------------------------------------------------------------------
create or replace function create_game(p_total int default 24) returns json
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
declare
  me players; g games;
  v_now timestamptz := now();
  v_cut timestamptz := now() - interval '45 seconds';
  v_card text; v_question text;
begin
  select * into me from players where token = p_token;
  if not found then return null; end if;
  update players set last_seen = now() where id = me.id;

  select * into g from games where id = me.game_id for update;

  -- La revelación termina en el servidor: antes de ese instante no se
  -- entregan resultados ni el detalle de quién ha votado a quién.
  if g.status in ('revealing', 'duel_revealing')
     and g.reveal_at is not null and g.reveal_at <= v_now then
    update games
       set status = case when g.status = 'revealing' then 'revealed' else 'duel_revealed' end,
           reveal_at = null
     where id = g.id;
    select * into g from games where id = g.id;
  end if;

  select card_type, question_text into v_card, v_question
    from game_rounds
   where game_id = g.id and q_index = g.q_index;

  return json_build_object(
    'server_now', v_now,
    'game', json_build_object(
      'id', g.id, 'code', g.code, 'status', g.status,
      'q_index', g.q_index, 'q_total', g.q_total,
      'reveal_at', g.reveal_at,
      'duel_finalists', coalesce(to_json(g.duel_finalists), '[]'::json),
      'current_card', v_card,
      'current_question', v_question
    ),
    'me', json_build_object('family_id', me.family_id, 'is_admin', me.is_admin),
    'players', (select coalesce(json_agg(json_build_object('family_id', p.family_id, 'is_admin', p.is_admin, 'online', p.last_seen > v_cut) order by p.family_id), '[]'::json)
                  from players p where p.game_id = g.id and p.family_id is not null),
    'admin_online', (select coalesce(bool_or(last_seen > v_cut), false) from players where game_id = g.id and is_admin),
    'voted_count', case
      when g.status in ('duel_voting', 'duel_revealing', 'duel_revealed')
        then (select count(*) from duel_votes where game_id = g.id and q_index = g.q_index)
      else (select count(*) from votes where game_id = g.id and q_index = g.q_index)
    end,
    'main_voted_count', (select count(*) from votes where game_id = g.id and q_index = g.q_index),
    'duel_voted_count', (select count(*) from duel_votes where game_id = g.id and q_index = g.q_index),
    'my_vote', case
      when g.status in ('duel_voting', 'duel_revealing', 'duel_revealed')
        then (select target_id from duel_votes where game_id = g.id and q_index = g.q_index and player_id = me.id)
      else (select target_id from votes where game_id = g.id and q_index = g.q_index and player_id = me.id)
    end,
    'my_main_vote', (select target_id from votes where game_id = g.id and q_index = g.q_index and player_id = me.id),
    'my_duel_vote', (select target_id from duel_votes where game_id = g.id and q_index = g.q_index and player_id = me.id),

    -- Pregunta familiar propia y lista de moderación sin autoría.
    'my_family_question', case when g.status = 'lobby' then
      (select json_build_object('text', text, 'status', status)
         from family_questions where game_id = g.id and player_id = me.id) end,
    'family_questions_admin', case when g.status = 'lobby' and me.is_admin then
      (select coalesce(json_agg(json_build_object('id', id, 'text', text, 'status', status) order by created_at), '[]'::json)
         from family_questions where game_id = g.id) end,
    'approved_family_questions', (select count(*) from family_questions
                                   where game_id = g.id and status = 'approved'),

    -- Resultados principales: solo tras la revelación. Incluyen votantes.
    'results', case when g.status in ('revealed', 'duel_voting', 'duel_revealing', 'duel_revealed') then
      (select json_agg(json_build_object(
                'family_id', f.id,
                'votes', coalesce(c.n, 0),
                'voters', coalesce(c.voters, '[]'::json)
              ) order by f.id)
         from family f
         left join (
           select v.target_id, count(*) n,
                  json_agg(p.family_id order by p.family_id) voters
             from votes v
             join players p on p.id = v.player_id
            where v.game_id = g.id and v.q_index = g.q_index
            group by v.target_id
         ) c on c.target_id = f.id) end,

    -- Resultado del duelo: solo tras su propia revelación.
    'duel_results', case when g.status = 'duel_revealed' then
      (select json_agg(json_build_object(
                'family_id', f.id,
                'votes', coalesce(c.n, 0),
                'voters', coalesce(c.voters, '[]'::json)
              ) order by f.id)
         from family f
         left join (
           select v.target_id, count(*) n,
                  json_agg(p.family_id order by p.family_id) voters
             from duel_votes v
             join players p on p.id = v.player_id
            where v.game_id = g.id and v.q_index = g.q_index
            group by v.target_id
         ) c on c.target_id = f.id) end,

    'confessions', case when g.status in ('revealed', 'duel_voting', 'duel_revealing', 'duel_revealed') then
      (select coalesce(json_agg(p.family_id order by c.created_at), '[]'::json)
         from confessions c
         join players p on p.id = c.player_id
        where c.game_id = g.id and c.q_index = g.q_index) end,
    'my_confession', exists (
      select 1 from confessions
       where game_id = g.id and q_index = g.q_index and player_id = me.id
    ),

    -- Ranking global: solo al terminar. «Al revés» no suma; el duelo tampoco
    -- porque sus votos viven en otra tabla.
    'totals', case when g.status = 'finished' then
      (select json_agg(json_build_object('family_id', f.id, 'votes', coalesce(c.n, 0)) order by f.id)
         from family f
         left join (
           select v.target_id, count(*) n
             from votes v
             left join game_rounds r
               on r.game_id = v.game_id and r.q_index = v.q_index
            where v.game_id = g.id
              and coalesce(r.card_type, '') <> 'reverse'
            group by v.target_id
         ) c on c.target_id = f.id) end
  );
end $$;

create or replace function submit_family_question(p_token uuid, p_text text) returns json
language plpgsql security definer set search_path = public as $$
declare me players; g games; v_text text; v_id uuid;
begin
  select * into me from players where token = p_token;
  if not found or me.family_id is null then raise exception 'Sesión no válida'; end if;
  select * into g from games where id = me.game_id for share;
  if g.status <> 'lobby' then raise exception 'Las preguntas familiares solo se proponen antes de empezar'; end if;

  v_text := regexp_replace(trim(coalesce(p_text, '')), '\s+', ' ', 'g');
  if char_length(v_text) < 5 then raise exception 'La pregunta es demasiado corta'; end if;
  if left(v_text, 1) <> '¿' then v_text := '¿' || v_text; end if;
  if right(v_text, 1) <> '?' then v_text := v_text || '?'; end if;
  if char_length(v_text) > 140 then raise exception 'La pregunta no puede superar 140 caracteres'; end if;

  insert into family_questions(game_id, player_id, text)
  values (g.id, me.id, v_text)
  on conflict (game_id, player_id) do update
    set text = excluded.text, status = 'pending', used_q_index = null, updated_at = now()
    where family_questions.status <> 'used'
  returning id into v_id;

  if v_id is null then raise exception 'Tu pregunta ya se ha usado en esta partida'; end if;
  return json_build_object('ok', true, 'text', v_text, 'status', 'pending');
end $$;

create or replace function delete_family_question(p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me players; g games;
begin
  select * into me from players where token = p_token;
  if not found or me.family_id is null then raise exception 'Sesión no válida'; end if;
  select * into g from games where id = me.game_id for share;
  if g.status <> 'lobby' then raise exception 'La partida ya ha empezado'; end if;
  delete from family_questions
   where game_id = g.id and player_id = me.id and status <> 'used';
end $$;

create or replace function moderate_family_question(p_token uuid, p_id uuid, p_approved boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me players; g games;
begin
  select * into me from players where token = p_token and is_admin;
  if not found then raise exception 'Solo el administrador puede hacer esto'; end if;
  select * into g from games where id = me.game_id for share;
  if g.status <> 'lobby' then raise exception 'La partida ya ha empezado'; end if;
  update family_questions
     set status = case when p_approved then 'approved' else 'rejected' end,
         updated_at = now()
   where id = p_id and game_id = g.id
     and status in ('pending', 'approved', 'rejected');
  if not found then raise exception 'Pregunta no encontrada'; end if;
end $$;

create or replace function start_game(p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  me players; g games;
  v_q int; v_deck text[] := '{}'; v_pos int := 1;
  v_card text; v_question text; v_fq family_questions;
begin
  select * into me from players where token = p_token and is_admin;
  if not found then raise exception 'Solo el administrador puede hacer esto'; end if;
  if me.family_id is null then raise exception 'Elige primero quién eres'; end if;
  select * into g from games where id = me.game_id for update;
  if g.status <> 'lobby' then raise exception 'La partida ya ha empezado'; end if;
  if (select count(*) from players where game_id = g.id and family_id is not null) < 2 then
    raise exception 'Hacen falta al menos 2 jugadores';
  end if;

  delete from game_rounds where game_id = g.id;

  -- Cartas en las preguntas 5, 10, 15... sin repetir hasta agotar el mazo.
  for v_q in select generate_series(4, g.q_total - 1, 5) loop
    if v_pos > coalesce(array_length(v_deck, 1), 0) then
      select array_agg(card order by random()) into v_deck
        from (
          select unnest(array['reverse', 'anecdote', 'duel']) as card
          union all
          select 'family'
           where exists (
             select 1 from family_questions
              where game_id = g.id and status = 'approved'
           )
        ) deck;
      v_pos := 1;
    end if;

    v_card := v_deck[v_pos];
    v_pos := v_pos + 1;
    v_question := null;
    v_fq := null;

    if v_card = 'family' then
      select * into v_fq
        from family_questions
       where game_id = g.id and status = 'approved'
       order by random()
       limit 1
       for update;
      if not found then
        v_card := (array['reverse', 'anecdote', 'duel'])
                  [1 + floor(random() * 3)::int];
      else
        update family_questions
           set status = 'used', used_q_index = v_q, updated_at = now()
         where id = v_fq.id;
        v_question := v_fq.text;
      end if;
    end if;

    insert into game_rounds(game_id, q_index, card_type, question_text, family_question_id)
    values (g.id, v_q, v_card, v_question, v_fq.id);
  end loop;

  update games
     set status = 'voting', q_index = 0, reveal_at = null, duel_finalists = '{}'
   where id = g.id;
end $$;

create or replace function begin_round(p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me players;
begin
  select * into me from players where token = p_token and is_admin;
  if not found then raise exception 'Solo el administrador puede hacer esto'; end if;
  update games set status = 'voting'
   where id = me.game_id and status = 'card';
  if not found then raise exception 'Esta ronda ya ha empezado'; end if;
end $$;

create or replace function cast_vote(p_token uuid, p_target smallint) returns void
language plpgsql security definer set search_path = public as $$
declare me players; g games;
begin
  select * into me from players where token = p_token;
  if not found or me.family_id is null then raise exception 'Sesión no válida'; end if;
  select * into g from games where id = me.game_id for share;
  if g.status = 'card' then raise exception 'El administrador aún no ha abierto esta ronda'; end if;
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
declare me players; g games;
begin
  select * into me from players where token = p_token and is_admin;
  if not found then raise exception 'Solo el administrador puede hacer esto'; end if;
  select * into g from games where id = me.game_id for update;
  if g.status <> 'voting' then raise exception 'La votación ya está cerrada'; end if;
  update games
     set status = 'revealing', reveal_at = now() + interval '4 seconds'
   where id = g.id;
end $$;

create or replace function skip_reveal(p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me players; g games;
begin
  select * into me from players where token = p_token and is_admin;
  if not found then raise exception 'Solo el administrador puede hacer esto'; end if;
  select * into g from games where id = me.game_id for update;
  if g.status not in ('revealing', 'duel_revealing') then
    raise exception 'Ahora no hay ninguna revelación en curso';
  end if;
  update games
     set status = case when g.status = 'revealing' then 'revealed' else 'duel_revealed' end,
         reveal_at = null
   where id = g.id;
end $$;

create or replace function toggle_confession(p_token uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare me players; g games;
begin
  select * into me from players where token = p_token;
  if not found or me.family_id is null then raise exception 'Sesión no válida'; end if;
  select * into g from games where id = me.game_id for update;

  if g.status in ('revealing', 'duel_revealing')
     and g.reveal_at is not null and g.reveal_at <= now() then
    update games
       set status = case when g.status = 'revealing' then 'revealed' else 'duel_revealed' end,
           reveal_at = null
     where id = g.id;
    select * into g from games where id = g.id;
  end if;

  if g.status not in ('revealed', 'duel_voting', 'duel_revealing', 'duel_revealed') then
    raise exception 'Todavía no se puede confesar en esta ronda';
  end if;

  if exists (
    select 1 from confessions
     where game_id = g.id and q_index = g.q_index and player_id = me.id
  ) then
    delete from confessions
     where game_id = g.id and q_index = g.q_index and player_id = me.id;
    return false;
  end if;

  insert into confessions(game_id, q_index, player_id)
  values (g.id, g.q_index, me.id);
  return true;
end $$;

create or replace function open_duel(p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  me players; g games; v_card text; v_finalists smallint[];
begin
  select * into me from players where token = p_token and is_admin;
  if not found then raise exception 'Solo el administrador puede hacer esto'; end if;
  select * into g from games where id = me.game_id for update;
  if g.status <> 'revealed' then raise exception 'El duelo solo puede abrirse tras revelar el resultado'; end if;

  select card_type into v_card
    from game_rounds
   where game_id = g.id and q_index = g.q_index;
  if coalesce(v_card, '') <> 'duel' then raise exception 'Esta ronda no es de duelo'; end if;

  with counts as (
    select f.id, count(v.player_id) as n
      from family f
      left join votes v
        on v.game_id = g.id and v.q_index = g.q_index and v.target_id = f.id
     group by f.id
  ), ranked as (
    select id, n, dense_rank() over (order by n desc) as r
      from counts
     where n > 0
  )
  select case
           when count(*) filter (where r = 1) > 1
             then array_agg(id order by id) filter (where r = 1)
           else array_agg(id order by id) filter (where r <= 2)
         end
    into v_finalists
    from ranked;

  if coalesce(array_length(v_finalists, 1), 0) < 2 then
    raise exception 'No hay suficientes personas votadas para hacer el duelo';
  end if;

  update games
     set status = 'duel_voting', duel_finalists = v_finalists, reveal_at = null
   where id = g.id;
end $$;

create or replace function cast_duel_vote(p_token uuid, p_target smallint) returns void
language plpgsql security definer set search_path = public as $$
declare me players; g games;
begin
  select * into me from players where token = p_token;
  if not found or me.family_id is null then raise exception 'Sesión no válida'; end if;
  select * into g from games where id = me.game_id for share;
  if g.status <> 'duel_voting' then raise exception 'La votación del duelo no está abierta'; end if;
  if not (p_target = any(g.duel_finalists)) then
    raise exception 'Solo puedes votar a una persona finalista del duelo';
  end if;
  begin
    insert into duel_votes(game_id, q_index, player_id, target_id)
    values (g.id, g.q_index, me.id, p_target);
  exception when unique_violation then
    raise exception 'Ya has votado en el duelo';
  end;
end $$;

create or replace function close_duel(p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me players; g games;
begin
  select * into me from players where token = p_token and is_admin;
  if not found then raise exception 'Solo el administrador puede hacer esto'; end if;
  select * into g from games where id = me.game_id for update;
  if g.status <> 'duel_voting' then raise exception 'El duelo ya está cerrado'; end if;
  update games
     set status = 'duel_revealing', reveal_at = now() + interval '2.5 seconds'
   where id = g.id;
end $$;

create or replace function next_question(p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me players; g games; v_next int;
begin
  select * into me from players where token = p_token and is_admin;
  if not found then raise exception 'Solo el administrador puede hacer esto'; end if;
  select * into g from games where id = me.game_id for update;

  if g.status in ('revealing', 'duel_revealing')
     and g.reveal_at is not null and g.reveal_at <= now() then
    update games
       set status = case when g.status = 'revealing' then 'revealed' else 'duel_revealed' end,
           reveal_at = null
     where id = g.id;
    select * into g from games where id = g.id;
  end if;

  if g.status not in ('revealed', 'duel_revealed') then
    raise exception 'Todavía no se puede pasar a la siguiente pregunta';
  end if;

  if g.q_index + 1 >= g.q_total then
    update games
       set status = 'finished', reveal_at = null, duel_finalists = '{}'
     where id = g.id;
  else
    v_next := g.q_index + 1;
    update games
       set q_index = v_next,
           status = case
             when exists (
               select 1 from game_rounds
                where game_id = g.id and q_index = v_next
             ) then 'card'
             else 'voting'
           end,
           reveal_at = null,
           duel_finalists = '{}'
     where id = g.id;
  end if;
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
grant execute on function
  create_game(int), join_game(text), choose_identity(uuid, smallint),
  get_family(uuid), get_state(uuid),
  submit_family_question(uuid, text), delete_family_question(uuid),
  moderate_family_question(uuid, uuid, boolean),
  start_game(uuid), begin_round(uuid), cast_vote(uuid, smallint),
  close_voting(uuid), skip_reveal(uuid), toggle_confession(uuid),
  open_duel(uuid), cast_duel_vote(uuid, smallint), close_duel(uuid),
  next_question(uuid), kick_player(uuid, smallint)
to anon, authenticated;
