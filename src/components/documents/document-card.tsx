import Link from "next/link";
import { FileText, Image as ImageIcon, Presentation, FileType2, Loader2, AlertTriangle, ScanText, Star, Bookmark, Globe2 } from "lucide-react";
import { cn, pluralize, timeAgo } from "@/lib/utils";
import { getSubject, getLevelName } from "@/lib/subjects";
import { Badge } from "@/components/ui/primitives";

export type DocCardData = {
  id: string;
  title: string;
  subject: string;
  level: string;
  kind: string;
  status: string;
  pageCount: number;
  wordCount: number;
  updatedAt: Date;
  visibility?: string;
  keywords?: string[] | null;
  ratingAvg?: number;
  ratingCount?: number;
  saveCount?: number;
  author?: { name: string; username: string } | null;
};

export const KIND_ICON = { pdf: FileText, image: ImageIcon, pptx: Presentation, docx: FileType2, text: FileText } as const;
const KIND_LABEL: Record<string, string> = { pdf: "PDF", image: "Fotos", pptx: "Presentación", docx: "Word", text: "Texto" };

export function StatusBadge({ status }: { status: string }) {
  if (status === "ready") return null;
  if (status === "processing" || status === "uploaded")
    return (
      <Badge tone="sky">
        <Loader2 className="size-3 animate-spin" /> {status === "uploaded" ? "Pendiente" : "Procesando"}
      </Badge>
    );
  if (status === "needs_ocr")
    return (
      <Badge tone="sun">
        <ScanText className="size-3" /> Necesita OCR
      </Badge>
    );
  return (
    <Badge tone="coral">
      <AlertTriangle className="size-3" /> Error
    </Badge>
  );
}

export function DocumentCard({ doc, href, className }: { doc: DocCardData; href?: string; className?: string }) {
  const s = getSubject(doc.subject);
  const Icon = KIND_ICON[doc.kind as keyof typeof KIND_ICON] ?? FileText;
  return (
    <Link
      href={href ?? `/apuntes/${doc.id}`}
      className={cn("card card-hover group flex flex-col overflow-hidden", className)}
    >
      {/* Cover */}
      <div className="relative h-28 overflow-hidden px-4 pt-4" style={{ background: `color-mix(in oklab, ${s.color} 16%, var(--surface))` }}>
        <div
          className="absolute -top-6 -right-6 size-28 rounded-full opacity-25 blur-xl transition-transform duration-500 group-hover:scale-125"
          style={{ background: s.color }}
        />
        <div className="relative flex items-start justify-between">
          <span className="text-3xl drop-shadow-sm transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110">
            {s.emoji}
          </span>
          <div className="flex items-center gap-1.5">
            <StatusBadge status={doc.status} />
            {doc.visibility === "public" && (
              <span className="grid size-6 place-items-center rounded-full bg-white/80 text-ink-700" title="Publicado en la biblioteca">
                <Globe2 className="size-3.5" />
              </span>
            )}
          </div>
        </div>
        {/* Paper sheet */}
        <div className="absolute right-4 bottom-0 left-4 h-9 translate-y-3 rounded-t-xl bg-surface/90 px-3 pt-2 shadow-[0_-4px_12px_rgb(23_21_42/0.06)] transition-transform duration-300 group-hover:translate-y-1.5">
          <div className="h-1.5 w-2/3 rounded-full" style={{ background: s.color, opacity: 0.35 }} />
          <div className="mt-1.5 h-1.5 w-1/2 rounded-full bg-ink-200/60 dark:bg-ink-600/60" />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="line-clamp-2 leading-snug font-bold">{doc.title}</h3>
        {doc.author && (
          <p className="text-xs text-fg-muted">
            de <span className="font-semibold text-fg">{doc.author.name}</span>
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-subtle">
          <span className="inline-flex items-center gap-1 font-semibold" style={{ color: s.color }}>
            {s.name}
          </span>
          <span className="inline-flex items-center gap-1">
            <Icon className="size-3.5" /> {KIND_LABEL[doc.kind] ?? doc.kind}
            {doc.pageCount > 0 && ` · ${pluralize(doc.pageCount, "pág.", "págs.")}`}
          </span>
          {doc.ratingCount ? (
            <span className="inline-flex items-center gap-0.5">
              <Star className="size-3.5 fill-sun-400 text-sun-400" /> {doc.ratingAvg?.toFixed(1)}
            </span>
          ) : null}
          {doc.saveCount ? (
            <span className="inline-flex items-center gap-0.5">
              <Bookmark className="size-3.5" /> {doc.saveCount}
            </span>
          ) : null}
        </div>
        <div className="flex items-center justify-between text-[0.7rem] text-fg-subtle">
          <span>{getLevelName(doc.level)}</span>
          <span suppressHydrationWarning>{timeAgo(doc.updatedAt)}</span>
        </div>
      </div>
    </Link>
  );
}
