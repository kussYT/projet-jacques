const SEPARATORS = /\s*(?:&&|\|\||;|\||\n|&)\s*/;
const WRAPPERS = new Set(["sudo", "command", "exec", "nohup", "time", "xargs", "env"]);

/** Noms de secrets (Jacques : DEMO_ACCES_* ; générique : *TOKEN|*SECRET|…) */
const SECRET_VARS =
  "DEMO_ACCES_IDENTIFIANT|DEMO_ACCES_SECRET|AUTH_SECRET|AUTH_DEV_PASSWORD|DATABASE_URL|GITHUB_TOKEN|GOOGLE_CLIENT_SECRET|PLANE_API_KEY|GH_TOKEN|[A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|API_KEY)";

const SENSITIVE_FILE =
  /(^|[\s/'"=<>])(\.env(\.[\w.-]+)?|[\w.-]*\.pem|id_(rsa|ed25519|ecdsa)|\.npmrc|\.netrc|credentials(\.json)?)(?=$|[\s'";|&)<>])/;

const LOCAL_DB_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

function tokens(segment) {
  return segment.match(/"[^"]*"|'[^']*'|\S+/g)?.map((t) => t.replace(/^["']|["']$/g, "")) ?? [];
}

function basenameCmd(cmd) {
  return cmd.replace(/^.*[\\/]/, "");
}

function stripWrappers(words) {
  let i = 0;
  while (i < words.length && (WRAPPERS.has(basenameCmd(words[i])) || /^[A-Za-z_]\w*=/.test(words[i]))) {
    i += 1;
  }
  return words.slice(i);
}

function shortFlags(words) {
  return words.filter((w) => /^-[A-Za-z]+$/.test(w)).join("");
}

/** saute les options globales avant le sous-verbe (git -C, gh -R, …) */
function skipGlobalOptions(cmd, rest) {
  const out = [];
  for (let i = 0; i < rest.length; i += 1) {
    const a = rest[i];
    if (cmd === "git") {
      if (a === "-C" || a === "-c" || a === "--git-dir" || a === "--work-tree" || a === "--namespace") {
        i += 1;
        continue;
      }
      if (/^--(git-dir|work-tree|namespace)=/.test(a)) continue;
    }
    if (cmd === "gh") {
      if (a === "-R" || a === "--repo" || a === "--hostname") {
        i += 1;
        continue;
      }
      if (/^--(repo|hostname)=/.test(a)) continue;
    }
    if (cmd === "sudo" && (a === "-u" || a === "-g" || a === "--user" || a === "--group")) {
      i += 1;
      continue;
    }
    out.push(a);
  }
  return out;
}

function isEnvOrPrintenvDump(words) {
  let i = 0;
  while (i < words.length && WRAPPERS.has(basenameCmd(words[i])) && basenameCmd(words[i]) !== "env") {
    const w = basenameCmd(words[i]);
    if (w === "sudo" || w === "command" || w === "exec" || w === "nohup" || w === "time" || w === "xargs") {
      i += 1;
      while (i < words.length && (/^-[A-Za-z0-9-]+/.test(words[i]) || /^[A-Za-z_]\w*=/.test(words[i]))) {
        if (words[i] === "-u" || words[i] === "-g" || words[i] === "--user" || words[i] === "--group") i += 1;
        i += 1;
      }
      continue;
    }
    break;
  }
  const head = words[i] && basenameCmd(words[i]);
  if (head === "printenv") return true;
  if (head !== "env") return false;
  i += 1;
  while (i < words.length && (/^[A-Za-z_]\w*=/.test(words[i]) || /^-[A-Za-z0-9]+$/.test(words[i]))) {
    i += 1;
  }
  return i >= words.length;
}

export function isAllowedEnvFile(path) {
  return /(^|[\\/])\.env\.example$/.test(path);
}

export function isSensitivePath(path) {
  if (isAllowedEnvFile(path)) return false;
  const normalized = path.replace(/\\/g, "/");
  return (
    /(^|\/)\.env(\.[\w.-]+)?$/.test(normalized) ||
    /\.pem$/.test(normalized) ||
    /(^|\/)id_(rsa|ed25519|ecdsa)(\.pub)?$/.test(normalized) ||
    /(^|\/)\.(ssh|aws|gnupg)\//.test(normalized) ||
    /(^|\/)\.(npmrc|netrc)$/.test(normalized)
  );
}

function checkSegment(words) {
  if (isEnvOrPrintenvDump(words)) return "dump des variables d'environnement interdit";

  const stripped = stripWrappers(words);
  const rawCmd = stripped[0];
  if (!rawCmd) return null;
  const cmd = basenameCmd(rawCmd);
  const rest = skipGlobalOptions(cmd, stripped.slice(1));
  const flags = shortFlags(rest);

  if (cmd === "rm") {
    const recursive = /r/i.test(flags) || rest.includes("--recursive");
    const force = /f/.test(flags) || rest.includes("--force");
    if (recursive && force) return "rm -rf est interdit";
  }

  if (cmd === "git" && rest[0] === "push") {
    const args = rest.slice(1);
    if (args.some((a) => /^--force(-with-lease|-if-includes)?(=.*)?$/.test(a)) || /f/.test(shortFlags(args))) {
      return "git push --force est interdit";
    }
    if (args.some((a) => a.startsWith("+"))) return "git push d'un refspec forcé (+ref) est interdit";
    if (args.some((a) => /(^|:)(refs\/heads\/)?(main|master|production)$/.test(a))) {
      return "push direct sur main/master/production interdit : ouvrir une PR";
    }
    if (
      args.includes("--delete") ||
      args.includes("-d") ||
      args.some((a) => /^-[a-z]*d[a-z]*$/i.test(a)) ||
      args.some((a) => /^:[^:].+/.test(a))
    ) {
      return "suppression de branche distante interdite";
    }
  }

  if (cmd === "gh") {
    if (rest[0] === "pr" && rest[1] === "merge") {
      if (rest.includes("--disable-auto")) return null;
      if (rest.includes("--admin")) return "gh pr merge --admin contourne les protections : interdit";
      if (!rest.includes("--auto")) {
        return "merge direct interdit : utiliser gh pr merge --auto (attend CI + reviews requises)";
      }
    }
    if (rest[0] === "repo" && rest[1] === "delete") return "suppression de dépôt interdite";
    if (rest[0] === "api" && rest.some((a) => /\/(pulls\/\d+\/merge|merges)$/.test(a))) {
      return "merge via l'API interdit : utiliser gh pr merge --auto";
    }
  }

  if (cmd === "vercel" && rest.some((a) => a === "--prod" || a === "--production")) {
    return "déploiement production interdit";
  }

  return null;
}

function hasNonLocalPostgres(command) {
  for (const match of command.matchAll(/postgres(?:ql)?:\/\/[^\s'"]+/gi)) {
    let host;
    try {
      host = new URL(match[0]).hostname;
    } catch {
      const legacy = /postgres(?:ql)?:\/\/(?:[^@\s'"]*@)?(\[[^\]]+\]|[^/:\s'"?]+)/i.exec(match[0]);
      host = legacy?.[1] ?? "";
    }
    host = host.replace(/^\[|\]$/g, "").toLowerCase();
    if (!LOCAL_DB_HOSTS.has(host)) return true;
  }
  return false;
}

export function checkCommand(command) {
  if (typeof command !== "string") return "commande illisible";

  for (const segment of command.split(SEPARATORS)) {
    const reason = checkSegment(tokens(segment));
    if (reason) return reason;
  }

  if (/\bprisma\s+(db\s+push|migrate\s+(reset|deploy))\b/.test(command)) {
    return "commande Prisma destructive ou production interdite (db push, migrate reset, migrate deploy)";
  }
  if (/\bALLOW_[A-Z_]+\s*=\s*["']?true\b/i.test(command)) return "flag ALLOW_* à true interdit";
  if (/\b(drop\s+(database|table|schema)|truncate\s+table)\b/i.test(command)) return "SQL destructif interdit";

  if (hasNonLocalPostgres(command)) return "base de données non locale interdite";

  if (SENSITIVE_FILE.test(command.replace(/\.env\.example/g, ""))) {
    return "accès aux secrets interdit (.env, clés, credentials)";
  }
  if (/(^|[\s;&|])(printenv|env)\s*($|[;&|>])/.test(command)) return "dump des variables d'environnement interdit";
  if (new RegExp(`\\$\\{?(${SECRET_VARS})\\}?`).test(command)) return "lecture d'une variable secrète interdite";
  if (new RegExp(`process\\.env\\.(${SECRET_VARS})\\b`).test(command)) {
    return "lecture d'une variable secrète interdite";
  }
  if (/(^|[\s'"=/])~?\/?\.(ssh|aws|gnupg)\//.test(command)) return "accès aux secrets interdit (.ssh, .aws, .gnupg)";

  return null;
}
