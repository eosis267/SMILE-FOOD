-- ============================================================================
-- SMILE FOOD: Persistent Multi-Role Notifications & Realtime Sync
-- Supabase Postgres Migration: 20261128000000_notifications_realtime.sql
-- ============================================================================

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid references public.profiles(id) on delete cascade,
  recipient_role text not null check (recipient_role in ('customer', 'vendor', 'rider', 'courier', 'admin')),
  order_id text references public.orders(id) on delete cascade,
  type text not null default 'order',
  title text not null,
  message text not null,
  status_tag text not null default 'info' check (status_tag in ('success', 'warning', 'error', 'info')),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_role_read_created
  on public.notifications (recipient_role, is_read, created_at desc);

create index if not exists idx_notifications_recipient_id
  on public.notifications (recipient_id, created_at desc);

alter table public.notifications enable row level security;

create policy "Users can view own or role-targeted notifications"
  on public.notifications for select
  using (
    auth.uid() = recipient_id
    or exists (
      select 1 from public.profiles
      where id = auth.uid()
        and (
          role::text = recipient_role
          or (role = 'courier' and recipient_role = 'rider')
          or role = 'admin'
        )
    )
  );

create policy "Authenticated users can insert lifecycle notifications"
  on public.notifications for insert
  with check (auth.role() = 'authenticated');

create policy "Users can mark their notifications as read"
  on public.notifications for update
  using (
    auth.uid() = recipient_id
    or exists (
      select 1 from public.profiles
      where id = auth.uid()
        and (
          role::text = recipient_role
          or (role = 'courier' and recipient_role = 'rider')
          or role = 'admin'
        )
    )
  );

-- Enable Realtime postgres_changes for notifications table
alter publication supabase_realtime add table public.notifications;
