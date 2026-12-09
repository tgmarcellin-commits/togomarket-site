import assert from "node:assert/strict";
import test from "node:test";
import { normalizeTiktokHandle } from "./tiktok-handle";

test("tiktok handle: vide ou absent → null", () => {
  assert.deepEqual(normalizeTiktokHandle(undefined), { ok: true, value: null });
  assert.deepEqual(normalizeTiktokHandle(null), { ok: true, value: null });
  assert.deepEqual(normalizeTiktokHandle("   "), { ok: true, value: null });
  assert.deepEqual(normalizeTiktokHandle("@@ "), { ok: true, value: null });
});

test("tiktok handle: retire les @ en double et les espaces", () => {
  assert.deepEqual(normalizeTiktokHandle("@kofi.shop"), { ok: true, value: "kofi.shop" });
  assert.deepEqual(normalizeTiktokHandle("@@ kofi_shop "), { ok: true, value: "kofi_shop" });
  assert.deepEqual(normalizeTiktokHandle("ko fi"), { ok: true, value: "kofi" });
});

test("tiktok handle: extrait le pseudo d'un lien de profil collé", () => {
  assert.deepEqual(normalizeTiktokHandle("https://www.tiktok.com/@kofi.shop?lang=fr"), { ok: true, value: "kofi.shop" });
  assert.deepEqual(normalizeTiktokHandle("tiktok.com/@boutique_lome/"), { ok: true, value: "boutique_lome" });
});

test("tiktok handle: refuse les pseudos invalides", () => {
  assert.deepEqual(normalizeTiktokHandle("a"), { ok: false });
  assert.deepEqual(normalizeTiktokHandle("kofi."), { ok: false });
  assert.deepEqual(normalizeTiktokHandle("kofi/shop"), { ok: false });
  assert.deepEqual(normalizeTiktokHandle("x".repeat(25)), { ok: false });
  assert.deepEqual(normalizeTiktokHandle(42), { ok: false });
});
