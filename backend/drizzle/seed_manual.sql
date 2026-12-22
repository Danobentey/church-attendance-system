-- Admin-only setup for Supabase SQL Editor.
-- Create the Auth user first, then replace the UUID/email below and run the INSERT.
-- Real zones and members should come from the membership CSV import.
-- "Ikeja Central" is the real zone; "Ikeja" and its seeded members are demo fixtures.
-- This script creates no sample zones or members and changes no existing data.

/*
INSERT INTO public.users (id, email, phone_number, first_name, last_name, role, status)
VALUES (
  'YOUR_ADMIN_AUTH_UID'::uuid,
  'admin@example.com',
  '08000000000',
  'System',
  'Admin',
  'admin',
  'active'
);
*/
