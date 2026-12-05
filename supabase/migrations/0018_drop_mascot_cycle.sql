-- Drop continuous shape-cycle; mascot is refresh or fixed only.
update public.profiles
set mascot_mode = 'refresh'
where mascot_mode = 'cycle';

alter table public.profiles
  alter column mascot_mode set default 'refresh';

alter table public.profiles
  drop constraint if exists profiles_mascot_mode_check;

alter table public.profiles
  add constraint profiles_mascot_mode_check
    check (mascot_mode in ('refresh', 'fixed'));
