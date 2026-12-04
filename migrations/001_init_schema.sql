-- KamiKerjain Database Schema for PostgreSQL (Direct Connection)
-- Jalankan script ini di SQL Editor database PostgreSQL / Supabase

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Tabel users
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  phone TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'penyedia', 'admin')),
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'rejected')),
  profile_image TEXT,
  address TEXT,
  description TEXT,
  category TEXT,
  cv_file_name TEXT,
  cv_file_url TEXT,
  portfolio_text TEXT,
  rejection_reason TEXT,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 0.00,
  total_reviews INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tabel jasa
CREATE TABLE IF NOT EXISTS public.jasa (
  id TEXT PRIMARY KEY,
  penyedia_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  penyedia_name TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  price NUMERIC(14, 2) NOT NULL DEFAULT 0,
  price_type TEXT NOT NULL DEFAULT 'starting_from' CHECK (price_type IN ('starting_from', 'fixed', 'hourly', 'survey')),
  price_unit TEXT NOT NULL DEFAULT '/ proyek',
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  location TEXT NOT NULL,
  image_url TEXT,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 0.00,
  total_reviews INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_jasa_penyedia_id ON public.jasa(penyedia_id);
CREATE INDEX IF NOT EXISTS idx_jasa_category ON public.jasa(category);
CREATE INDEX IF NOT EXISTS idx_jasa_is_active ON public.jasa(is_active);

-- 3. Tabel bookings
CREATE TABLE IF NOT EXISTS public.bookings (
  id TEXT PRIMARY KEY,
  jasa_id TEXT NOT NULL REFERENCES public.jasa(id) ON DELETE RESTRICT,
  jasa_title TEXT NOT NULL,
  customer_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  penyedia_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  penyedia_name TEXT NOT NULL,
  price NUMERIC(14, 2) NOT NULL DEFAULT 0,
  base_price NUMERIC(14, 2) NOT NULL DEFAULT 0,
  selected_options JSONB NOT NULL DEFAULT '[]'::jsonb,
  options_total_price NUMERIC(14, 2) NOT NULL DEFAULT 0,
  price_note TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'in_progress', 'completed', 'cancelled')),
  notes TEXT,
  review_text TEXT,
  review_rating NUMERIC(3, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_bookings_customer_id ON public.bookings(customer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_penyedia_id ON public.bookings(penyedia_id);
CREATE INDEX IF NOT EXISTS idx_bookings_jasa_id ON public.bookings(jasa_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON public.bookings(status);

-- 4. Tabel chat_rooms
CREATE TABLE IF NOT EXISTS public.chat_rooms (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  penyedia_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  penyedia_name TEXT NOT NULL,
  last_message TEXT,
  last_message_time TIMESTAMPTZ,
  unread_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (customer_id, penyedia_id)
);

-- 5. Tabel chat_messages
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id TEXT PRIMARY KEY,
  chat_room_id TEXT NOT NULL REFERENCES public.chat_rooms(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  receiver_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_room_id ON public.chat_messages(chat_room_id);

-- 6. Tabel notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'system' CHECK (type IN ('booking', 'chat', 'review', 'system')),
  reference_id TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id);

-- 7. Tabel ai_chats (chat dengan AI assistant)
CREATE TABLE IF NOT EXISTS public.ai_chats (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  sender TEXT NOT NULL,      -- pesan/pertanyaan dari user
  response TEXT NOT NULL,    -- balasan dari AI assistant
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_chats_user_id ON public.ai_chats(user_id);