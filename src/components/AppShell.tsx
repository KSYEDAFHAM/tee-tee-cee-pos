"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FileText,
  Home,
  LogOut,
  Package,
  PlusCircle,
  BarChart3,
  Settings,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", shortLabel: "Home", icon: Home },
  { href: "/invoices/new", label: "New Invoice", shortLabel: "Bill", icon: PlusCircle },
  { href: "/invoices", label: "Invoices", shortLabel: "Bills", icon: FileText },
  { href: "/customers", label: "Customers / Khata", shortLabel: "Khata", icon: Users },
  { href: "/products", label: "Products", shortLabel: "Items", icon: Package },
  { href: "/reports", label: "Sales Report (CA)", shortLabel: "Reports", icon: BarChart3 },
  { href: "/settings", label: "Settings", shortLabel: "Settings", icon: Settings },
];

export function AppShell({
  children,
  userEmail,
  userRole,
}: {
  children: React.ReactNode;
  userEmail?: string | null;
  userRole?: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/invoices") {
      return pathname === "/invoices" || (pathname.startsWith("/invoices/") && pathname !== "/invoices/new");
    }
    return pathname.startsWith(href);
  };

  return (
    <div className="min-h-screen bg-slate-100 md:flex print:block print:bg-white">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden md:flex md:w-64 md:shrink-0 md:flex-col md:border-r md:border-slate-200 md:bg-white">
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="Tee Tee Cee"
            className="h-10 w-10 rounded-lg object-contain bg-[#27247b] p-0.5"
          />
          <div className="min-w-0">
            <div className="truncate text-sm font-extrabold text-[#d9251d]">
              TEE TEE CEE
            </div>
            <div className="truncate text-[11px] font-semibold text-slate-500">
              Pavings &amp; Hollow Bricks
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#27247b] text-white shadow-sm"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3">
          {userEmail && (
            <div className="mb-2 rounded-lg bg-slate-50 px-3 py-2">
              <div className="truncate text-xs font-medium text-slate-700">
                {userEmail}
              </div>
              <div className="text-[11px] uppercase tracking-wide text-slate-500">
                {userRole || "staff"}
              </div>
            </div>
          )}
          <button
            onClick={handleSignOut}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="no-print sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5 md:hidden">
          <Link href="/" className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="Tee Tee Cee"
              className="h-8 w-8 rounded-md object-contain bg-[#27247b] p-0.5"
            />
            <span className="text-sm font-extrabold text-[#d9251d]">
              TEE TEE CEE POS
            </span>
          </Link>
          <button
            onClick={handleSignOut}
            aria-label="Sign Out"
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </header>

        <main className="print-reset flex-1 p-4 pb-24 md:p-6 md:pb-8">
          <div className="print-reset mx-auto max-w-6xl">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="no-print fixed bottom-0 left-0 right-0 z-20 grid grid-cols-5 border-t border-slate-200 bg-white md:hidden">
        {[
          NAV_ITEMS[0],
          NAV_ITEMS[1],
          NAV_ITEMS[2],
          NAV_ITEMS[3],
          NAV_ITEMS[5],
        ].map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 py-2 text-[10px] font-semibold ${
                active ? "text-[#27247b]" : "text-slate-500"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
