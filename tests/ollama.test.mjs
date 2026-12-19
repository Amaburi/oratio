import { test } from "node:test";
import assert from "node:assert/strict";
import { callLocal, describe } from "../src/session/ollama.ts";
test("diagnosis preserves error categories and never logs payloads", async (t) => {
  const log = [];
  const stub = t.mock.method(globalThis, "fetch");
  for (const [status, detail] of [
    [504, "ollama_timeout"],
    [503, "model_missing"],
    [502, "ungrounded"],
    [503, "ollama_offline"],
  ]) {
    stub.mock.mockImplementation(async () =>
      Response.json(
        { detail, llm_ms: 1200, attempts: 2, answer: "private" },
        { status },
      ),
    );
    const { event } = await callLocal("examine", 2, log, { body: "private" });
    assert.equal(event.result, detail);
    assert.equal(event.attempts, 2);
  }
  assert.equal(new Set(log.map((x) => describe(x.result))).size, 4);
  assert.ok(!JSON.stringify(log).includes("private"));
});
