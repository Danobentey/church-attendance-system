import { test } from "node:test";
import assert from "node:assert/strict";
import { loginErrorMessage } from "../app/lib/login-error";

test("unreachable auth gives service guidance rather than a credential error", () => {
  for (const error of [new TypeError("Failed to fetch"), { name: "AuthRetryableFetchError" }, { status: 526 }]) {
    assert.match(loginErrorMessage(error), /couldn’t reach the sign-in service/);
  }
});

test("credential rejection and rate limits have distinct guidance", () => {
  assert.match(loginErrorMessage({ code: "invalid_credentials" }), /email or password is incorrect/);
  assert.match(loginErrorMessage({ code: "email_not_confirmed" }), /confirm your email/);
  assert.match(loginErrorMessage({ status: 429 }), /wait a few minutes/);
  assert.equal(loginErrorMessage({ message: "internal details" }).includes("internal details"), false);
});
