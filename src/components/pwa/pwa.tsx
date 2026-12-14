"use client";
import * as React from "react";
import { toast } from "sonner";
import { Bell, BellOff, Download, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pushPublicKeyAction, removePushSubscriptionAction, savePushSubscriptionAction, testPushAction } from "@/actions/notifications";

/** Registers the service worker (push + offline). Rendered once in the root layout. */
export function ServiceWorkerRegister() {
  React.useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const dev = process.env.NODE_ENV !== "production";
    navigator.serviceWorker.register(dev ? "/sw.js?dev=1" : "/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** "Install app" button: native prompt on Chrome/Edge/Android, instructions on iPhone/iPad. */
export function InstallAppButton({ className }: { className?: string }) {
  const [evt, setEvt] = React.useState<BIPEvent | null>(null);
  const [ios, setIos] = React.useState(false);
  const [installed, setInstalled] = React.useState(false);
  React.useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as BIPEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", () => setInstalled(true));
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);
  if (installed) return <p className="text-sm font-semibold text-mint-600">✓ Lumi está instalada en este dispositivo.</p>;
  if (evt)
    return (
      <Button
        className={className}
        variant="gradient"
        onClick={async () => {
          await evt.prompt();
          setEvt(null);
        }}
      >
        <Download className="size-4" /> Instalar Lumi como app
      </Button>
    );
  if (ios) return <p className="text-sm text-fg-muted">En iPhone/iPad: pulsa <b>Compartir</b> → <b>Añadir a pantalla de inicio</b>.</p>;
  return <p className="text-sm text-fg-muted">Abre Lumi en Chrome, Edge o Safari y usa «Instalar app» / «Añadir a pantalla de inicio» del menú del navegador.</p>;
}

function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Enable/disable push notifications on this device. */
export function PushToggle() {
  const [state, setState] = React.useState<"loading" | "unsupported" | "denied" | "off" | "on">("loading");
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState("unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.ready;
      setState((await reg.pushManager.getSubscription()) ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  const enable = async () => {
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState(perm === "denied" ? "denied" : "off");
      const reg = await navigator.serviceWorker.ready;
      const key = await pushPublicKeyAction();
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
      const r = await savePushSubscriptionAction(JSON.parse(JSON.stringify(sub)));
      if ("error" in r) throw new Error(r.error);
      setState("on");
      toast.success("Notificaciones activadas en este dispositivo");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudieron activar.");
    } finally {
      setBusy(false);
    }
  };
  const disable = async () => {
    setBusy(true);
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await removePushSubscriptionAction(sub.endpoint);
      await sub.unsubscribe();
    }
    setState("off");
    setBusy(false);
  };

  if (state === "loading") return <div className="skeleton h-10 w-56 rounded-xl" />;
  if (state === "unsupported")
    return <p className="text-sm text-fg-muted">Este navegador no admite notificaciones push. En iPhone, instala Lumi en la pantalla de inicio primero.</p>;
  if (state === "denied") return <p className="text-sm text-fg-muted">Has bloqueado las notificaciones de Lumi en el navegador. Actívalas en los permisos del sitio.</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {state === "on" ? (
        <>
          <Button variant="secondary" loading={busy} onClick={disable}>
            <BellOff className="size-4" /> Desactivar en este dispositivo
          </Button>
          <Button
            variant="ghost"
            onClick={async () => {
              const r = await testPushAction();
              if ("error" in r) toast.error(r.error);
              else toast.success("Notificación de prueba enviada");
            }}
          >
            <Send className="size-4" /> Probar
          </Button>
        </>
      ) : (
        <Button loading={busy} onClick={enable}>
          <Bell className="size-4" /> Activar notificaciones
        </Button>
      )}
    </div>
  );
}
