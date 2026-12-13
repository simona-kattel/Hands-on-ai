-- The existing 1-Day and 3-Day Hands On AI workshops are physical-class offerings.
-- Keep them out of the online checkout catalog while preserving code-based access.
update public.courses
set available_online = false,
    available_physical = true,
    updated_at = now()
where slug in ('1-day-hands-on-ai', '3-day-hands-on-ai')
  and duration_days in (1, 3);