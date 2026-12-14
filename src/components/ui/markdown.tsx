"use client";
import * as React from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { BookOpen, Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";

const CITE_RE = /\[(p\.|pág\.|diap\.|foto|sección)\s*(\d+)(?:\s*[-–]\s*(\d+))?\]/gi;

/** Turn "[p. 3]" citations into links we can render as chips. */
function linkCitations(md: string) {
  return md.replace(CITE_RE, (_m, label: string, a: string, b?: string) => {
    const text = `${label.toLowerCase().startsWith("p") ? "p." : label} ${a}${b ? `–${b}` : ""}`;
    return `[${text}](#cite-${a})`;
  });
}

type Segment = { kind: "md" | "apuntes" | "extra"; text: string };

/** Split ":::apuntes … :::" and ":::extra … :::" blocks (tolerates an unclosed block while streaming). */
export function splitBlocks(md: string): Segment[] {
  const out: Segment[] = [];
  const re = /^:::(apuntes|extra)\s*$/gm;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md))) {
    if (m.index > last) out.push({ kind: "md", text: md.slice(last, m.index) });
    const start = m.index + m[0].length;
    const end = md.indexOf("\n:::", start);
    if (end === -1) {
      out.push({ kind: m[1] as Segment["kind"], text: md.slice(start) });
      last = md.length;
      break;
    }
    out.push({ kind: m[1] as Segment["kind"], text: md.slice(start, end) });
    last = end + 4;
    re.lastIndex = last;
  }
  if (last < md.length) out.push({ kind: "md", text: md.slice(last) });
  return out.filter((s) => s.text.trim());
}

const MermaidBlock = React.lazy(() => import("./mermaid-block"));

export type MarkdownProps = {
  children: string;
  className?: string;
  onCite?: (page: number) => void;
  /** Render custom fenced blocks (e.g. ```quiz) — return null to fall back to a code block. */
  renderFence?: (lang: string, code: string) => React.ReactNode | null;
  compact?: boolean;
};

export function Markdown({ children, className, onCite, renderFence, compact }: MarkdownProps) {
  const components = React.useMemo<Components>(
    () => ({
      a({ href, children: c, ...rest }) {
        if (href?.startsWith("#cite-")) {
          const page = Number(href.slice(6));
          return (
            <button
              type="button"
              onClick={() => onCite?.(page)}
              className="mx-0.5 inline-flex translate-y-[-1px] items-center gap-0.5 rounded-md bg-brand-50 px-1.5 py-px align-middle text-[0.72em] font-bold text-brand-700 no-underline transition-colors hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-200"
              title="Ver en los apuntes"
            >
              <BookOpen className="size-3" />
              {c}
            </button>
          );
        }
        const external = href?.startsWith("http");
        return (
          <a href={href} {...rest} {...(external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}>
            {c}
          </a>
        );
      },
      pre({ children: c }) {
        return <>{c}</>;
      },
      code({ className: cls, children: c, ...rest }) {
        const lang = /language-(\w+)/.exec(cls ?? "")?.[1];
        const code = String(c ?? "").replace(/\n$/, "");
        if (!lang && !code.includes("\n")) return <code {...rest}>{c}</code>;
        if (lang && renderFence) {
          const custom = renderFence(lang, code);
          if (custom) return <>{custom}</>;
        }
        if (lang === "mermaid")
          return (
            <React.Suspense fallback={<div className="skeleton my-3 h-40 rounded-2xl" />}>
              <MermaidBlock code={code} />
            </React.Suspense>
          );
        return (
          <pre className="my-3 overflow-x-auto rounded-2xl bg-ink-900 p-4 text-[0.85em] text-ink-50">
            <code>{code}</code>
          </pre>
        );
      },
      table({ children: c }) {
        return (
          <div className="my-3 overflow-x-auto rounded-2xl border border-line">
            <table>{c}</table>
          </div>
        );
      },
    }),
    [onCite, renderFence],
  );

  const segments = splitBlocks(children);
  const render = (text: string) => (
    <ReactMarkdown remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: true }]]} rehypePlugins={[rehypeKatex]} components={components}>
      {linkCitations(text)}
    </ReactMarkdown>
  );

  return (
    <div className={cn("prose-lumi", compact && "prose-compact", className)}>
      {segments.map((s, i) =>
        s.kind === "md" ? (
          <React.Fragment key={i}>{render(s.text)}</React.Fragment>
        ) : (
          <div
            key={i}
            className={cn(
              "my-3 rounded-2xl border px-4 py-3",
              s.kind === "apuntes"
                ? "border-brand-200 bg-brand-50/60 dark:border-brand-500/30 dark:bg-brand-500/10"
                : "border-sun-300/70 bg-sun-100/50 dark:border-sun-500/30 dark:bg-sun-500/10",
            )}
          >
            <p
              className={cn(
                "mb-1 flex items-center gap-1.5 text-xs font-bold tracking-wide uppercase",
                s.kind === "apuntes" ? "text-brand-700 dark:text-brand-200" : "text-sun-600 dark:text-sun-300",
              )}
            >
              {s.kind === "apuntes" ? <BookOpen className="size-3.5" /> : <Lightbulb className="size-3.5" />}
              {s.kind === "apuntes" ? "Según tus apuntes" : "Información complementaria (no está en tus apuntes)"}
            </p>
            {render(s.text)}
          </div>
        ),
      )}
    </div>
  );
}
