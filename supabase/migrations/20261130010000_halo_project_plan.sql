alter table public.halo_launch_dashboard
  drop constraint halo_launch_dashboard_id_check,
  add constraint halo_launch_dashboard_id_check check (id in ('overview', 'project-plan'));
