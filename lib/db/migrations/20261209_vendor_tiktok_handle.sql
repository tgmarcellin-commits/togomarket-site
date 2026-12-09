-- Migration: 20261209_vendor_tiktok_handle.sql
-- Ajoute le pseudo TikTok (sans « @ ») de la boutique d'un vendeur.
-- Idempotent : peut être rejoué sans risque. Équivalent de `pnpm --filter @workspace/db run push`.

ALTER TABLE vendors ADD COLUMN IF NOT EXISTS tiktok_handle text;
