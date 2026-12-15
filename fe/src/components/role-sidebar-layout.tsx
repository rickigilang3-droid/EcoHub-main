"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Leaf, LogOut, Menu, X, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationBell } from "@/components/notification-bell";

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  active?: boolean;
  onClick?: () => void;
  href?: string;
  badgeCount?: number;
  alertDot?: boolean;
}

export interface SidebarSection {
  title: string;
  items: SidebarNavItem[];
}

interface RoleSidebarLayoutProps {
  brandTitle?: string;
  brandAccent?: string;
  brandSubtitle?: string;
  roleBadge: string;
  accentTone?: "emerald" | "sky";
  activeTitle: string;
  activeSubtitle?: string;
  sections: SidebarSection[];
  userName?: string;
  userEmail?: string;
  onLogout: () => void;
  topRightExtra?: React.ReactNode;
  children: React.ReactNode;
}

export function RoleSidebarLayout({
  brandTitle = "Eco",
  brandAccent = "Hub",
  brandSubtitle,
  roleBadge,
  accentTone = "emerald",
  activeTitle,
  activeSubtitle,
  sections,
  userName,
  userEmail,
  onLogout,
  topRightExtra,
  children,
}: RoleSidebarLayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isSky = accentTone === "sky";
  const activeItemClasses = isSky
    ? "bg-sky-600 text-white shadow-sm"
    : "bg-primary text-primary-foreground shadow-sm";
  const badgePillClasses = isSky
    ? "bg-sky-500/10 border-sky-500/20 text-sky-600 dark:text-sky-400"
    : "bg-primary/10 border-primary/20 text-primary";
  const brandIconBoxClasses = isSky
    ? "bg-sky-500/10 text-sky-600 dark:text-sky-400"
    : "bg-primary/10 text-primary";

  const renderSidebarBody = (onNavigate?: () => void) => (
    <div className="flex flex-col h-full bg-card text-card-foreground">
      {/* Brand Header */}
      <div className="px-4 py-3 border-b border-border space-y-2">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 group"
        >
          <div className={`p-1.5 rounded-xl shrink-0 ${brandIconBoxClasses}`}>
            <Leaf className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-lg font-heading font-extrabold tracking-tight leading-none">
              {brandTitle}
              <span className={isSky ? "text-sky-600 dark:text-sky-400" : "text-primary"}>
                {brandAccent}
              </span>
            </div>
            {brandSubtitle && (
              <p className="text-[11px] text-muted-foreground font-medium truncate mt-0.5">
                {brandSubtitle}
              </p>
            )}
          </div>
        </Link>
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badgePillClasses}`}
        >
          {roleBadge}
        </span>
      </div>

      {/* Navigation Sections */}
      <nav
        className="flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-3 py-2.5 space-y-3.5"
        aria-label="Navigasi Utama"
      >
        {sections.map((section) => (
          <div key={section.title} className="space-y-0.5">
            <p className="px-3 text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground mb-1">
              {section.title}
            </p>
            {section.items.map((item) => {
              const Icon = item.icon;
              const baseClass = `w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer ${
                item.active
                  ? activeItemClasses
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
              }`;

              const innerContent = (
                <>
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {item.alertDot && (
                      <span
                        className="w-2 h-2 rounded-full bg-amber-400"
                        title="Perlu perhatian"
                      />
                    )}
                    {typeof item.badgeCount === "number" && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          item.active
                            ? "bg-white/20 text-white"
                            : "bg-muted text-foreground"
                        }`}
                      >
                        {item.badgeCount}
                      </span>
                    )}
                  </span>
                </>
              );

              if (item.href) {
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={onNavigate}
                    className={baseClass}
                  >
                    {innerContent}
                  </Link>
                );
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.onClick?.();
                    onNavigate?.();
                  }}
                  className={baseClass}
                >
                  {innerContent}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Sidebar Footer: Account & Logout */}
      <div className="p-2.5 border-t border-border space-y-1 bg-muted/20">
        {(userName || userEmail) && (
          <div className="px-2.5 py-1 rounded-xl">
            {userName && (
              <p className="text-xs font-bold text-foreground truncate" title={userName}>{userName}</p>
            )}
            {userEmail && (
              <p className="text-[11px] text-muted-foreground truncate">{userEmail}</p>
            )}
          </div>
        )}
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            onNavigate?.();
            onLogout();
          }}
          className="w-full justify-start gap-2.5 h-9 px-3 rounded-xl text-xs font-bold text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span>Keluar</span>
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 overflow-x-hidden">
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col h-screen sticky top-0 border-r border-border bg-card z-30">
        {renderSidebarBody()}
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-[70] lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu Navigasi"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full border-r border-border shadow-2xl animate-in slide-in-from-left duration-200">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Tutup Menu"
              className="absolute top-3.5 right-3 p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted z-20"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarBody(() => setDrawerOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Bar */}
        <header className="sticky top-0 z-40 h-16 px-4 sm:px-6 lg:px-8 border-b border-border bg-card/95 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka Menu"
              className="lg:hidden rounded-xl border border-border shrink-0"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div className="min-w-0">
              <h2 className="font-heading font-bold text-sm sm:text-base text-foreground truncate">
                {activeTitle}
              </h2>
              {activeSubtitle && (
                <p className="text-[11px] text-muted-foreground truncate hidden sm:block">
                  {activeSubtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {topRightExtra}
            <ThemeToggle />
            <NotificationBell />
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-36 md:pb-28">
          {children}
        </main>
      </div>
    </div>
  );
}
