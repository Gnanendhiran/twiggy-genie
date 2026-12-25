-- Twiggy Genie — Supabase PostgreSQL Schema & Row Level Security (RLS)
-- Run this migration in the Supabase SQL Editor (or via supabase db push).

-- Enable pgcrypto for secure UUIDs if needed
create extension if not exists "pgcrypto";

-- 1. User Profiles (extends Supabase auth.users OR stores eval/local users)
create table if not exists public.users (
    id text primary key,
    auth_provider_id uuid unique, -- matches auth.users.id when signed in via Supabase Auth
    name text not null,
    email text unique not null,
    password_hash text not null default '',
    delivery_address text not null default '',
    city text not null default 'Bengaluru',
    lat double precision not null default 12.9680,
    lng double precision not null default 77.5871,
    diet text not null default 'veg' check (diet in ('veg', 'jain', 'eggetarian', 'nonveg')),
    allergens_json text not null default '[]',
    budget double precision,
    is_eval boolean not null default false,
    created_at text not null,
    updated_at text not null
);

-- 2. Hashed Bearer Tokens (used for MCP clients & POST /api/eval/token)
create table if not exists public.auth_tokens (
    token_hash text primary key,
    user_id text not null references public.users(id) on delete cascade,
    label text not null default 'session',
    created_at text not null,
    expires_at text
);
create index if not exists idx_auth_tokens_user on public.auth_tokens(user_id);

-- 3. Restaurants (exact dataset IDs R001–R120)
create table if not exists public.restaurants (
    id text primary key,
    name text not null,
    city text not null,
    cuisine text not null,
    description text not null default '',
    lat double precision not null,
    lng double precision not null,
    rating double precision not null,
    open_hours text not null,
    is_open boolean not null default true,
    price_band integer not null default 2
);
create index if not exists idx_restaurants_city on public.restaurants(city);
create index if not exists idx_restaurants_cuisine on public.restaurants(cuisine);
create index if not exists idx_restaurants_open on public.restaurants(is_open);

-- 4. Dishes (exact dataset IDs D0001–D3000)
create table if not exists public.dishes (
    id text primary key,
    restaurant_id text not null references public.restaurants(id) on delete cascade,
    name text not null,
    veg_type text not null check (veg_type in ('veg', 'egg', 'nonveg')),
    jain_friendly boolean not null default false,
    spice_level integer not null default 0,
    allergens_json text not null default '[]',
    price double precision not null,
    prep_minutes integer not null,
    rating double precision not null
);
create index if not exists idx_dishes_restaurant on public.dishes(restaurant_id);
create index if not exists idx_dishes_veg_type on public.dishes(veg_type);
create index if not exists idx_dishes_jain on public.dishes(jain_friendly);
create index if not exists idx_dishes_price on public.dishes(price);

-- 5. Shopping Cart (strictly scoped per user)
create table if not exists public.cart_items (
    user_id text not null references public.users(id) on delete cascade,
    dish_id text not null references public.dishes(id) on delete cascade,
    restaurant_id text not null references public.restaurants(id) on delete cascade,
    quantity integer not null check (quantity > 0),
    added_at text not null,
    updated_at text not null,
    primary key (user_id, dish_id)
);
create index if not exists idx_cart_user on public.cart_items(user_id);

-- 6. Single-use Order Confirmation Tokens (server-enforced safety)
create table if not exists public.order_confirmations (
    confirmation_id text primary key,
    user_id text not null references public.users(id) on delete cascade,
    cart_hash text not null,
    restaurant_id text not null,
    delivery_address text not null,
    notes text not null default '',
    subtotal double precision not null,
    delivery_fee double precision not null,
    platform_fee double precision not null,
    taxes_gst double precision not null,
    total double precision not null,
    eta_minutes integer not null,
    requires_extra_confirmation boolean not null default false,
    exceeds_user_budget boolean not null default false,
    created_at text not null,
    expires_at text not null,
    used boolean not null default false,
    used_at text
);
create index if not exists idx_confirmations_user on public.order_confirmations(user_id);

-- 7. Orders & Order Items
create table if not exists public.orders (
    id text primary key,
    user_id text not null references public.users(id) on delete cascade,
    restaurant_id text not null references public.restaurants(id),
    restaurant_name text not null,
    confirmation_id text not null unique,
    delivery_address text not null,
    notes text not null default '',
    status text not null check (status in ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED')),
    subtotal double precision not null,
    delivery_fee double precision not null,
    platform_fee double precision not null,
    taxes_gst double precision not null,
    total double precision not null,
    eta_minutes integer not null,
    distance_km double precision not null default 0,
    timeline_json text not null,
    cancel_reason text,
    refund_amount double precision,
    created_at text not null,
    updated_at text not null
);
create index if not exists idx_orders_user on public.orders(user_id);
create index if not exists idx_orders_status on public.orders(status);

create table if not exists public.order_items (
    id bigserial primary key,
    order_id text not null references public.orders(id) on delete cascade,
    dish_id text not null,
    dish_name text not null,
    veg_type text not null,
    jain_friendly boolean not null default false,
    spice_level integer not null default 0,
    allergens_json text not null default '[]',
    unit_price double precision not null,
    quantity integer not null,
    line_total double precision not null
);
create index if not exists idx_order_items_order on public.order_items(order_id);

-- 8. Conversational Sessions & Messages (LangGraph state memory)
create table if not exists public.chat_sessions (
    id text primary key,
    user_id text not null references public.users(id) on delete cascade,
    title text not null default 'New Genie Chat',
    context_json text not null default '{}',
    created_at text not null,
    updated_at text not null
);
create index if not exists idx_chat_sessions_user on public.chat_sessions(user_id);

create table if not exists public.chat_messages (
    id bigserial primary key,
    session_id text not null references public.chat_sessions(id) on delete cascade,
    user_id text not null references public.users(id) on delete cascade,
    role text not null check (role in ('user', 'assistant', 'system')),
    content text not null,
    metadata_json text not null default '{}',
    created_at text not null
);
create index if not exists idx_chat_messages_session on public.chat_messages(session_id);

-- 9. MCP Tool Audit Log
create table if not exists public.mcp_audit_log (
    id bigserial primary key,
    user_id text,
    tool_name text not null,
    arguments_json text not null,
    is_error boolean not null default false,
    error_code text,
    latency_ms double precision not null default 0,
    created_at text not null
);

-- 10. Group Orders (shared links)
create table if not exists public.group_orders (
    share_code text primary key,
    host_user_id text not null references public.users(id) on delete cascade,
    title text not null,
    restaurant_id text,
    items_json text not null default '[]',
    status text not null default 'OPEN',
    created_at text not null,
    updated_at text not null
);

-- 11. Metadata table
create table if not exists public.schema_meta (
    key text primary key,
    value text not null
);

-- Row Level Security (defense-in-depth for Supabase direct access)
alter table public.users enable row level security;
alter table public.cart_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_confirmations enable row level security;
alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;
alter table public.restaurants enable row level security;
alter table public.dishes enable row level security;

-- Public read-only catalogue policies
drop policy if exists "Public read restaurants" on public.restaurants;
create policy "Public read restaurants" on public.restaurants for select using (true);
drop policy if exists "Public read dishes" on public.dishes;
create policy "Public read dishes" on public.dishes for select using (true);

-- Per-user isolation policies (when accessed via Supabase Auth JWT)
drop policy if exists "Users read own profile" on public.users;
create policy "Users read own profile" on public.users
    for select using (auth.uid() = auth_provider_id);
drop policy if exists "Users update own profile" on public.users;
create policy "Users update own profile" on public.users
    for update using (auth.uid() = auth_provider_id);
drop policy if exists "Users manage own cart" on public.cart_items;
create policy "Users manage own cart" on public.cart_items
    for all using (exists (select 1 from public.users u where u.id = user_id and u.auth_provider_id = auth.uid()));
drop policy if exists "Users read own orders" on public.orders;
create policy "Users read own orders" on public.orders
    for select using (exists (select 1 from public.users u where u.id = user_id and u.auth_provider_id = auth.uid()));
drop policy if exists "Users manage own chats" on public.chat_sessions;
create policy "Users manage own chats" on public.chat_sessions
    for all using (exists (select 1 from public.users u where u.id = user_id and u.auth_provider_id = auth.uid()));
drop policy if exists "Users manage own messages" on public.chat_messages;
create policy "Users manage own messages" on public.chat_messages
    for all using (exists (select 1 from public.users u where u.id = user_id and u.auth_provider_id = auth.uid()));
