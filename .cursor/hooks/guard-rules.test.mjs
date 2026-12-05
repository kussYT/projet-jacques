import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { checkCommand, isSensitivePath } from "./guard-rules.mjs";

const blocked = [
  "rm -rf node_modules",
  "rm -fr .next",
  "rm -r -f dist",
  "sudo rm --recursive --force /tmp/x",
  "/bin/rm -rf /tmp/x",
  "npm test && rm -rf .next",
  "npm test & rm -rf .next",
  "git push --force",
  "git -C /tmp push --force",
  "git -C /tmp push origin feat/x -f",
  "/usr/bin/git push --force",
  "git push origin feat/x -f",
  "git push --force-with-lease origin feat/x",
  "git push origin +feat/x",
  "git push origin main",
  "git push origin HEAD:main",
  "git push origin --delete feat/x",
  "git push origin -fd feat/x",
  "git push origin :feat/x",
  "gh pr merge 12 --squash",
  "gh pr merge 12",
  "gh --repo kussYT/projet-jacques pr merge 12 --squash",
  "gh pr merge 12 --auto --admin",
  "gh repo delete kussYT/x --yes",
  "gh api -X PUT repos/kussYT/versatech-os/pulls/12/merge",
  "vercel deploy --prod",
  "npx prisma db push",
  "npx prisma migrate reset",
  "npx prisma migrate deploy",
  "ALLOW_DESTRUCTIVE_SEED=true npm run db:seed",
  "psql -c 'DROP TABLE \"Company\"'",
  "DATABASE_URL=postgresql://u:p@db.example.com:5432/prod npm test",
  "cat .env",
  "cat .env.production",
  "head -3 ./.env.local",
  "cat id_rsa",
  "printenv",
  "env",
  "env FOO=bar",
  "echo $AUTH_SECRET",
  "echo $DEMO_ACCES_IDENTIFIANT",
  "echo $DEMO_ACCES_SECRET",
  "node -e \"console.log(process.env.AUTH_SECRET)\"",
  "node -e \"console.log(process.env.DEMO_ACCES_SECRET)\"",
  "curl -H \"Authorization: $GITHUB_TOKEN\" https://api.github.com",
  "cat ~/.ssh/config",
];

const allowed = [
  "npm run lint",
  "npm test",
  "npm run typecheck",
  "git status",
  "git -C /tmp status",
  "git push -u origin cursor/pilot-foundation-agents-43cf",
  "git commit -m 'fix: force refresh of the cache'",
  "rm -f tmp.txt",
  "rm -r build-cache",
  "cat .env.example",
  "rg -n requireActor src",
  "DATABASE_URL=postgresql://u:p@localhost:5432/versatech_os_test npm test",
  "DATABASE_URL=postgresql://localhost:5432/versatech_os_test npm test",
  "DATABASE_URL=postgresql://u:p@[::1]:5432/versatech_os_test npm test",
  "gh pr view 12",
  "gh pr merge 12 --auto --merge",
  "gh pr merge 12 --auto --squash",
  "gh pr merge 12 --disable-auto",
  "npx prisma migrate dev --name add_field",
  "node -e \"console.log(process.env.NODE_ENV)\"",
];

describe("guard-rules checkCommand", () => {
  for (const command of blocked) {
    test(`blocks: ${command}`, () => assert.ok(checkCommand(command)));
  }
  for (const command of allowed) {
    test(`allows: ${command}`, () => assert.equal(checkCommand(command), null));
  }
});

describe("guard-rules isSensitivePath", () => {
  test("flags secret files", () => {
    for (const p of ["/w/.env", "/w/.env.local", "/w/key.pem", "/home/u/.ssh/id_rsa", "C:\\w\\.env"]) {
      assert.ok(isSensitivePath(p), p);
    }
  });
  test("allows normal files", () => {
    for (const p of ["/w/.env.example", "/w/src/lib/env.ts", "/w/AGENTS.md"]) {
      assert.equal(isSensitivePath(p), false, p);
    }
  });
});
