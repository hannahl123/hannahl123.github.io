import { slugify } from "../format";
import type { SiteData } from "../types";
import { COMMANDS, dirsIn } from "./commands";

/** Tab completion: completes the command, a project after `open`, or a directory after `cd`. */
export function complete(input: string, data: SiteData, cwd = "~"): { value: string; options: string[] } {
  const lower = input.toLowerCase();
  const openMatch = /^open\s+(.*)$/.exec(lower);
  if (openMatch) {
    const q = slugify(openMatch[1]);
    const options = data.projects.map((p) => p.slug).filter((s) => s.startsWith(q));
    return { value: options.length === 1 ? `open ${options[0]}` : input, options };
  }
  const cdMatch = /^cd\s+(.*)$/.exec(lower);
  if (cdMatch) {
    const q = cdMatch[1];
    const options = dirsIn(cwd, data).filter((d) => d.startsWith(q));
    const parent = q === "." ? [] : [".."];
    const all = q.startsWith(".") ? [...parent, ...options] : options;
    return { value: all.length === 1 ? `cd ${all[0]}` : input, options: all };
  }
  const q = lower.trim();
  const options = COMMANDS.filter((c) => c.startsWith(q));
  return { value: options.length === 1 ? options[0] : input, options: [...options] };
}
