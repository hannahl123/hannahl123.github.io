import { slugify } from "../format";
import type { Job, Project, SiteData } from "../types";

export type Tone = "default" | "muted" | "pink" | "mint" | "butter" | "error";
export type Block =
  | { type: "text"; text: string; tone?: Tone }
  | { type: "links"; items: { label: string; href: string }[] }
  | { type: "job"; job: Job }
  | { type: "list"; items: string[]; tone?: Tone }
  | { type: "cat"; mood: "happy" | "love" | "confused" };
export type Effect = { kind: "clear" } | { kind: "open"; href: string };
export interface CommandResult {
  blocks: Block[];
  effect?: Effect;
  track?: "resume";
  /** New working directory after `cd` (formatted like `~/projects`). */
  cwd?: string;
}

export const COMMANDS = [
  "help",
  "whoami",
  "about",
  "experience",
  "projects",
  "open",
  "resume",
  "contact",
  "clear",
  "cd",
  "ask",
] as const;

const HELP: Record<(typeof COMMANDS)[number], string> = {
  help: "show this list",
  whoami: "who is hannah?",
  about: "a little more about me",
  experience: "where I've worked",
  projects: "things I've built",
  open: "open <project> — details and links",
  resume: "open my resume (pdf)",
  contact: "ways to say hi",
  clear: "clear the screen",
  cd: "cd <dir> — move around (~ for home)",
  ask: "ask <question> — chat with my AI twin",
};

const LINK_LABELS: Record<string, string> = {
  github: "GitHub",
  youtube: "YouTube",
  figma: "Figma",
  devpost: "Devpost",
  link: "Website",
};

export function findProject(query: string, projects: Project[]): { match?: Project; candidates: Project[] } {
  const q = slugify(query);
  if (!q) return { candidates: [] };
  const exact = projects.find((p) => p.slug === q || slugify(p.title) === q);
  if (exact) return { match: exact, candidates: [exact] };
  const candidates = projects.filter((p) => p.slug.startsWith(q) || slugify(p.title).startsWith(q));
  return candidates.length === 1 ? { match: candidates[0], candidates } : { candidates };
}

const t = (text: string, tone?: Tone): Block => (tone ? { type: "text", text, tone } : { type: "text", text });

function contactLinks(data: SiteData): Block {
  const s = data.profile.socials;
  return {
    type: "links",
    items: [
      { label: `email   ${s.email}`, href: `mailto:${s.email}` },
      { label: "linkedin", href: s.linkedin },
      { label: "github", href: s.github },
      { label: "instagram", href: s.instagram },
    ],
  };
}

function openResume(data: SiteData, blocks: Block[]): CommandResult {
  return { blocks, effect: { kind: "open", href: data.profile.resume }, track: "resume" };
}

export interface DirListing {
  dirs: string[];
  files: string[];
}

function toSegments(path: string): string[] {
  if (!path || path === "~" || path === "/") return [];
  return path.replace(/^~\/?/, "").split("/").filter(Boolean);
}

export function formatPath(segments: string[]): string {
  return segments.length ? segments.join("/") : "~";
}

function joinPath(segments: string[]): string {
  return `/${["home", "hannahl123", ...segments].join("/")}`;
}

function children(segments: string[], data: SiteData): DirListing | null {
  if (segments.length === 0) {
    return { dirs: ["about", "experience", "projects", "contact", "resume"], files: [] };
  }
  const [head, ...rest] = segments;
  const leaf = (files: string[]): DirListing | null => (rest.length ? null : { dirs: [], files });
  switch (head) {
    case "about":
      return leaf(["about.md"]);
    case "contact":
      return leaf([]);
    case "resume":
      return leaf(["resume.pdf"]);
    case "projects":
      return rest.length ? null : { dirs: [], files: data.projects.map((p) => p.slug) };
    case "experience":
      return rest.length ? null : { dirs: [], files: data.jobs.map((j) => slugify(j.company)) };
    default:
      return null;
  }
}

export function dirsIn(cwd: string, data: SiteData): string[] {
  return children(toSegments(cwd), data)?.dirs ?? [];
}

function resolveDir(cwd: string, arg: string): string | null {
  const start = arg.startsWith("~") ? [] : toSegments(cwd);
  const target = arg.startsWith("~") ? arg.slice(1) : arg;
  const segments = [...start];
  for (const part of target.split("/").filter(Boolean)) {
    if (part === ".") continue;
    if (part === "..") {
      segments.pop();
      continue;
    }
    segments.push(part);
  }
  return segments.length ? formatPath(segments) : "~";
}

function sectionBlocks(dir: string, data: SiteData): Block[] | null {
  const { profile } = data;
  switch (dir) {
    case "about":
      return [t(profile.name, "pink"), ...profile.about.map((p) => t(p))];
    case "experience":
      return data.jobs.map((job): Block => ({ type: "job", job }));
    case "projects":
      return [
        { type: "list", items: data.projects.map((p) => p.slug), tone: "mint" },
        t("try: open <project>", "muted"),
      ];
    case "contact":
      return [t("say hi! ✿", "pink"), contactLinks(data)];
    case "resume":
      return [t("resume.pdf", "mint")];
    default:
      return null;
  }
}

export function runCommand(input: string, data: SiteData, cwd = "~"): CommandResult {
  const line = input.trim().replace(/\s+/g, " ");
  if (!line) return { blocks: [] };
  const [rawCmd, ...rest] = line.split(" ");
  const cmd = rawCmd.toLowerCase();
  const arg = rest.join(" ");
  const { profile } = data;

  switch (cmd) {
    case "help":
      return {
        blocks: [
          t("available commands:", "muted"),
          ...COMMANDS.map((c) => t(`  ${c.padEnd(11)} ${HELP[c]}`)),
          t("tip: tab completes, ↑/↓ for history, ⌘K clears", "muted"),
        ],
      };
    case "whoami":
      return {
        blocks: [
          t(profile.name, "pink"),
          t(profile.tagline, "muted"),
          t(`status: "${profile.status}"`, "butter"),
          { type: "cat", mood: "happy" },
        ],
      };
    case "about":
      return { blocks: sectionBlocks("about", data)! };
    case "experience":
      return { blocks: sectionBlocks("experience", data)! };
    case "projects":
      return { blocks: sectionBlocks("projects", data)! };
    case "open": {
      if (!arg) return { blocks: [t("usage: open <project>", "muted")] };
      const lower = arg.toLowerCase();
      if (lower === "resume" || lower === "resume.pdf") {
        return openResume(data, [t("opening resume.pdf…", "muted")]);
      }
      const { match, candidates } = findProject(arg, data.projects);
      if (match) {
        const items = Object.entries(match.links).map(([k, href]) => ({ label: LINK_LABELS[k] ?? k, href: href! }));
        const blocks: Block[] = [t(match.title, "mint"), t(match.description)];
        if (match.tags.length) blocks.push(t(match.tags.join(" · "), "muted"));
        if (items.length) blocks.push({ type: "links", items });
        return { blocks };
      }
      if (candidates.length > 1) {
        return {
          blocks: [
            t(`'${arg}' could be:`, "muted"),
            { type: "list", items: candidates.map((p) => p.slug), tone: "mint" },
          ],
        };
      }
      return { blocks: [t(`no project named '${arg}' — try 'projects'`, "error")] };
    }
    case "resume":
      return openResume(data, [t("opening resume.pdf…", "muted")]);
    case "sudo":
      if (arg.toLowerCase() === "hire hannah") {
        return openResume(data, [
          t("permission granted ♥", "butter"),
          { type: "cat", mood: "love" },
          t("opening resume.pdf…", "muted"),
        ]);
      }
      return { blocks: [t("hannah is not in the sudoers file. this incident will be reported ✿", "error")] };
    case "contact":
      return { blocks: sectionBlocks("contact", data)! };
    case "clear":
      return { blocks: [], effect: { kind: "clear" } };
    case "ask":
      return { blocks: [t("usage: ask <question>", "muted")] };
    case "ls": {
      if (cwd === "contact") return { blocks: sectionBlocks("contact", data)! };
      const listing = children(toSegments(cwd), data);
      const items = [...(listing?.dirs.map((d) => `${d}/`) ?? []), ...(listing?.files ?? [])];
      return { blocks: [{ type: "list", items, tone: "mint" }] };
    }
    case "pwd":
      return { blocks: [t(joinPath(toSegments(cwd)))] };
    case "cd": {
      if (!arg) return { blocks: [], cwd: "~" };
      const next = resolveDir(cwd, arg);
      if (!next || !children(toSegments(next), data)) {
        const { match } = findProject(arg, data.projects);
        if (match) {
          return { blocks: [t(`'${arg}' is a project, not a directory — try: open ${match.slug}`, "muted")] };
        }
        return { blocks: [t(`cd: no such directory: ${arg}`, "error")] };
      }
      const blocks = sectionBlocks(next, data) ?? [];
      return { blocks, cwd: next };
    }
    default:
      return { blocks: [t(`command not found: ${cmd} — try 'help'`, "error")] };
  }
}
