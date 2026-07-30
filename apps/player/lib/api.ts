const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://api.localhost:8080";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function fetchManifest<T>(token: string): Promise<T> {
  const res = await fetch(`${API_URL}/embed/manifest?token=${encodeURIComponent(token)}`, { cache: "no-store" });
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = await res.json();
      message = body.message ?? message;
    } catch {
      // no JSON body
    }
    throw new ApiError(res.status, typeof message === "string" ? message : JSON.stringify(message));
  }
  return res.json() as Promise<T>;
}
