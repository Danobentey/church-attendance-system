"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/app/lib/supabase/client";

export default function LogoutButton({ dark = false }: { dark?: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function logout() {
    setLoading(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.replace("/login");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={logout}
      disabled={loading}
      className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium disabled:opacity-60 ${dark ? "text-slate-200 hover:bg-white/10 focus-visible:outline-white" : "text-zinc-700 hover:bg-zinc-100"}`}
    >
      <LogOut size={17} aria-hidden="true" />{loading ? "Signing out…" : "Sign out"}
    </button>
  );
}
