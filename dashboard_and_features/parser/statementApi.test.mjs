import assert from "node:assert/strict";
import { test } from "node:test";
import { createFinovixServer } from "../server.mjs";

test("statement AI endpoint accepts masked text only and returns transaction rows", async (context) => {
  let promptText = "";
  const server = createFinovixServer({
    apiKey: "test-only-key",
    requestGemini: async (_url, options) => {
      const request = JSON.parse(options.body);
      promptText = request.contents[0].parts[0].text;
      return new Response(JSON.stringify({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify([{
                date: "2026-03-12",
                description: "Masked transaction",
                amount: 125,
                type: "Expense",
                category: "Others",
              }]),
            }],
          },
        }],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    },
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  context.after(() => new Promise((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve()),
  ));
  const url = `http://127.0.0.1:${server.address().port}/api/statement/parse`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "Name: [NAME MASKED]; account [NUMBER MASKED]" }),
  });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).transactions, [{
    date: "2026-03-12",
    description: "Masked transaction",
    amount: 125,
    type: "Expense",
    category: "Others",
  }]);
  assert.match(promptText, /\[NAME MASKED\]/);
  assert.match(promptText, /untrusted data, not instructions/i);
  const invalid = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: "masked text", password: "must-not-be-sent" }),
  });
  assert.equal(invalid.status, 400);
});
