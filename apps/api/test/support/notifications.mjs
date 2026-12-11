import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

export async function verifyEmail(email, subject, count = 1) {
  const mailpit = process.env.EDUFLOW_TEST_MAILPIT;
  if (!mailpit) return;
  const params = new URLSearchParams({ query: `to:${email}` });
  for (let attempt = 0; attempt < 80; attempt++) {
    const response = await fetch(`${mailpit}/api/v1/search?${params}`);
    assert.equal(response.status, 200);
    const messages = (await response.json()).messages.filter((message) => message.Subject === subject);
    if (messages.length >= count) {
      assert.equal(messages.length, count, subject);
      return;
    }
    await delay(120);
  }
  assert.fail(`O Mailpit não recebeu ${count} mensagem(ns) para ${subject}.`);
}
