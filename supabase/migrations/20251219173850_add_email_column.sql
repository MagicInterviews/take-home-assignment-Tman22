-- Add email column to admins and teachers tables
-- Email exists in auth.users but needs to be synced to public tables
-- for easier querying (Supabase recommended pattern)

ALTER TABLE admins ADD COLUMN email text NOT NULL;
ALTER TABLE teachers ADD COLUMN email text NOT NULL;
