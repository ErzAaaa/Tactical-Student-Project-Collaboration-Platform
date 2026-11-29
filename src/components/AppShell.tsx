"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Compass,
  FileCheck2,
  FolderPlus,
  Github,
  LogOut,
  RotateCcw,
  Trash2,
  Users,
} from "lucide-react";
import { dataClient } from "@/lib/data";
import { signInWithGitHub, signOut } from "@/lib/auth-actions";
import { useDemo } from "./DemoContext";
import { Dialog } from "./ui/Dialog";
import { useToast } from "./ui/Toast";
import { Button, cn } from "./ui/primitives";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { currentUser, demoUsers, loadingUser, switchUser, resetDemo } =
    useDemo();
  const { showToast } = useToast();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const isMock = dataClient.mode === "mock";

  const handleReset = async () => {
    await resetDemo();
    showToast("Demo data reset to initial seed.", "info");
  };

  const handleSignIn = async () => {
    try {
      await signInWithGitHub();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to start GitHub sign-in.",
        "error"
      );
    }
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      const response = await fetch("/api/me", { method: "DELETE" });
      const result = (await response.json().catch(() => ({}))) as {
        data?: { message?: string };
        error?: string;
      };

      if (!response.ok) {
        throw new Error(result.error || `Account deletion failed (${response.status}).`);
      }

      showToast(
        result.data?.message || "Akun berhasil dihapus secara permanen",
        "success"
      );
      window.setTimeout(() => {
        window.location.href = "/";
      }, 1000);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menghapus akun.",
        "error"
      );
      setDeletingAccount(false);
    }
  };

  const navItems = [
    { href: "/projects", label: "Projects", icon: Compass },
    { href: "/projects/new", label: "Post project", icon: FolderPlus },
    { href: "/my-applications", label: "My applications", icon: FileCheck2 },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Permanent Honesty Ribbon (PRD Section 7) */}
      <div className="bg-slate-900 px-4 py-1.5 text-center text-xs font-medium text-slate-100">
        <span className="inline-flex items-center gap-2">
          <span
            className={cn(
              "inline-block h-2 w-2 rounded-full",
              isMock ? "bg-amber-400" : "bg-emerald-400"
            )}
          />
          {isMock
            ? "Demo build · synthetic data · Reliability scores & auto-close timers are simulated"
            : "Live backend · Supabase + GitHub OAuth"}
        </span>
      </div>

      {/* Main Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-6">
            <Link
              href="/projects"
              className="flex items-center gap-2 text-base font-bold tracking-tight text-slate-900"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-700 text-sm font-bold text-white">
                T
              </span>
              <span>TeamForge</span>
            </Link>

            <nav className="flex items-center gap-1" aria-label="Main navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/projects"
                    ? pathname === "/projects" ||
                      (pathname.startsWith("/projects/") &&
                        pathname !== "/projects/new")
                    : pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-blue-50 text-blue-800"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Auth / Demo User Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            {isMock ? (
              <>
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  Demo mode
                </span>

                {demoUsers.length > 0 && currentUser ? (
                  <>
                    <label className="sr-only" htmlFor="demo-user-select">
                      Switch demo account
                    </label>
                    <select
                      id="demo-user-select"
                      value={currentUser.id}
                      onChange={(e) => void switchUser(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                      aria-label="Switch demo account"
                    >
                      {demoUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.demoRoleLabel}
                        </option>
                      ))}
                    </select>
                  </>
                ) : null}

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleReset()}
                  title="Reset localStorage to initial demo seed"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Reset demo data</span>
                </Button>
              </>
            ) : loadingUser ? (
              <span className="text-xs text-slate-500">Checking session...</span>
            ) : currentUser ? (
              <>
                <span className="text-xs font-medium text-slate-700">
                  {currentUser.name}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void signOut()}
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign out
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setDeleteDialogOpen(true)}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Hapus Akun
                </Button>
              </>
            ) : (
              <Button size="sm" onClick={() => void handleSignIn()}>
                <Github className="h-3.5 w-3.5" aria-hidden="true" />
                Sign in with GitHub
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
        {children}
      </main>
      <Dialog
        open={deleteDialogOpen}
        onClose={() => {
          if (!deletingAccount) setDeleteDialogOpen(false);
        }}
        title="Danger Zone / Hapus Akun"
        description="Penghapusan ini bersifat permanen dan tidak dapat dibatalkan."
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            Profil, proyek yang Anda buat, dan seluruh riwayat lamaran Anda
            akan dihapus secara permanen.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDeleteDialogOpen(false)}
              disabled={deletingAccount}
            >
              Batal
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => void handleDeleteAccount()}
              disabled={deletingAccount}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {deletingAccount ? "Menghapus akun..." : "Hapus Akun"}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
