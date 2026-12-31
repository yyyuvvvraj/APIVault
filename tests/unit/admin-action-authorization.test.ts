import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";

const protectedActions = [
  "src/app/admin/(console)/apis/actions.ts",
  "src/app/admin/(console)/apis/edit-actions.ts",
  "src/app/admin/(console)/apis/lifecycle-actions.ts",
  "src/app/admin/(console)/submissions/actions.ts",
  "src/app/admin/(console)/submissions/approval-actions.ts",
  "src/app/admin/(console)/categories/actions.ts",
] as const;

const reviewerAction = "src/app/admin/(review)/review-queue/actions.ts";

test("every admin server action authorizes before reading input or accessing data", () => {
  for (const path of [...protectedActions, reviewerAction]) {
    const guard = path === reviewerAction ? "requireSourceReviewer" : "requireAdmin";
    const source = readFileSync(path, "utf8");
    assert.ok(source.includes(`import { ${guard} } from "@/lib/admin-auth";`),
      `${path} must import the shared ${guard} guard`);

    const actions = [...source.matchAll(/export\s+async\s+function\s+(\w+Action)\s*\(/g)];
    assert.ok(actions.length > 0, `${path} must export at least one server action`);

    for (let index = 0; index < actions.length; index += 1) {
      const action = actions[index];
      const actionStart = action.index ?? -1;
      const actionEnd = actions[index + 1]?.index ?? source.length;
      const actionSource = source.slice(actionStart, actionEnd);
      const guardPosition = actionSource.indexOf(`await ${guard}();`);
      assert.notEqual(guardPosition, -1,
        `${path}#${action[1]} must call ${guard}()`);

      const accessPatterns = [
        "formData.get(",
        "formData.getAll(",
        "value(formData,",
        "formString(formData,",
        "formStringArray(formData,",
        "stringField(formData,",
        "stringArray(formData,",
        "getPrisma(",
        "prisma.$transaction(",
      ];
      const firstInputOrDatabaseAccess = accessPatterns
        .map((pattern) => actionSource.indexOf(pattern))
        .filter((position) => position >= 0)
        .sort((a, b) => a - b)[0];

      assert.ok(
        firstInputOrDatabaseAccess === undefined || guardPosition < firstInputOrDatabaseAccess,
        `${path}#${action[1]} must authorize before reading untrusted form input or accessing the database`,
      );
    }
  }
});

test("every admin page authorizes itself before reading data, not only through its layout", () => {
  const pages = globSync("src/app/admin/**/page.tsx").filter((path) => !path.includes("/login/"));
  assert.ok(pages.length >= 11, "admin pages were not found");
  for (const path of pages) {
    const guard = path.includes("(review)") ? "await requireSourceReviewer();" : "await requireAdmin();";
    const source = readFileSync(path, "utf8");
    const body = source.slice(source.indexOf("export default async function"));
    const guardPosition = body.indexOf(guard);
    assert.notEqual(guardPosition, -1, `${path} must call ${guard}`);
    const databasePosition = body.indexOf("getPrisma(");
    assert.ok(databasePosition === -1 || guardPosition < databasePosition, `${path} must authorize before reading data`);
  }
});

test("only the verification queue is open to source reviewers", () => {
  assert.deepEqual(globSync("src/app/admin/(review)/**/page.tsx"), ["src/app/admin/(review)/review-queue/page.tsx"]);
});
