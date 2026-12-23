import assert from "node:assert/strict";
import { test } from "node:test";
import { neonConfig } from "@neondatabase/serverless";
import { accept, patch, refresh } from "./route.mjs";

test("missing or malformed session and invalid input stop before SQL", async () => {
  let calls = 0;
  neonConfig.fetchFunction = async () => { calls++; throw new Error("Unexpected SQL"); };
  assert.equal((await accept("101", null)).status, 401);
  assert.equal((await accept("101", "bad-id")).status, 401);
  assert.equal((await patch("10", "{")).status, 400);
  for (const id of [undefined, null, 101, "0", "01", "-1", "1.2", "9223372036854775808"]) {
    assert.equal((await accept(id)).status, 400);
  }
  assert.equal(calls, 0);
});

test("Neon binds only request and session IDs and maps function results", async () => {
  for (const [result, status] of [
    ["pranuar", 200], ["tashme_pranuar", 200], ["nuk_lejohet", 403],
    ["nuk_ka_vende", 409], ["status_i_pavlefshem", 409], ["unknown", 500],
  ]) {
    let sent;
    neonConfig.fetchFunction = async (_, options) => {
      sent = JSON.parse(options.body);
      return Response.json({
        fields: [{ name: "rezultati", dataTypeID: 25 }], rows: [[result]],
      });
    };
    const reply = await accept("101", "20", { shofer_id: "10", roli: "shofer", vende: 9 });
    assert.match(sent.query, /public\.prano_kerkesen/);
    assert.deepEqual(sent.params, ["101", "20"]);
    assert.equal(reply.status, status);
    if (status === 200) assert.equal(reply.data.tashmePranuar, result === "tashme_pranuar");
    else assert.ok(reply.data.error);
  }
});

test("database failures return a generic error", async () => {
  neonConfig.fetchFunction = async () => { throw new Error("internal database detail"); };
  assert.deepEqual(await accept("101"), {
    status: 500, data: { error: "Kerkesa nuk u pranua." },
  });
});

test("GET preserves string IDs and hides passenger IDs from non-owners", async () => {
  for (const owner of [false, true]) {
    let calls = 0;
    neonConfig.fetchFunction = async () => {
      calls++;
      return Response.json({
        fields: ["udhetim_id", "vende", "eshte_shoferi", "id", "udhetar_id", "statusi"]
          .map((name, i) => ({ name, dataTypeID: [25, 23, 16, 25, 25, 25][i] })),
        rows: [["race", "0", owner ? "t" : "f", "101", "20", "pranuar"]],
      });
    };
    const response = await refresh(owner ? "10" : "20");
    assert.equal(response.status, 200);
    assert.equal(calls, 1);
    assert.deepEqual(await response.json(), {
      udhetimId: "race", vende: 0, eshteShoferi: owner,
      kerkesat: [{ id: "101", udhetim_id: "race", statusi: "pranuar",
        ...(owner ? { udhetar_id: "20" } : {}) }],
    });
  }
});
