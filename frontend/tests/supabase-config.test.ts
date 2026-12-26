import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { publicConfigScript } from "../app/lib/supabase/config";

test("runtime config exposes only public fields and cannot terminate its script element", () => {
  const config = { url: "http://127.0.0.1:55321/</script>", anonKey: 'a"b\u2028c', serviceRoleKey: "private-value" };
  const script = publicConfigScript(config);
  assert.equal(script.includes("</script>"), false);
  assert.equal(script.includes("private-value"), false);
  const context = { window: {} as { __CHURCH_PUBLIC_CONFIG__?: { url: string; anonKey: string } } };
  runInNewContext(script, context);
  assert.equal(context.window.__CHURCH_PUBLIC_CONFIG__?.url, config.url);
  assert.equal(context.window.__CHURCH_PUBLIC_CONFIG__?.anonKey, config.anonKey);
});
