import Link from "next/link";
import { Logo, Mascot } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="bg-brand-gradient relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col">
        <Link href="/" className="[&_span]:text-white">
          <Logo />
        </Link>
        <div className="my-auto max-w-md">
          <Mascot size={140} className="animate-float" />
          <h2 className="mt-8 text-4xl leading-tight font-extrabold">
            Aprender es más fácil cuando alguien te lo explica bien.
          </h2>
          <p className="mt-4 text-lg text-white/80">
            Lumi te explica cualquier tema a tu ritmo, con tus apuntes, y comprueba que lo has entendido.
          </p>
        </div>
        <div className="flex gap-6 text-sm text-white/70">
          <span>✦ Explicaciones a tu nivel</span>
          <span>✦ Audio y vídeo</span>
          <span>✦ Repaso inteligente</span>
        </div>
        <div className="pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full bg-pink-400/30 blur-3xl" />
      </aside>
      <main className="flex flex-col px-5 py-8 sm:px-10">
        <Link href="/" className="lg:hidden">
          <Logo />
        </Link>
        <div className="mx-auto my-auto w-full max-w-md py-10">{children}</div>
      </main>
    </div>
  );
}
