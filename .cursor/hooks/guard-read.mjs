import { isSensitivePath } from "./guard-rules.mjs";

let raw = "";
for await (const chunk of process.stdin) raw += chunk;

let denied;
try {
  const filePath = JSON.parse(raw).file_path;
  denied = typeof filePath !== "string" || isSensitivePath(filePath);
} catch {
  denied = true;
}

if (denied) {
  console.log(
    JSON.stringify({
      permission: "deny",
      user_message: "Lecture bloquée par .cursor/hooks.json : fichier de secrets ou entrée illisible.",
      agent_message: "Lecture refusée (secrets). Utilise .env.example pour connaître les variables attendues.",
    }),
  );
  process.exit(2);
}

console.log(JSON.stringify({ permission: "allow" }));
