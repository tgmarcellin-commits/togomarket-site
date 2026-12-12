import assert from "node:assert/strict";
import test from "node:test";
import { appendListingsPage, LISTINGS_PAGE_SIZE } from "./listings-pagination";

test("charge 24 articles par page (12 lignes de 2 / 8 lignes de 3)", () => {
  assert.equal(LISTINGS_PAGE_SIZE, 24);
  assert.equal(LISTINGS_PAGE_SIZE % 2, 0);
  assert.equal(LISTINGS_PAGE_SIZE % 3, 0);
});

test("ajoute la page suivante à la suite, dans l'ordre", () => {
  const page1 = [{ id: 3 }, { id: 2 }];
  const page2 = [{ id: 1 }, { id: 0 }];
  assert.deepEqual(appendListingsPage(page1, page2).map((l) => l.id), [3, 2, 1, 0]);
});

test("n'introduit aucun doublon et garde la place d'origine", () => {
  const page1 = [{ id: 3, v: "a" }, { id: 2, v: "a" }];
  const page2 = [{ id: 2, v: "b" }, { id: 1, v: "b" }];
  assert.deepEqual(appendListingsPage(page1, page2), [
    { id: 3, v: "a" },
    { id: 2, v: "b" },
    { id: 1, v: "b" },
  ]);
});
