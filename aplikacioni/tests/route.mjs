import { registerHooks } from "node:module";
import { sessions } from "./session.mjs";

// Load the actual Next handlers in Node with an isolated session per request.
const session = new URL("./session.mjs", import.meta.url).href;
const aliases = new Map([
  ["next-auth", session],
  ["@/lib/auth", session],
  ["@/lib/db", new URL("../src/lib/db.ts", import.meta.url).href],
  ["server-only", "data:text/javascript,export {}"],
  ["next/server", import.meta.resolve("next/server.js")],
]);
process.env.DATABASE_URL = "postgresql://test:test@localhost.invalid/test";
const hooks = registerHooks({
  resolve(name, context, next) {
    if (aliases.has(name)) return { url: aliases.get(name), shortCircuit: true };
    return next(name, context);
  },
});
const { PATCH, GET } = await import("../src/app/api/kerkesat/route.ts");
hooks.deregister();

const url = "http://localhost/api/kerkesat?udhetimId=race";
export async function patch(user, body) {
  const request = new Request(url, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body,
  });
  const response = await sessions.run(user, () => PATCH(request));
  return { status: response.status, data: await response.json() };
}

export const accept = (id, user = "10", extra = {}) =>
  patch(user, JSON.stringify({ kerkesaId: id, ...extra }));

export const refresh = user => sessions.run(user, () => GET(new Request(url)));
