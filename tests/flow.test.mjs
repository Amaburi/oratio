import { test } from "node:test";
import assert from "node:assert/strict";
import { route, reduceSession, fresh } from "../src/session/flow.ts";
test("direct links require a valid destination", () => {
  assert.equal(route("#riwayat"), "riwayat");
  for (const h of ["#sidang", "#laporan", "#jawab", "#bad"])
    assert.equal(route(h), "awal");
});
test("advance records durations and reset clears all answers", () => {
  let s = reduceSession(fresh, { type: "tick" });
  for (const duration of [-1, 0, 4])
    s = reduceSession(s, { type: "advance", duration });
  assert.deepEqual(s, { time: 1, q: 2, answers: [-1, 0] });
  assert.deepEqual(reduceSession(s, { type: "reset" }), fresh);
});
