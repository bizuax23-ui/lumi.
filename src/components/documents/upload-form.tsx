"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  UploadCloud,
  Camera,
  ClipboardPaste,
  FileText,
  X,
  ArrowUp,
  ArrowDown,
  Check,
  Loader2,
  AlertTriangle,
  Sparkles,
  ImagePlus,
  Lock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Notice, Select, Textarea, ProgressBar } from "@/components/ui/primitives";
import { SUBJECTS, LEVELS } from "@/lib/subjects";
import { cn, formatBytes } from "@/lib/utils";

type Mode = "file" | "photos" | "text";
type Phase = "idle" | "uploading" | "processing" | "done" | "error";

const FILE_ACCEPT =
  ".pdf,.docx,.pptx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/markdown,image/*";
const MAX_BYTES = 25 * 1024 * 1024;

function titleFromName(name: string) {
  return name
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

/** Downscale phone photos (often 5–12 MB) to ~2000px JPEG: faster uploads, same OCR quality. */
async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif" || file.size < 900_000) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.86));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

function uploadWithProgress(
  target: { kind: "signed" | "server"; url: string; mime: string },
  file: Blob,
  onProgress: (loaded: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", target.url);
    let body: XMLHttpRequestBodyInit = file;
    if (target.kind === "signed") {
      // Supabase signed upload URL expects multipart form data with the file.
      const fd = new FormData();
      fd.append("cacheControl", "3600");
      fd.append("", file);
      body = fd;
      xhr.setRequestHeader("x-upsert", "true");
    } else {
      xhr.setRequestHeader("Content-Type", target.mime);
    }
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let msg = "No se pudo subir el archivo.";
      try {
        msg = JSON.parse(xhr.responseText).error ?? msg;
      } catch {}
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error("Fallo de conexión durante la subida."));
    xhr.send(body);
  });
}

export function UploadForm({
  defaultLevel,
  favoriteSubjects,
  aiReady,
}: {
  defaultLevel: string;
  favoriteSubjects: string[];
  aiReady: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = React.useState<Mode>("file");
  const [file, setFile] = React.useState<File | null>(null);
  const [photos, setPhotos] = React.useState<{ file: File; url: string }[]>([]);
  const [text, setText] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [titleTouched, setTitleTouched] = React.useState(false);
  const [subject, setSubject] = React.useState(favoriteSubjects[0] ?? "");
  const [level, setLevel] = React.useState(defaultLevel);
  const [description, setDescription] = React.useState("");
  const [phase, setPhase] = React.useState<Phase>("idle");
  const [progress, setProgress] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const [docId, setDocId] = React.useState<string | null>(null);
  const [processMsg, setProcessMsg] = React.useState("");
  const fileInput = React.useRef<HTMLInputElement>(null);
  const photoInput = React.useRef<HTMLInputElement>(null);
  const cameraInput = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const suggestTitle = (t: string) => {
    if (!titleTouched) setTitle(t.slice(0, 140));
  };

  const acceptFiles = async (list: FileList | File[]) => {
    setError(null);
    const files = Array.from(list);
    if (!files.length) return;
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (images.length === files.length && (mode === "photos" || files.length > 1)) {
      setMode("photos");
      return addPhotos(images);
    }
    if (files.length > 1) return setError("Sube un solo archivo a la vez (o varias fotos de la misma lección).");
    const f = files[0];
    if (f.size > MAX_BYTES) return setError(`El archivo pesa ${formatBytes(f.size)}; el máximo es 25 MB.`);
    if (f.type.startsWith("image/")) {
      setMode("photos");
      return addPhotos([f]);
    }
    setFile(f);
    setMode("file");
    suggestTitle(titleFromName(f.name));
  };

  const addPhotos = async (files: File[]) => {
    const room = 20 - photos.length;
    if (room <= 0) return setError("Máximo 20 fotos por documento.");
    const compressed = await Promise.all(files.slice(0, room).map(compressImage));
    const tooBig = compressed.find((f) => f.size > MAX_BYTES);
    if (tooBig) return setError(`${tooBig.name} supera 25 MB.`);
    setPhotos((p) => [...p, ...compressed.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
    if (files.length > room) setError("Solo se han añadido las primeras 20 fotos.");
    suggestTitle(title || "Apuntes de " + new Date().toLocaleDateString("es-ES", { day: "numeric", month: "long" }));
  };

  const movePhoto = (i: number, dir: -1 | 1) =>
    setPhotos((p) => {
      const n = [...p];
      const j = i + dir;
      if (j < 0 || j >= n.length) return p;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  const removePhoto = (i: number) =>
    setPhotos((p) => {
      URL.revokeObjectURL(p[i].url);
      return p.filter((_, k) => k !== i);
    });

  const payloadFiles = (): File[] => {
    if (mode === "file") return file ? [file] : [];
    if (mode === "photos") return photos.map((p) => p.file);
    if (text.trim().length < 40) return [];
    return [new File([text], "texto.txt", { type: "text/plain" })];
  };

  const ready = payloadFiles().length > 0 && title.trim().length >= 2 && !!subject;

  const processDoc = async (id: string) => {
    setPhase("processing");
    setProcessMsg(mode === "photos" ? "Reconociendo el texto de tus fotos…" : "Leyendo el contenido…");
    const res = await fetch(`/api/documents/${id}/process`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok && res.status !== 422) throw new Error(data.error ?? "No se pudo procesar el documento.");
    if (data.status === "failed") throw new Error(data.detail || "No se encontró texto en el archivo.");
    setPhase("done");
    router.push(`/apuntes/${id}`);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const files = payloadFiles();
    if (!ready) return;
    setError(null);
    setPhase("uploading");
    setProgress(0);
    try {
      const res = await fetch("/api/uploads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          subject,
          level,
          description: description.trim(),
          files: files.map((f) => ({ name: f.name, type: f.type, size: f.size })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo iniciar la subida.");
      setDocId(data.id);
      const total = files.reduce((a, f) => a + f.size, 0);
      const loaded = new Array(files.length).fill(0);
      // Upload up to 3 files in parallel.
      let next = 0;
      const worker = async () => {
        while (next < files.length) {
          const i = next++;
          await uploadWithProgress(data.targets[i], files[i], (l) => {
            loaded[i] = l;
            setProgress(Math.round((loaded.reduce((a, b) => a + b, 0) / total) * 100));
          });
          loaded[i] = files[i].size;
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      setProgress(100);
      await processDoc(data.id);
    } catch (err) {
      setPhase("error");
      setError(err instanceof Error ? err.message : "Algo ha fallado.");
    }
  };

  const busy = phase === "uploading" || phase === "processing" || phase === "done";

  return (
    <form onSubmit={submit} className="grid gap-5 lg:grid-cols-[1.25fr_1fr]">
      {/* Left: content */}
      <div className="space-y-4">
        <div className="flex gap-1 rounded-2xl bg-surface-2 p-1" role="tablist" aria-label="Tipo de contenido">
          {(
            [
              ["file", UploadCloud, "Archivo"],
              ["photos", Camera, "Fotos"],
              ["text", ClipboardPaste, "Pegar texto"],
            ] as const
          ).map(([m, Icon, label]) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              disabled={busy}
              onClick={() => setMode(m)}
              className={cn(
                "flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition-all",
                mode === m ? "bg-surface text-fg shadow-[0_1px_3px_rgb(23_21_42/0.1)]" : "text-fg-muted hover:text-fg",
              )}
            >
              <Icon className="size-4" /> {label}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={mode}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            {mode === "file" && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  acceptFiles(e.dataTransfer.files);
                }}
                className={cn(
                  "relative flex min-h-[300px] flex-col items-center justify-center rounded-3xl border-2 border-dashed p-8 text-center transition-all",
                  dragging ? "scale-[1.01] border-brand-500 bg-brand-50 dark:bg-brand-500/10" : "border-line-strong bg-surface",
                )}
              >
                {file ? (
                  <div className="flex w-full max-w-sm items-center gap-3 rounded-2xl border border-line bg-surface-2 p-3 text-left">
                    <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15">
                      <FileText className="size-6" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{file.name}</span>
                      <span className="text-xs text-fg-muted">{formatBytes(file.size)}</span>
                    </span>
                    {!busy && (
                      <Button type="button" size="icon-sm" variant="ghost" aria-label="Quitar archivo" onClick={() => setFile(null)}>
                        <X className="size-4" />
                      </Button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="mb-4 grid size-16 animate-float place-items-center rounded-3xl bg-brand-gradient text-white shadow-pop">
                      <UploadCloud className="size-7" />
                    </div>
                    <p className="text-lg font-bold">Arrastra tu archivo aquí</p>
                    <p className="mt-1 text-sm text-fg-muted">PDF, Word, PowerPoint, imágenes o texto · máx. 25 MB</p>
                    <Button type="button" variant="secondary" className="mt-5" onClick={() => fileInput.current?.click()}>
                      Elegir archivo
                    </Button>
                  </>
                )}
                <input
                  ref={fileInput}
                  type="file"
                  accept={FILE_ACCEPT}
                  className="sr-only"
                  onChange={(e) => {
                    if (e.target.files) acceptFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>
            )}

            {mode === "photos" && (
              <div className="rounded-3xl border border-line bg-surface p-4">
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                  {photos.map((p, i) => (
                    <div key={p.url} className="group relative aspect-[3/4] overflow-hidden rounded-2xl border border-line bg-surface-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.url} alt={`Página ${i + 1}`} className="size-full object-cover" />
                      <span className="absolute top-1.5 left-1.5 rounded-full bg-ink-900/75 px-2 py-0.5 text-[0.7rem] font-bold text-white">
                        {i + 1}
                      </span>
                      {!busy && (
                        <div className="absolute inset-x-1.5 bottom-1.5 flex justify-between opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
                          <span className="flex gap-1">
                            <button type="button" aria-label="Mover antes" onClick={() => movePhoto(i, -1)} className="grid size-7 place-items-center rounded-lg bg-white/90 text-ink-800 shadow">
                              <ArrowUp className="size-3.5 -rotate-90" />
                            </button>
                            <button type="button" aria-label="Mover después" onClick={() => movePhoto(i, 1)} className="grid size-7 place-items-center rounded-lg bg-white/90 text-ink-800 shadow">
                              <ArrowDown className="size-3.5 -rotate-90" />
                            </button>
                          </span>
                          <button type="button" aria-label="Quitar foto" onClick={() => removePhoto(i)} className="grid size-7 place-items-center rounded-lg bg-coral-500 text-white shadow">
                            <X className="size-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                  {photos.length < 20 && !busy && (
                    <>
                      <button
                        type="button"
                        onClick={() => cameraInput.current?.click()}
                        className="flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand-300 bg-brand-50/60 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 sm:hidden dark:border-brand-500/40 dark:bg-brand-500/10 dark:text-brand-200"
                      >
                        <Camera className="size-6" /> Hacer foto
                      </button>
                      <button
                        type="button"
                        onClick={() => photoInput.current?.click()}
                        className="flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong text-sm font-semibold text-fg-muted transition-colors hover:bg-surface-2"
                      >
                        <ImagePlus className="size-6" /> Añadir fotos
                      </button>
                    </>
                  )}
                </div>
                <p className="mt-3 text-xs text-fg-subtle">
                  {photos.length}/20 fotos · Ordénalas como las páginas de tu cuaderno. Consejo: buena luz y la hoja entera en el encuadre.
                </p>
                <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { if (e.target.files) addPhotos(Array.from(e.target.files)); e.target.value = ""; }} />
                <input ref={photoInput} type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { if (e.target.files) addPhotos(Array.from(e.target.files)); e.target.value = ""; }} />
              </div>
            )}

            {mode === "text" && (
              <div className="rounded-3xl border border-line bg-surface p-4">
                <Textarea
                  value={text}
                  disabled={busy}
                  onChange={(e) => {
                    setText(e.target.value);
                    const first = e.target.value.trim().split("\n")[0] ?? "";
                    if (first.length > 3 && first.length < 90) suggestTitle(first.replace(/^#+\s*/, ""));
                  }}
                  rows={14}
                  placeholder="Pega aquí el tema, tus apuntes o el texto que quieras estudiar…"
                  className="min-h-[300px] border-0 bg-transparent p-1 focus:ring-0"
                />
                <p className="mt-2 text-right text-xs text-fg-subtle">
                  {text.trim() ? text.trim().split(/\s+/).length : 0} palabras {text.trim().length > 0 && text.trim().length < 40 && "· escribe un poco más"}
                </p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {!aiReady && (
          <Notice tone="pending" icon={<Sparkles className="size-4" />} title="IA pendiente de configurar">
            Tus apuntes se leerán y analizarán con el motor local de Lumi (resumen extractivo, conceptos, esquema y preguntas). Las
            explicaciones con IA, el tutor y la lectura de apuntes escritos a mano mejoran mucho al configurar la clave de IA.
          </Notice>
        )}
      </div>

      {/* Right: details */}
      <div className="space-y-4">
        <div className="card space-y-4 p-5">
          <Field label="Título" htmlFor="doc-title">
            <Input
              id="doc-title"
              value={title}
              maxLength={140}
              disabled={busy}
              onChange={(e) => {
                setTitle(e.target.value);
                setTitleTouched(true);
              }}
              placeholder="Ej.: Tema 4 · La célula"
              required
            />
          </Field>
          <div>
            <p className="mb-2 text-sm font-semibold">Asignatura</p>
            <div className="flex flex-wrap gap-1.5">
              {[...SUBJECTS]
                .sort((a, b) => Number(favoriteSubjects.includes(b.slug)) - Number(favoriteSubjects.includes(a.slug)))
                .map((s) => (
                  <button
                    key={s.slug}
                    type="button"
                    disabled={busy}
                    onClick={() => setSubject(s.slug)}
                    aria-pressed={subject === s.slug}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-sm font-semibold transition-all",
                      subject === s.slug ? "scale-[1.03] border-transparent text-white shadow-md" : "border-line bg-surface hover:bg-surface-2",
                    )}
                    style={subject === s.slug ? { background: s.color } : undefined}
                  >
                    {s.emoji} {s.name}
                  </button>
                ))}
            </div>
          </div>
          <Field label="Nivel" htmlFor="doc-level">
            <Select id="doc-level" value={level} disabled={busy} onChange={(e) => setLevel(e.target.value)}>
              {LEVELS.map((l) => (
                <option key={l.slug} value={l.slug}>
                  {l.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Descripción (opcional)" htmlFor="doc-desc">
            <Textarea
              id="doc-desc"
              rows={2}
              maxLength={600}
              disabled={busy}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="¿De qué trata? ¿Para qué examen es?"
            />
          </Field>
          <p className="flex items-center gap-1.5 text-xs text-fg-subtle">
            <Lock className="size-3.5" /> Privado. Solo tú puedes verlo hasta que lo publiques.
          </p>
        </div>

        {error && (
          <Notice
            tone="danger"
            icon={<AlertTriangle className="size-4" />}
            title="No se ha podido completar"
            action={
              phase === "error" && docId ? (
                <Button type="button" size="sm" variant="secondary" onClick={() => processDoc(docId).catch((e) => { setPhase("error"); setError(e.message); })}>
                  Reintentar
                </Button>
              ) : undefined
            }
          >
            {error}
          </Notice>
        )}

        {busy ? (
          <div className="card space-y-4 p-5" aria-live="polite">
            {[
              { key: "uploading", label: phase === "uploading" ? `Subiendo… ${progress}%` : "Subido" },
              { key: "processing", label: phase === "processing" ? processMsg : "Leer y analizar" },
              { key: "done", label: "Abrir tu espacio de estudio" },
            ].map((step, i) => {
              const order = ["uploading", "processing", "done"];
              const cur = order.indexOf(phase);
              const state = i < cur ? "done" : i === cur ? "active" : "todo";
              return (
                <div key={step.key} className="flex items-center gap-3">
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold transition-colors",
                      state === "done" && "bg-mint-500 text-white",
                      state === "active" && "bg-brand-600 text-white",
                      state === "todo" && "bg-surface-2 text-fg-subtle",
                    )}
                  >
                    {state === "done" ? <Check className="size-4" /> : state === "active" ? <Loader2 className="size-4 animate-spin" /> : i + 1}
                  </span>
                  <span className={cn("text-sm font-semibold", state === "todo" && "text-fg-subtle")}>{step.label}</span>
                </div>
              );
            })}
            {phase === "uploading" && <ProgressBar value={progress} />}
            {phase === "processing" && (
              <p className="text-xs text-fg-muted">
                {mode === "photos" ? "Las fotos pueden tardar un poco más: se reconoce el texto página a página." : "Esto suele tardar unos segundos."}
              </p>
            )}
          </div>
        ) : (
          <Button type="submit" variant="gradient" size="lg" className="w-full" disabled={!ready}>
            <Sparkles className="size-4" /> Subir y analizar
          </Button>
        )}
      </div>
    </form>
  );
}
