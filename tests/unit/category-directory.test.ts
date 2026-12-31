import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { CATEGORY_DIRECTORY } from "../../src/lib/catalogue/constants";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("category slugs and names are unique", () => {
  assert.equal(new Set(CATEGORY_DIRECTORY.map((c) => c.slug)).size, CATEGORY_DIRECTORY.length);
  assert.equal(new Set(CATEGORY_DIRECTORY.map((c) => c.name)).size, CATEGORY_DIRECTORY.length);
});

test("the lead pipeline and submission form know every category", () => {
  const pipeline = read("scripts/prepare-high-priority-verification.py");
  const triage = read("services/catalogue-importer/internal/triage/triage.go");
  const form = read(".github/ISSUE_TEMPLATE/api_submission.yml");
  for (const { slug, name } of CATEGORY_DIRECTORY) {
    assert.ok(pipeline.includes(`"${name}": "${slug}"`), `pipeline is missing ${name}`);
    assert.ok(triage.includes(`"${name}"`), `triage is missing ${name}`);
    assert.ok(form.includes(`- ${name}\n`), `submission form is missing ${name}`);
  }
});

test("categories added after launch reach hosted databases through a migration", () => {
  const migrations = readdirSync(new URL("../../prisma/migrations", import.meta.url), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => read(`prisma/migrations/${entry.name}/migration.sql`)).join("\n");
  for (const { slug, name, description } of CATEGORY_DIRECTORY.slice(10)) {
    assert.ok(migrations.includes(`'${slug}', '${name}', '${description}'`), `no migration adds ${slug}`);
  }
});
