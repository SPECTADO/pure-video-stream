export interface StoredUser {
  id: string;
  email: string;
  role: "OWNER" | "ADMIN" | "EDITOR" | "VIEWER";
  tenantId: string;
}

export function saveSession(token: string, user: StoredUser) {
  window.localStorage.setItem("spectado_token", token);
  window.localStorage.setItem("spectado_user", JSON.stringify(user));
}

export function getUser(): StoredUser | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem("spectado_user");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function isLoggedIn(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.localStorage.getItem("spectado_token"));
}

export function clearSession() {
  window.localStorage.removeItem("spectado_token");
  window.localStorage.removeItem("spectado_user");
}

export function canEdit(user: StoredUser | null): boolean {
  return user?.role === "EDITOR" || user?.role === "ADMIN" || user?.role === "OWNER";
}

export function canAdmin(user: StoredUser | null): boolean {
  return user?.role === "ADMIN" || user?.role === "OWNER";
}
