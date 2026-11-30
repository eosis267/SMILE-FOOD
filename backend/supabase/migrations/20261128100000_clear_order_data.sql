-- =====================================================================
-- SMILE FOOD — Clear All Order-Related Data (Rows Only, No DDL)
-- Migration: 20261128100000_clear_order_data.sql
-- Safe: does NOT modify schemas, auth.users, public.profiles, or vendor/rider data.
-- =====================================================================

-- Clear in FK-safe order: children first, then parents
DELETE FROM public.notifications;
DELETE FROM public.transactions;
DELETE FROM public.wallet_topups;
DELETE FROM public.order_items;
DELETE FROM public.orders;
