
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, LogIn, UserRound, LogOut } from "lucide-react";

type AuthUser = {
  id: string;
  email: string;
  role: "customer" | "admin";
};

export function HeaderAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checked, setChecked] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  useEffect(() => {
    let active = true;

    async function checkSession() {
      try {
        const response = await fetch("/api/auth/me", {
          credentials: "same-origin",
          cache: "no-store",
        });

        if (!response.ok) return;

        const data = await response.json();

        if (active) {
          setUser(data.authenticated ? data.user : null);
        }
      } catch (error) {
        console.error("Không thể kiểm tra đăng nhập:", error);
      } finally {
        if (active) setChecked(true);
      }
    }

    checkSession();

    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    if (loading) return;

    setLoading(true);

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });

      if (!response.ok) {
        throw new Error("Đăng xuất thất bại.");
      }

      setUser(null);
      router.replace("/dang-nhap");
      router.refresh();
    } catch (error) {
      console.error("Logout error:", error);
      window.alert("Không thể đăng xuất. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }

  if (!checked) {
    return <div className="h-9 w-24" aria-hidden="true" />;
  }

  if (!user) {
    return (
      <div className="flex items-center gap-3">
        <Link
          href="/dang-nhap"
          className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium transition hover:bg-secondary"
        >
          <LogIn size={17} className="text-primary" />
          Đăng nhập
        </Link>

        
      </div>
    );
  }

  return (
    <div className="flex shrink-0 items-center gap-1 sm:gap-2 xl:gap-3">
      <Link
        href={user.role === "admin" ? "/admin" : "/tai-khoan"}
        className="flex shrink-0 items-center gap-0.5 rounded-xl p-1.5 transition hover:bg-secondary xl:max-w-48 xl:gap-2 xl:px-2.5 xl:py-2"
        title={user.email}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-primary xl:size-9"><UserRound size={17} /></span>

        <span className="hidden min-w-0 xl:block">
          <span className="block text-[13px] font-semibold leading-5">
            {user.role === "admin" ? "Quản trị viên" : "Tài khoản"}
          </span>
          <span className="block truncate text-[11px] text-muted-foreground">
            {user.email}
          </span>
        </span>
      </Link>
        {user.role === "customer" && <Link href="/wishlist" className="inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm text-muted-foreground transition hover:bg-secondary hover:text-foreground" aria-label="Danh sách yêu thích"><Heart size={17} /> <span className="hidden xl:inline">Yêu thích</span></Link>}

      <button
        type="button"
        onClick={handleLogout}
        disabled={loading}
        aria-label={loading ? "Đang đăng xuất" : "Đăng xuất"}
        title={loading ? "Đang đăng xuất" : "Đăng xuất"}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-red-200/80 bg-background px-0 text-xs font-semibold text-red-600 transition hover:border-red-300 hover:bg-red-50 disabled:opacity-60 xl:h-10 xl:w-auto xl:gap-2 xl:px-3 xl:text-sm"
      >
        <LogOut size={16} />
        <span className="hidden xl:inline">{loading ? "Đang thoát..." : "Đăng xuất"}</span>
      </button>
    </div>
  );
}
