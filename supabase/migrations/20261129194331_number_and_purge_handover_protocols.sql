begin;

create schema if not exists private;

create table private.handover_number_counters (
  user_id uuid not null references auth.users (id) on delete cascade,
  protocol_year integer not null,
  last_sequence bigint not null,
  primary key (user_id, protocol_year)
);

alter table private.handover_number_counters enable row level security;
revoke all on private.handover_number_counters from public, anon, authenticated;

create function public.reserve_handover_number(p_year integer)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  saved_sequence bigint;
  assigned_sequence bigint;
begin
  if owner_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_year is null or p_year not between 1000 and 9999 then
    raise exception 'Invalid protocol numbering arguments' using errcode = '22023';
  end if;

  select max(substring(btrim(numbers.protocol_number)
    from ('(?i)^PP-' || p_year || '-([0-9]{1,15})$'))::bigint)
  into saved_sequence
  from (
    select protocol.full_data ->> 'number' as protocol_number
    from public.handover_protocols as protocol where protocol.user_id = owner_id
    union all
    select offer.full_data ->> 'number'
    from public.offers as offer
    where offer.user_id = owner_id and offer.full_data ->> 'kind' = 'HANDOVER_PROTOCOL'
    union all
    select item.protocol ->> 'number'
    from public.offers as offer
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(offer.full_data -> 'handoverProtocols') = 'array'
        then offer.full_data -> 'handoverProtocols' else '[]'::jsonb end
    ) as item(protocol)
    where offer.user_id = owner_id
  ) as numbers;

  insert into private.handover_number_counters as counter (user_id, protocol_year, last_sequence)
  values (owner_id, p_year, coalesce(saved_sequence, 0) + 1)
  on conflict (user_id, protocol_year) do update
  set last_sequence = greatest(counter.last_sequence + 1, excluded.last_sequence)
  returning last_sequence into assigned_sequence;

  return assigned_sequence;
end;
$$;

create function public.purge_handover_protocol(p_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  document jsonb;
  legacy_status text;
  number_parts text[];
begin
  if owner_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select protocol.full_data into document
  from public.handover_protocols as protocol
  where protocol.user_id = owner_id and protocol.id = p_id
  for update;

  if found then
    if nullif(document ->> 'deletedAt', '') is null then
      return false;
    end if;
  else
    -- Legacy protocols could be stored as separate offer rows or embedded in offers.
    select offer.full_data, offer.status into document, legacy_status
    from public.offers as offer
    where offer.user_id = owner_id and offer.id::text = p_id
      and offer.full_data ->> 'kind' = 'HANDOVER_PROTOCOL'
    for update;

    if found then
      if legacy_status is distinct from 'DELETED' then
        return false;
      end if;
    else
      select item.protocol into document
      from public.offers as offer
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof(offer.full_data -> 'handoverProtocols') = 'array'
          then offer.full_data -> 'handoverProtocols' else '[]'::jsonb end
      ) as item(protocol)
      where offer.user_id = owner_id and item.protocol ->> 'id' = p_id
        and nullif(item.protocol ->> 'deletedAt', '') is not null
      limit 1
      for update of offer;
    end if;
    if document is null then
      return false;
    end if;
  end if;

  -- Keep the assigned number even after deleting the last document in the series.
  number_parts := regexp_match(btrim(document ->> 'number'), '^PP-([0-9]{4})-([0-9]{1,15})$', 'i');
  if number_parts is not null then
    insert into private.handover_number_counters as counter (user_id, protocol_year, last_sequence)
    values (owner_id, number_parts[1]::integer, number_parts[2]::bigint)
    on conflict (user_id, protocol_year) do update
    set last_sequence = greatest(counter.last_sequence, excluded.last_sequence);
  end if;

  delete from public.handover_protocols
  where user_id = owner_id and id = p_id;

  delete from public.offers
  where user_id = owner_id and id::text = p_id and full_data ->> 'kind' = 'HANDOVER_PROTOCOL';

  update public.offers as offer
  set full_data = jsonb_set(offer.full_data, '{handoverProtocols}', (
    select coalesce(jsonb_agg(item.protocol order by item.position), '[]'::jsonb)
    from jsonb_array_elements(offer.full_data -> 'handoverProtocols') with ordinality as item(protocol, position)
    where item.protocol ->> 'id' is distinct from p_id
  ))
  where offer.user_id = owner_id
    and jsonb_typeof(offer.full_data -> 'handoverProtocols') = 'array'
    and offer.full_data -> 'handoverProtocols' @> jsonb_build_array(jsonb_build_object('id', p_id));

  return true;
end;
$$;

revoke execute on function public.reserve_handover_number(integer) from public, anon, authenticated;
revoke execute on function public.purge_handover_protocol(text) from public, anon, authenticated;
grant execute on function public.reserve_handover_number(integer) to authenticated;
grant execute on function public.purge_handover_protocol(text) to authenticated;

notify pgrst, 'reload schema';

commit;
