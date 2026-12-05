import { checkCommand } from "./guard-rules.mjs";

let raw = "";
for await (const chunk of process.stdin) raw += chunk;

let reason;
try {
  reason = checkCommand(JSON.parse(raw).command);
} catch {
  reason = "entrée du hook illisible (failClosed)";
}

if (reason) {
  console.log(
    JSON.stringify({
      permission: "deny",
      user_message: `Bloqué par .cursor/hooks.json : ${reason}.`,
      agent_message: `Commande refusée : ${reason}. Voir AGENTS.md (règles dures). Ne contourne pas ce garde-fou ; demande à Marius.`,
    }),
  );
  process.exit(2);
}

console.log(JSON.stringify({ permission: "allow" }));
