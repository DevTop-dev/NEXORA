import type { Block, Report } from "./ai";
import { download, toCSV } from "./utils";

export function blocksToMarkdown(title: string, blocks: Block[]) {
  const out: string[] = [`# ${title}`, ""];
  for (const b of blocks) {
    if (b.type === "text") out.push(b.text, "");
    if (b.type === "metrics") out.push(...b.items.map((m) => `- **${m.label}:** ${m.value}${m.delta !== undefined ? ` (${m.delta >= 0 ? "+" : ""}${m.delta.toFixed(1)}%)` : ""}`), "");
    if (b.type === "table") {
      if (b.title) out.push(`## ${b.title}`, "");
      out.push(`| ${b.columns.join(" | ")} |`, `| ${b.columns.map(() => "---").join(" | ")} |`, ...b.rows.map((r) => `| ${r.join(" | ")} |`), "");
    }
    if (b.type === "chart") {
      const keys = Object.keys(b.data[0] ?? {});
      out.push(`## ${b.title}`, "", `| ${keys.join(" | ")} |`, `| ${keys.map(() => "---").join(" | ")} |`, ...b.data.map((r) => `| ${keys.map((k) => (typeof r[k] === "number" ? Math.round(r[k] as number) : r[k] ?? "")).join(" | ")} |`), "");
    }
    if (b.type === "recs") out.push("## Recommendations", "", ...b.items.map((r) => `- **${r.title}** (${r.impact} impact) — ${r.detail}`), "");
  }
  return out.join("\n");
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const exportReportMarkdown = (r: Report) => download(`${slug(r.title)}.md`, blocksToMarkdown(r.title, r.blocks), "text/markdown");
export const exportReportJSON = (r: Report) => download(`${slug(r.title)}.json`, JSON.stringify(r, null, 2), "application/json");
export const exportCSV = (name: string, rows: Record<string, string | number>[]) => download(`${slug(name)}.csv`, toCSV(rows), "text/csv");
export const exportJSON = (name: string, data: unknown) => download(`${slug(name)}.json`, JSON.stringify(data, null, 2), "application/json");
