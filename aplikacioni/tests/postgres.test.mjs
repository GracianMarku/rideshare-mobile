import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { neonConfig } from "@neondatabase/serverless";
import pg from "pg";
import { accept, patch, refresh } from "./route.mjs";

const docker = (...args) => execFileSync("docker", args, {
  encoding: "utf8", timeout: 10000,
}).trim();
let container;
let pool;

before(async () => {
  const password = randomUUID();
  container = docker("run", "--pull=never", "--rm", "-d", "-p", "127.0.0.1::5432",
    "-e", "POSTGRES_PASSWORD=" + password, "postgres:16-alpine");
  const port = Number(docker("port", container, "5432/tcp").split(":").at(-1));
  assert.ok(port > 0);
  pool = new pg.Pool({ host: "127.0.0.1", port, user: "postgres", password,
    database: "postgres", ssl: false, connectionTimeoutMillis: 2000, statement_timeout: 10000 });
  for (let i = 0; ; i++) {
    try {
      await pool.query("SELECT 1");
      break;
    } catch (error) {
      if (i >= 40) throw error;
      await delay(250);
    }
  }
  for (const file of ["schema.sql", "schema-java05.sql", "../kerkesat.sql",
    "../njoftimet.sql", "../java-12.sql"]) {
    await pool.query(await readFile(file, "utf8"));
  }

  // Keep Neon parameter binding and result parsing, replacing only HTTP transport.
  neonConfig.fetchFunction = async (_, options) => {
    const { query, params } = JSON.parse(options.body);
    const { fields, rows } = await pool.query({
      text: query, values: params, rowMode: "array",
      types: { getTypeParser: () => value => value },
    });
    return Response.json({ fields, rows });
  };
  await pool.query(`
    INSERT INTO profilet VALUES ('10','Driver','shofer'), ('11','Other','shofer'),
      ('20','A','udhetar'), ('21','B','udhetar');
    INSERT INTO udhetimet VALUES ('race','A','B','10:00','C',2,'10');
  `);
});

after(async () => {
  await pool?.end();
  if (container) docker("stop", "-t", "1", container);
});

beforeEach(async () => {
  await pool.query(`
    DELETE FROM kerkesat WHERE udhetim_id='race';
    UPDATE udhetimet SET vende=2, shofer_id='10' WHERE id='race';
    INSERT INTO kerkesat (id,udhetim_id,udhetar_id) OVERRIDING SYSTEM VALUE
      VALUES (101,'race','20'), (102,'race','21');
  `);
});

async function checkState(seats, winner) {
  const { rows } = await pool.query(`
    SELECT k.id, u.vende, k.statusi, n.marresi_id, n.lloji
    FROM udhetimet u JOIN kerkesat k ON u.id=k.udhetim_id
    LEFT JOIN njoftimet n ON n.kerkesa_id=k.id
    WHERE u.id='race' ORDER BY k.id
  `);
  // A duplicate notification would produce an extra row.
  assert.deepEqual(rows, ["101", "102"].map((id, i) => ({
    id, vende: seats, statusi: winner === id ? "pranuar" : "ne_pritje",
    marresi_id: winner === id ? String(20 + i) : null,
    lloji: winner === id ? "kerkesa_pranuar" : null,
  })));
}

test("missing session", async () => {
  assert.equal((await accept("101", null)).status, 401);
  await checkState(2);
});

test("malformed JSON, invalid and unknown request IDs", async () => {
  assert.equal((await patch("10", "{")).status, 400);
  assert.equal((await accept("-1")).status, 400);
  assert.equal((await accept("999")).status, 403);
  await checkState(2);
});

for (const [user, role] of [["20", "passenger"], ["11", "unrelated driver"]]) {
  test(role + " cannot impersonate the owner", async () => {
    const spoof = { userId: "10", shofer_id: "10", roli: "shofer", vende: 100 };
    assert.equal((await accept("101", user, spoof)).status, 403);
    await checkState(2);
  });
}

test("owner without driver role", async () => {
  await pool.query("UPDATE udhetimet SET shofer_id='21' WHERE id='race'");
  assert.equal((await accept("101", "21")).status, 403);
  await checkState(2);
});

test("owner accepts once and notifies the correct passenger", async () => {
  assert.deepEqual(await accept("101"), {
    status: 200, data: { success: true, statusi: "pranuar", tashmePranuar: false },
  });
  await checkState(1, "101");
});

test("concurrent duplicates and retry consume one seat and create one notification", async () => {
  const replies = await Promise.all([accept("101"), accept("101")]);
  assert.deepEqual(replies.map(r => r.status), [200, 200]);
  assert.deepEqual(replies.map(r => r.data.tashmePranuar).sort(), [false, true]);
  assert.equal((await accept("101")).data.tashmePranuar, true);
  await checkState(1, "101");
});

test("no seats, even with a forged count", async () => {
  await pool.query("UPDATE udhetimet SET vende=0 WHERE id='race'");
  assert.equal((await accept("101", "10", { vende: 2 })).status, 409);
  await checkState(0);
});

test("failed notification rolls back the seat and request updates", async () => {
  await pool.query("ALTER TABLE njoftimet ADD CONSTRAINT fail_test CHECK (kerkesa_id <> 101)");
  try {
    assert.deepEqual(await accept("101"), {
      status: 500, data: { error: "Kerkesa nuk u pranua." },
    });
    await checkState(2);
  } finally {
    await pool.query("ALTER TABLE njoftimet DROP CONSTRAINT fail_test");
  }
  assert.equal((await accept("101")).status, 200);
  await checkState(1, "101");
});

test("two transactions compete for one seat and all refreshes agree", async () => {
  await pool.query("UPDATE udhetimet SET vende=1 WHERE id='race'");
  const gate = await pool.connect();
  let replies;
  try {
    await gate.query("BEGIN");
    await gate.query("SELECT id FROM udhetimet WHERE id='race' FOR UPDATE");
    replies = Promise.all([accept("101"), accept("102")]);
    for (let i = 0; ; i++) {
      const { rowCount } = await pool.query(`
        SELECT pid FROM pg_stat_activity WHERE wait_event_type='Lock'
          AND query LIKE '%public.prano_kerkesen(%' AND pid <> pg_backend_pid()
      `);
      if (rowCount === 2) break;
      assert.ok(i < 100, "Both calls must overlap in PostgreSQL");
      await delay(25);
    }
  } finally {
    await gate.query("ROLLBACK");
    gate.release();
  }
  const results = await replies;
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const winner = results[0].status === 200 ? "101" : "102";
  await checkState(0, winner);
  for (const user of ["10", "20", "21"]) {
    const response = await refresh(user);
    assert.equal(response.status, 200);
    const state = await response.json();
    assert.equal(state.vende, 0);
    assert.equal(state.eshteShoferi, user === "10");
    const ids = user === "10" ? ["101", "102"] : [user === "20" ? "101" : "102"];
    assert.deepEqual(state.kerkesat.map(k => [k.id, k.statusi]),
      ids.map(id => [id, id === winner ? "pranuar" : "ne_pritje"]));
  }
});
