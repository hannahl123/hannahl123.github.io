import type { SiteData } from "../types";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** Compact plain-text summary of the portfolio, sent to the chat worker as grounding context. */
export function buildContext(data: SiteData): string {
  const { profile, jobs, projects } = data;
  const { socials } = profile;
  return [
    `Name: ${profile.name}`,
    `Tagline: ${profile.tagline}`,
    `Status: ${profile.status}`,
    `About:\n${profile.about.join("\n")}`,
    `Resume: ${profile.resume}`,
    `Links: email ${socials.email}, GitHub ${socials.github}, LinkedIn ${socials.linkedin}, Instagram ${socials.instagram}`,
    `Experience (newest first):\n${jobs
      .map(
        (j) =>
          `- ${j.company} — ${j.role}${j.team ? ` (${j.team} team)` : ""}, ${j.dateLabel}, ${j.location}${
            j.points.length ? `\n  ${j.points.join("\n  ")}` : ""
          }`,
      )
      .join("\n")}`,
    `Projects:\n${projects
      .map((p) => {
        const links = Object.entries(p.links)
          .filter(([, href]) => href)
          .map(([k, href]) => `${k}: ${href}`)
          .join(", ");
        return `- ${p.title} (slug: ${p.slug}): ${p.description}${p.tags.length ? ` [${p.tags.join(", ")}]` : ""}${
          links ? ` — ${links}` : ""
        }`;
      })
      .join("\n")}`,
    ...(profile.interests?.length ? [`Interests and hobbies:\n${profile.interests.map((i) => `- ${i}`).join("\n")}`] : []),
    ...(profile.personality?.length
      ? [`Personality and working style:\n${profile.personality.map((i) => `- ${i}`).join("\n")}`]
      : []),
    ...(profile.faq?.length
      ? [`FAQ:\n${profile.faq.map((f) => `Q: ${f.q}\nA: ${f.a}`).join("\n")}`]
      : []),
    `Last updated: ${data.lastUpdated}`,
  ].join("\n\n");
}

function chatEndpoint(): string {
  const env = import.meta.env as Record<string, string | undefined>;
  return env.PUBLIC_CHAT_ENDPOINT?.trim() || "https://hannahl-chat.hannahl123.workers.dev";
}

/** Ask the chat worker a question. Throws with a user-safe message on failure. */
export async function askChat(question: string, data: SiteData, history: ChatMessage[]): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);
  try {
    const res = await fetch(chatEndpoint(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        question,
        history: history.slice(-8),
        context: buildContext(data),
      }),
      signal: controller.signal,
    });
    const raw = await res.text();
    let json: { answer?: unknown; error?: unknown } | undefined;
    try {
      json = raw ? JSON.parse(raw) : undefined;
    } catch {
      json = undefined;
    }
    if (!res.ok) {
      const msg = typeof json?.error === "string" ? json.error : `chat request failed (${res.status})`;
      throw new Error(msg);
    }
    if (typeof json?.answer !== "string" || !json.answer.trim()) {
      throw new Error("chat returned an empty answer");
    }
    return json.answer.trim();
  } finally {
    clearTimeout(timeout);
  }
}
