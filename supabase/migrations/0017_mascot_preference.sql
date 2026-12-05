-- Mascot face preference — separate from notes' default_shape.
-- cycle = morph through shapes; refresh = new random shape each load; fixed = mascot_shape.

alter table public.profiles
  add column if not exists mascot_mode text not null default 'cycle';

alter table public.profiles
  drop constraint if exists profiles_mascot_mode_check;

alter table public.profiles
  add constraint profiles_mascot_mode_check
    check (mascot_mode in ('cycle', 'refresh', 'fixed'));

alter table public.profiles
  add column if not exists mascot_shape text;

alter table public.profiles
  drop constraint if exists profiles_mascot_shape_check;

alter table public.profiles
  add constraint profiles_mascot_shape_check
    check (mascot_shape is null or mascot_shape in ('square', 'rounded', 'circle', 'heart', 'pill'));

grant update (mascot_mode, mascot_shape) on table public.profiles to authenticated;
