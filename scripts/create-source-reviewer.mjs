// Creates an account that can only attest official sources in the admin
// verification queue. It cannot edit, verify, publish or moderate anything.
//
// Run it in a terminal, so the password is typed privately:
//   node scripts/create-source-reviewer.mjs --email reviewer@example.com --name "Example reviewer"
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { parseArgs } from "node:util";
import { hashPassword } from "better-auth/crypto";
import pg from "pg";

const { values } = parseArgs({ options: { email: { type: "string" }, name: { type: "string" } } });
const email = values.email?.trim().toLowerCase() ?? "";
const name = values.name?.trim() ?? "";

let muted = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!muted) process.stdout.write(chunk);
    done();
  },
});

async function askHidden(prompt, question) {
  process.stdout.write(question);
  muted = true;
  try {
    return await prompt.question("");
  } finally {
    muted = false;
    process.stdout.write("\n");
  }
}

let client;
let prompt;
try {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) {
    throw new Error("Both --email and --name are required.");
  }
  const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required.");
  if (!process.stdin.isTTY) throw new Error("Run this in a terminal so the password can be typed privately.");

  prompt = createInterface({ input: process.stdin, output, terminal: true });
  console.log(`Database host: ${new URL(connectionString).hostname}`);
  console.log(`New source reviewer: ${name} <${email}>`);
  if ((await prompt.question("Type yes to continue: ")).trim().toLowerCase() !== "yes") {
    throw new Error("Cancelled. Nothing was changed.");
  }
  const password = await askHidden(prompt, "Password (12 to 128 characters, hidden): ");
  if (password.length < 12 || password.length > 128) {
    throw new Error("The password must be 12 to 128 characters. Nothing was changed.");
  }
  if ((await askHidden(prompt, "Type it again: ")) !== password) {
    throw new Error("The passwords do not match. Nothing was changed.");
  }
  const hash = await hashPassword(password);

  client = new pg.Client({ connectionString });
  await client.connect();
  await client.query("BEGIN");
  try {
    const id = randomUUID();
    const created = await client.query(
      `INSERT INTO "user" (id, name, email, "emailVerified", role, banned, "createdAt", "updatedAt")
       VALUES ($1, $2, $3, false, 'reviewer', false, now(), now())
       ON CONFLICT (email) DO NOTHING`,
      [id, name, email],
    );
    // Never change the role or password of an account that already exists.
    if (created.rowCount !== 1) throw new Error("An account with that email already exists. Nothing was changed.");
    await client.query(
      `INSERT INTO "account" (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
       VALUES ($1, $2, 'credential', $2, $3, now(), now())`,
      [randomUUID(), id, hash],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
  console.log(`Done. Sign in at /admin/login with ${email}.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  prompt?.close();
  await client?.end();
}
