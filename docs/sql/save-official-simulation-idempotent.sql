-- Additive RPC, preserving the original endpoint for rollback and older clients.
create or replace function public.save_official_simulation_idempotent(
  p_user_id uuid, p_name text, p_input jsonb, p_result jsonb,
  p_execution jsonb, p_request_id uuid, p_mode text
) returns table(id uuid, created_at timestamptz, result jsonb, execution jsonb, replayed boolean)
language plpgsql security invoker set search_path = '' as $function$
declare existing public.simulations%rowtype; inserted_id uuid; inserted_at timestamptz; stamped jsonb;
begin
  if p_request_id is null or p_mode is null or p_mode not in ('v2','sc','legacy')
     or p_execution->>'source' is distinct from 'official_server'
     or p_execution->>'id' is null
     or jsonb_typeof(p_input) is distinct from 'object'
     or jsonb_typeof(p_result) is distinct from 'object' then
    raise exception 'invalid_execution';
  end if;
  -- Same per-account lock used by the original RPC, before checking quota.
  perform 1 from public.profiles p where p.id=p_user_id for update;
  if not found then raise exception 'profile_missing'; end if;
  select s.* into existing from public.simulations s
    where s.user_id=p_user_id and s.server_execution->>'requestId'=p_request_id::text;
  if found then
    if existing.input is distinct from p_input or existing.name is distinct from left(p_name,200)
       or existing.server_execution->>'requestMode' is distinct from p_mode then
      raise exception 'idempotency_conflict';
    end if;
    return query select existing.id,existing.created_at,existing.result,existing.server_execution,true;
    return;
  end if;
  stamped := p_execution || jsonb_build_object('requestId',p_request_id::text,'requestMode',p_mode);
  select s.id,s.created_at into inserted_id,inserted_at
    from public.save_official_simulation(p_user_id,p_name,p_input,p_result,stamped) s;
  return query select inserted_id,inserted_at,p_result,stamped,false;
end;
$function$;
revoke all on function public.save_official_simulation_idempotent(uuid,text,jsonb,jsonb,jsonb,uuid,text) from public,anon,authenticated;
grant execute on function public.save_official_simulation_idempotent(uuid,text,jsonb,jsonb,jsonb,uuid,text) to service_role;
