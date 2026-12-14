import Link from "next/link";
import {
  ArrowRight,
  AudioLines,
  BrainCircuit,
  CalendarCheck2,
  FileUp,
  Layers3,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { Logo, Mascot } from "@/components/brand/logo";
import { buttonClasses } from "@/components/ui/button";
import { SUBJECTS } from "@/lib/subjects";

const FEATURES = [
  {
    icon: BrainCircuit,
    title: "Un tutor que enseña, no que contesta",
    text: "Detecta qué no entiendes, cambia de explicación, te pone ejercicios a tu medida y comprueba que lo has pillado.",
    color: "#7A52FF",
  },
  {
    icon: FileUp,
    title: "Tus apuntes, convertidos en todo",
    text: "PDF, fotos, Word o PowerPoint → resumen, explicación por apartados, definiciones con su página, esquemas y examen.",
    color: "#1F9BFF",
  },
  {
    icon: AudioLines,
    title: "Escucha tus apuntes",
    text: "Clases en formato podcast, con una o dos voces, que explican de verdad. Retoma justo donde lo dejaste.",
    color: "#FF6FB5",
  },
  {
    icon: PlayCircle,
    title: "Vídeo-lecciones de cualquier tema",
    text: "Escenas animadas con narración, ejemplos, esquemas y subtítulos generadas a partir de tus apuntes.",
    color: "#FF7A6B",
  },
  {
    icon: Layers3,
    title: "Memoria a largo plazo",
    text: "Flashcards con repetición espaciada FSRS y repaso intercalado: estudias menos tiempo y recuerdas más.",
    color: "#12C08A",
  },
  {
    icon: Target,
    title: "Sabe qué te falta",
    text: "Mide tu dominio de cada concepto, encuentra el paso exacto que falla y te lo explica de otra forma.",
    color: "#FFC107",
  },
];

export default function LandingPage() {
  return (
    <div className="relative overflow-x-clip">
      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-transparent bg-bg/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" aria-label="Lumi, inicio">
            <Logo />
          </Link>
          <nav className="flex items-center gap-2">
            <Link href="/entrar" className={buttonClasses("ghost", "sm")}>
              Iniciar sesión
            </Link>
            <Link href="/registro" className={buttonClasses("primary", "sm")}>
              Empieza gratis
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="relative">
        <div className="bg-dots pointer-events-none absolute inset-0 [mask-image:radial-gradient(70%_60%_at_50%_30%,#000,transparent)]" />
        <div className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-brand-400/25 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pt-14 pb-20 lg:grid-cols-[1.1fr_0.9fr] lg:pt-20">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-surface px-3 py-1.5 text-sm font-semibold text-brand-700 shadow-card dark:border-brand-500/30 dark:text-brand-200">
              <Sparkles className="size-4" /> Tu profe particular con IA
            </span>
            <h1 className="mt-5 text-[2.7rem] leading-[1.02] font-extrabold sm:text-6xl lg:text-[4.2rem]">
              Sube tus apuntes.
              <br />
              <span className="text-gradient">Entiéndelos de verdad.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-fg-muted">
              Lumi convierte cualquier tema en explicaciones sencillas, ejemplos, esquemas, audio, vídeo,
              ejercicios y un examen para comprobar que lo has aprendido. Y se adapta a ti cada día.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/registro" className={buttonClasses("gradient", "lg")}>
                Crear mi cuenta gratis <ArrowRight className="size-5" />
              </Link>
              <Link href="/entrar" className={buttonClasses("secondary", "lg")}>
                Ya tengo cuenta
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap gap-2">
              {SUBJECTS.slice(0, 9).map((s) => (
                <span
                  key={s.slug}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold"
                  style={{ background: s.soft, color: s.color }}
                >
                  {s.emoji} {s.name}
                </span>
              ))}
            </div>
          </div>

          {/* Product preview */}
          <div className="relative mx-auto w-full max-w-md animate-fade-up [animation-delay:120ms]">
            <div className="absolute -top-6 -right-2 animate-float">
              <Mascot size={92} />
            </div>
            <div className="card space-y-3 p-4 shadow-float">
              <div className="flex items-center gap-2 text-xs font-bold text-fg-subtle uppercase">
                <span className="size-2 rounded-full bg-mint-500" /> Tutor · Modo paso a paso
              </div>
              <div className="ml-auto max-w-[85%] rounded-3xl rounded-br-lg bg-brand-600 px-4 py-3 text-sm text-white">
                No entiendo cómo se resuelve x² − 5x + 6 = 0 😩
              </div>
              <div className="max-w-[92%] rounded-3xl rounded-bl-lg bg-surface-2 px-4 py-3 text-sm">
                <p className="font-semibold">¡Vamos poco a poco! 🧩</p>
                <p className="mt-1 text-fg-muted">
                  <b className="text-fg">Paso 1.</b> Identifica a, b y c: a = 1, b = −5, c = 6.
                </p>
                <p className="mt-1 text-fg-muted">
                  <b className="text-fg">Paso 2.</b> Busca dos números que multiplicados den 6 y sumados −5…
                </p>
              </div>
              <div className="rounded-2xl border border-brand-200 bg-brand-50 p-3 dark:border-brand-500/30 dark:bg-brand-500/10">
                <p className="text-xs font-bold text-brand-700 dark:text-brand-200">¿Lo pillas? Comprueba:</p>
                <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                  <span className="rounded-xl bg-surface px-3 py-2 font-semibold">−2 y −3 ✅</span>
                  <span className="rounded-xl bg-surface px-3 py-2 text-fg-muted">2 y 3</span>
                </div>
              </div>
            </div>
            <div className="card absolute -bottom-10 -left-6 hidden w-56 p-3 shadow-float sm:block">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-2xl bg-pink-100 text-pink-500">
                  <AudioLines className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">La célula · Podcast</p>
                  <p className="text-xs text-fg-subtle">12:40 · 2 voces</p>
                </div>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3">
                <div className="h-full w-2/5 rounded-full bg-pink-400" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="text-center text-3xl font-extrabold sm:text-4xl">Un botón. Una experiencia completa.</h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-fg-muted">
          Sube unos apuntes que no entiendes y recibe todo lo necesario para aprenderlos, en el formato que mejor te
          funcione.
        </p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="card card-hover p-6">
              <span
                className="grid size-12 place-items-center rounded-2xl"
                style={{ background: `color-mix(in oklab, ${f.color} 16%, transparent)`, color: f.color }}
              >
                <f.icon className="size-6" />
              </span>
              <h3 className="mt-4 text-lg font-bold">{f.title}</h3>
              <p className="mt-1.5 text-[0.95rem] text-fg-muted">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Science + community */}
      <section className="mx-auto grid max-w-6xl gap-4 px-5 pb-16 lg:grid-cols-3">
        <div className="bg-brand-gradient relative overflow-hidden rounded-4xl p-8 text-white lg:col-span-2">
          <div className="absolute -right-10 -bottom-10 opacity-90">
            <Mascot size={180} mood="wow" />
          </div>
          <h2 className="max-w-md text-3xl font-extrabold">Diseñado con ciencia del aprendizaje</h2>
          <ul className="mt-5 max-w-md space-y-2 text-white/90">
            <li>✦ Recuperación activa en cada explicación</li>
            <li>✦ Repetición espaciada (FSRS) e intercalado de temas</li>
            <li>✦ Dificultad que se ajusta a tus aciertos</li>
            <li>✦ Detección de lagunas concepto a concepto</li>
          </ul>
        </div>
        <div className="card flex flex-col gap-4 p-8">
          <span className="grid size-12 place-items-center rounded-2xl bg-mint-100 text-mint-600">
            <Users className="size-6" />
          </span>
          <h3 className="text-xl font-bold">Comunidad de estudiantes</h3>
          <p className="text-fg-muted">
            Comparte apuntes, descubre los mejores de tu curso, sigue a otros estudiantes y valora materiales.
          </p>
          <div className="mt-auto flex items-center gap-2 text-sm text-fg-muted">
            <ShieldCheck className="size-4 text-mint-500" /> Moderación y detección de plagio
          </div>
          <div className="flex items-center gap-2 text-sm text-fg-muted">
            <CalendarCheck2 className="size-4 text-sky-500" /> Planificador de exámenes incluido
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-24">
        <div className="card flex flex-col items-center gap-5 px-6 py-12 text-center">
          <Mascot size={88} />
          <h2 className="text-3xl font-extrabold sm:text-4xl">¿Empezamos?</h2>
          <p className="max-w-lg text-fg-muted">Crea tu cuenta en 30 segundos y sube tus primeros apuntes.</p>
          <Link href="/registro" className={buttonClasses("gradient", "lg")}>
            Empieza gratis <ArrowRight className="size-5" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-line py-8 text-center text-sm text-fg-subtle">
        <Logo size={24} className="opacity-70" />
        <p className="mt-2">Hecho para aprender de verdad.</p>
      </footer>
    </div>
  );
}
