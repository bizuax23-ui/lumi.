"use client";

import * as React from "react";
import { Dialog as RDialog, DropdownMenu as RMenu, Tabs as RTabs, Tooltip as RTooltip } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/* ── Dialog: centered on desktop, bottom sheet on mobile ─────────────────── */
export const Dialog = RDialog.Root;
export const DialogTrigger = RDialog.Trigger;
export const DialogClose = RDialog.Close;

export function DialogContent({
  title,
  description,
  children,
  className,
  wide,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  wide?: boolean;
}) {
  return (
    <RDialog.Portal>
      <RDialog.Overlay className="fixed inset-0 z-50 bg-ink-950/45 backdrop-blur-[3px] data-[state=open]:animate-fade-in" />
      <RDialog.Content
        className={cn(
          "fixed z-50 flex max-h-[92dvh] w-full flex-col overflow-hidden bg-surface shadow-float outline-none",
          "inset-x-0 bottom-0 rounded-t-4xl data-[state=open]:animate-fade-up",
          "sm:inset-x-auto sm:bottom-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-4xl sm:data-[state=open]:animate-pop",
          wide ? "sm:max-w-2xl" : "sm:max-w-lg",
          className,
        )}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-surface-3 sm:hidden" aria-hidden />
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-2">
          <div>
            <RDialog.Title className="font-display text-xl font-bold">{title}</RDialog.Title>
            {description ? (
              <RDialog.Description className="mt-1 text-sm text-fg-muted">{description}</RDialog.Description>
            ) : (
              <RDialog.Description className="sr-only">{title}</RDialog.Description>
            )}
          </div>
          <RDialog.Close className="-mr-2 grid size-9 shrink-0 place-items-center rounded-xl text-fg-subtle hover:bg-surface-2 hover:text-fg">
            <X className="size-5" />
            <span className="sr-only">Cerrar</span>
          </RDialog.Close>
        </div>
        <div className="overflow-y-auto px-6 pt-2 pb-6 safe-bottom">{children}</div>
      </RDialog.Content>
    </RDialog.Portal>
  );
}

/* ── Dropdown menu ───────────────────────────────────────────────────────── */
export const Menu = RMenu.Root;
export const MenuTrigger = RMenu.Trigger;

export function MenuContent({
  children,
  align = "end",
  className,
}: {
  children: React.ReactNode;
  align?: "start" | "end" | "center";
  className?: string;
}) {
  return (
    <RMenu.Portal>
      <RMenu.Content
        align={align}
        sideOffset={8}
        className={cn(
          "z-50 min-w-52 rounded-2xl border border-line bg-surface p-1.5 shadow-float data-[state=open]:animate-pop",
          className,
        )}
      >
        {children}
      </RMenu.Content>
    </RMenu.Portal>
  );
}

export function MenuItem({
  children,
  onSelect,
  danger,
  icon,
  asChild,
}: {
  children: React.ReactNode;
  onSelect?: (e: Event) => void;
  danger?: boolean;
  icon?: React.ReactNode;
  asChild?: boolean;
}) {
  return (
    <RMenu.Item
      onSelect={onSelect}
      asChild={asChild}
      className={cn(
        "flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium outline-none select-none",
        "data-[highlighted]:bg-surface-2",
        danger ? "text-coral-600" : "text-fg",
      )}
    >
      {asChild ? (
        children
      ) : (
        <span className="flex items-center gap-2.5">
          {icon && <span className="text-fg-subtle [&>svg]:size-4">{icon}</span>}
          {children}
        </span>
      )}
    </RMenu.Item>
  );
}

export function MenuSeparator() {
  return <RMenu.Separator className="my-1 h-px bg-line" />;
}

/* ── Tabs (pill style) ───────────────────────────────────────────────────── */
export const Tabs = RTabs.Root;
export const TabsContent = RTabs.Content;

export function TabsList({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <RTabs.List
      className={cn(
        "scrollbar-none flex gap-1 overflow-x-auto rounded-2xl bg-surface-2 p-1 [mask-image:linear-gradient(90deg,#000_92%,transparent)] sm:[mask-image:none]",
        className,
      )}
    >
      {children}
    </RTabs.List>
  );
}

export function TabsTrigger({
  value,
  children,
  className,
}: {
  value: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <RTabs.Trigger
      value={value}
      className={cn(
        "flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold whitespace-nowrap text-fg-muted transition-all",
        "hover:text-fg data-[state=active]:bg-surface data-[state=active]:text-fg data-[state=active]:shadow-[0_1px_3px_rgb(23_21_42/0.1)]",
        className,
      )}
    >
      {children}
    </RTabs.Trigger>
  );
}

/* ── Tooltip ─────────────────────────────────────────────────────────────── */
export function Tip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <RTooltip.Provider delayDuration={300}>
      <RTooltip.Root>
        <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
        <RTooltip.Portal>
          <RTooltip.Content
            sideOffset={6}
            className="z-50 rounded-lg bg-ink-900 px-2.5 py-1.5 text-xs font-semibold text-white shadow-float data-[state=delayed-open]:animate-fade-in"
          >
            {label}
          </RTooltip.Content>
        </RTooltip.Portal>
      </RTooltip.Root>
    </RTooltip.Provider>
  );
}
