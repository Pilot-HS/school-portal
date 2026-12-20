create table if not exists public.inventory_categories (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null
);
create unique index if not exists inventory_categories_name_key on public.inventory_categories (name);

create table if not exists public.inventory_locations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  kind text not null default 'classroom'
);
create unique index if not exists inventory_locations_name_key on public.inventory_locations (name);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null,
  category_id uuid references public.inventory_categories(id) on delete set null,
  description text,
  price numeric not null default 0,
  unit text not null default 'pcs',
  quantity integer not null default 0 check (quantity >= 0),
  damaged_quantity integer not null default 0 check (damaged_quantity >= 0),
  low_stock_level integer not null default 5 check (low_stock_level >= 0),
  image_path text,
  is_active boolean not null default true
);
create unique index if not exists inventory_items_name_key on public.inventory_items (lower(name));
create index if not exists inventory_items_category_idx on public.inventory_items (category_id);

create table if not exists public.inventory_allocations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  item_id uuid not null references public.inventory_items(id) on delete cascade,
  location_id uuid not null references public.inventory_locations(id) on delete cascade,
  quantity integer not null default 0 check (quantity >= 0)
);
create unique index if not exists inventory_allocations_key on public.inventory_allocations (item_id, location_id);

create table if not exists public.inventory_issues (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  item_id uuid not null references public.inventory_items(id) on delete cascade,
  quantity integer not null check (quantity > 0),
  issued_to text not null,
  teacher_id uuid references public.teachers(id) on delete set null,
  department text,
  issued_date date not null default current_date,
  due_date date,
  returned_quantity integer not null default 0 check (returned_quantity >= 0),
  returned_date date,
  status text not null default 'issued',
  note text,
  issued_by uuid
);
create index if not exists inventory_issues_item_idx on public.inventory_issues (item_id);
create index if not exists inventory_issues_status_idx on public.inventory_issues (status);

create table if not exists public.inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  item_id uuid not null references public.inventory_items(id) on delete cascade,
  type text not null,
  quantity integer not null,
  unit_price numeric,
  party text,
  location_id uuid references public.inventory_locations(id) on delete set null,
  note text,
  balance_after integer,
  created_by uuid
);
create index if not exists inventory_transactions_item_idx on public.inventory_transactions (item_id);
create index if not exists inventory_transactions_created_idx on public.inventory_transactions (created_at desc);

alter table public.inventory_categories enable row level security;
alter table public.inventory_locations enable row level security;
alter table public.inventory_items enable row level security;
alter table public.inventory_allocations enable row level security;
alter table public.inventory_issues enable row level security;
alter table public.inventory_transactions enable row level security;

insert into public.inventory_categories (name) values
  ('Furniture'), ('Stationery'), ('IT Equipment'), ('Laboratory Equipment'),
  ('Sports Equipment'), ('Cleaning Supplies'), ('Library Items')
on conflict (name) do nothing;

insert into public.inventory_locations (name, kind) values
  ('Green Classroom', 'classroom'), ('Yellow Classroom', 'classroom'),
  ('Blue Classroom', 'classroom'), ('Purple Classroom', 'classroom'),
  ('Principal Office', 'office'), ('Admin Office', 'office'), ('Staff Room', 'office'),
  ('Computer Lab', 'laboratory'), ('Science Lab', 'laboratory'),
  ('Library', 'department'), ('Sports Department', 'department')
on conflict (name) do nothing;
