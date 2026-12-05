-- Completing a workshop closes remaining unused codes while retaining all code
-- rows and their redemption history. Redeemed codes remain unchanged.
create or replace function public.revoke_unused_codes_for_completed_workshop()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.status = 'COMPLETED' and old.status is distinct from new.status then
    update public.course_access_codes
      set status = 'REVOKED'
      where workshop_id = new.id and status = 'UNUSED';
  end if;
  return new;
end $$;

create trigger workshop_completion_revoke_unused_codes
after update of status on public.school_workshops
for each row execute procedure public.revoke_unused_codes_for_completed_workshop();
