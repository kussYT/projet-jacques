const SEPARATORS = /\s*(?:&&|\|\||;|\||\n|&)\s*/;
const WRAPPERS = new Set(["sudo", "command", "exec", "nohup", "time", "xargs", "env"]);

const SECRET_VAR_NAME =
  "(?:DEMO_ACCES_[A-Z0-9_]+|AUTH_SECRET|AUTH_DEV_PASSWORD|DATABASE_URL|GITHUB_TOKEN|GOOGLE_CLIENT_SECRET|PLANE_API_KEY|[A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|API_KEY|IDENTIFIANT))";

const SENSITIVE_FILE =
  /(^|[\s/'"=<>])(\.env(\.[\w.-]+)?|[\w.-]*\.pem|id_(rsa|ed25519|ecdsa)|\.npmrc|\.netrc|credentials(\.json)?)(?=$|[\s'";|&)<>])/;

const LOCAL_DB_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

const GH_STRING_FLAGS = new Set([
  "-R",
  "--repo",
  "-b",
  "--body",
  "-F",
  "--body-file",
  "-t",
  "--title",
  "--subject",
  "--match-head-commit",
  "-H",
  "--hostname",
]);

function tokens(segment) {
  return segment.match(/"[^"]*"|'[^']*'|\S+/g)?.map((t) => t.replace(/^["']|["']$/g, "")) ?? [];
}

function basenameCmd(cmd) {
  if (!cmd) return cmd;
  const normalized = cmd.replace(/\\/g, "/");
  const base = normalized.slice(normalized.lastIndexOf("/") + 1);
  return base || cmd;
}

function stripWrappers(words) {
  let i = 0;
  while (i < words.length) {
    const w = words[i];
    const base = basenameCmd(w);
    if (WRAPPERS.has(w) || WRAPPERS.has(base)) {
      i += 1;
      while (i < words.length && /^-/.test(words[i])) {
        const flag = words[i];
        i += 1;
        // value-taking wrapper flags: sudo -u user, env -u VAR, xargs -I {}
        if (/^(--(user|unset|chdir|argv0)|-[uCI])$/.test(flag) || /^--[^=]+=/.test(flag)) {
          if (!flag.includes("=") && i < words.length && !/^-/.test(words[i])) i += 1;
        }
      }
      continue;
    }
    if (/^[A-Za-z_]\w*=/.test(w)) {
      i += 1;
      continue;
    }
    break;
  }
  return words.slice(i);
}

function shortFlags(words) {
  return words.filter((w) => /^-[A-Za-z]+$/.test(w)).join("");
}

/** Drop git global options (-C path, -c name=value, …) so the subcommand is visible. */
function peelGitArgs(args) {
  const out = [];
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === "--") {
      out.push(...args.slice(i + 1));
      break;
    }
    if (a === "-C" || a === "--git-dir" || a === "--work-tree" || a === "--namespace") {
      i += 1;
      continue;
    }
    if (a === "-c") {
      i += 1;
      continue;
    }
    if (/^--(git-dir|work-tree|namespace)=/.test(a)) continue;
    if (/^-C.+/.test(a)) continue; // -C/path
    if (/^-c.+/.test(a)) continue; // -cname=value
    out.push(a);
  }
  return out;
}

function parseGhArgs(args) {
  const positionals = [];
  const flags = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--") {
      positionals.push(...args.slice(i + 1));
      break;
    }
    if (arg.startsWith("-")) {
      flags.push(arg);
      const name = arg.split("=")[0];
      if (!arg.includes("=") && GH_STRING_FLAGS.has(name) && i + 1 < args.length && !args[i + 1].startsWith("-")) {
        i += 1;
      }
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, flags };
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

function postgresHosts(command) {
  const hosts = [];
  const re = /postgres(?:ql)?:\/\/([^\s'"]+)/gi;
  for (const match of command.matchAll(re)) {
    let rest = match[1];
    const at = rest.lastIndexOf("@");
    if (at !== -1) rest = rest.slice(at + 1);
    const hostPort = rest.split(/[/?#]/)[0] ?? "";
    if (hostPort.startsWith("[")) {
      const end = hostPort.indexOf("]");
      hosts.push(end === -1 ? hostPort : hostPort.slice(0, end + 1));
    } else {
      hosts.push(hostPort.split(":")[0] || hostPort);
    }
  }
  return hosts;
}

function checkSegment(words) {
  const peeled = stripWrappers(words);
  if (!peeled.length) {
    const base = basenameCmd(words[0]);
    if (base === "env" || base === "printenv") return "dump des variables d'environnement interdit";
    return null;
  }

  const cmd = basenameCmd(peeled[0]);
  let rest = peeled.slice(1);
  if (!cmd) return null;

  if (cmd === "rm") {
    const flags = shortFlags(rest);
    const recursive = /r/i.test(flags) || rest.includes("--recursive");
    const force = /f/.test(flags) || rest.includes("--force");
    if (recursive && force) return "rm -rf est interdit";
  }

  if (cmd === "git") {
    rest = peelGitArgs(rest);
    if (rest[0] === "push") {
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
        args.some((a) => /^-[a-zA-Z]*d[a-zA-Z]*$/.test(a)) ||
        args.some((a) => /^:[^:].+/.test(a))
      ) {
        return "suppression de branche distante interdite";
      }
    }
  }

  if (cmd === "gh") {
    const { positionals, flags } = parseGhArgs(rest);

    if (positionals[0] === "pr" && positionals[1] === "merge") {
      if (rest.some((a) => /^--admin(=|$)/.test(a))) return "gh pr merge --admin contourne les protections : interdit";
      if (flags.some((f) => /^--(auto|disable-auto)=/.test(f))) {
        return "gh pr merge : n'utiliser que --auto ou --disable-auto, sans valeur";
      }
      if (!flags.includes("--disable-auto") && !flags.includes("--auto") && !rest.includes("--disable-auto") && !rest.includes("--auto")) {
        return "merge direct interdit : utiliser gh pr merge --auto (attend CI + reviews requises)";
      }
    }
    if (positionals[0] === "repo" && positionals[1] === "delete") return "suppression de dépôt interdite";
    if (positionals[0] === "api" && rest.some((a) => /\/(pulls\/\d+\/merge|merges)$/.test(a))) {
      return "merge via l'API interdit : utiliser gh pr merge --auto";
    }
  }

  if (cmd === "vercel" && rest.some((a) => a === "--prod" || a === "--production")) {
    return "déploiement production interdit";
  }

  return null;
}

export function checkCommand(command) {
  if (typeof command !== "string") return "commande illisible";

  for (const segment of command.split(SEPARATORS)) {
    if (!segment.trim()) continue;
    const reason = checkSegment(tokens(segment));
    if (reason) return reason;
  }

  if (/\bprisma\s+(db\s+push|migrate\s+(reset|deploy))\b/.test(command)) {
    return "commande Prisma destructive ou production interdite (db push, migrate reset, migrate deploy)";
  }
  if (/\bALLOW_[A-Z_]+\s*=\s*["']?true\b/i.test(command)) return "flag ALLOW_* à true interdit";
  if (/\b(drop\s+(database|table|schema)|truncate\s+table)\b/i.test(command)) return "SQL destructif interdit";

  for (const host of postgresHosts(command)) {
    if (!LOCAL_DB_HOSTS.has(host.toLowerCase())) {
      return "base de données non locale interdite";
    }
  }

  if (SENSITIVE_FILE.test(command.replace(/\.env\.example/g, ""))) {
    return "accès aux secrets interdit (.env, clés, credentials)";
  }
  if (/(^|[\s;&|])(printenv|env)\s*($|[;&|>])/.test(command)) return "dump des variables d'environnement interdit";
  if (new RegExp(`\\$\\{?${SECRET_VAR_NAME}\\}?`).test(command)) return "lecture d'une variable secrète interdite";
  if (new RegExp(`process\\.env\\.${SECRET_VAR_NAME}`).test(command)) {
    return "lecture d'une variable secrète interdite";
  }
  if (/(^|[\s'"=/])~?\/?\.(ssh|aws|gnupg)\//.test(command)) return "accès aux secrets interdit (.ssh, .aws, .gnupg)";

  return null;
}
