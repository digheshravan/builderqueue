-- Telegram import was removed (OPEN_QUESTIONS #40); imports happen only on the website.
-- Drops the objects created in 20261208000200_telegram_import_sessions.sql. The shared import
-- tables and functions (import_undo, commit_village_import, undo_village_import) stay: the web uses them.
drop function if exists public.reserve_telegram_import(uuid, bigint, bigint);
drop table if exists public.telegram_import_messages;
drop table if exists public.telegram_import_attempts;
