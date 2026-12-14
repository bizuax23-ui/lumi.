"use client";
import * as React from "react";

let seq = 0;

export default function MermaidBlock({ code }: { code: string }) {
  const [svg, setSvg] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    // Wait for the fence to stop changing (streaming) before rendering.
    const t = setTimeout(async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        const dark = document.documentElement.classList.contains("dark");
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: dark ? "dark" : "base",
          fontFamily: "inherit",
          themeVariables: dark
            ? {}
            : { primaryColor: "#efe9ff", primaryBorderColor: "#7a52ff", lineColor: "#8d86a8", primaryTextColor: "#17152a" },
        });
        const { svg } = await mermaid.render(`lumi-mmd-${++seq}`, code);
        if (!cancelled) {
          setSvg(svg);
          setFailed(false);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [code]);

  if (failed)
    return (
      <pre className="my-3 overflow-x-auto rounded-2xl bg-surface-2 p-4 text-xs text-fg-muted">
        <code>{code}</code>
      </pre>
    );
  if (!svg) return <div className="skeleton my-3 h-40 rounded-2xl" />;
  return (
    <div
      className="my-3 flex justify-center overflow-x-auto rounded-2xl border border-line bg-surface p-4 [&_svg]:h-auto [&_svg]:max-w-full"
      // Mermaid output is sanitized (securityLevel: "strict").
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
