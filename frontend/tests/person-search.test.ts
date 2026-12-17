import { test } from "node:test";
import assert from "node:assert/strict";
import { matchesPersonSearch } from "../app/lib/person-search";

test("names match without middle names and in any order", () => {
  for (const query of ["Daniel Obentey", "Obentey Daniel", "Daniel", "Obentey", "  DANIEL   obentey  ", "Dan Oben", "Daniel James Obentey"]) {
    assert.equal(matchesPersonSearch(query, "Daniel James Obentey"), true, query);
  }
  assert.equal(matchesPersonSearch("Daniel Smith", "Daniel James Obentey"), false);
});

test("contact and member ID searches remain available with optional fields", () => {
  assert.equal(matchesPersonSearch("080123", "Daniel James Obentey", "08012345678"), true);
  assert.equal(matchesPersonSearch("ike001", "Daniel James Obentey", null, "IKE001"), true);
  assert.equal(matchesPersonSearch("Obentey 080123", "Daniel James Obentey", "08012345678"), true);
  assert.equal(matchesPersonSearch("Rose", "Rosemary", null, undefined), true);
  assert.equal(matchesPersonSearch("Smith", "Rosemary", null), false);
  assert.equal(matchesPersonSearch(" \t ", "Rosemary", null), true);
});
