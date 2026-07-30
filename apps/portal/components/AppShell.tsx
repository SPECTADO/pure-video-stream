"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { clearSession, getUser, isLoggedIn, type StoredUser } from "../lib/auth";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<StoredUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!isLoggedIn()) {
      router.replace("/login");
      return;
    }
    setUser(getUser());
    setReady(true);
  }, [router]);

  if (!ready) return null;

  function logout() {
    clearSession();
    router.replace("/login");
  }

  return (
    <>
      <div className="navbar">
        <div className="row">
          <span className="brand">Spectado</span>
          <nav>
            <Link href="/dashboard">Videos</Link>
            <Link href="/playlists">Playlists</Link>
          </nav>
        </div>
        <div className="row">
          <span className="muted">{user?.email}</span>
          <button className="btn btn-secondary btn-sm" onClick={logout}>
            Log out
          </button>
        </div>
      </div>
      <div className="container">{children}</div>
    </>
  );
}
