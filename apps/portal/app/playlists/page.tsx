"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ApiError, apiFetch } from "../../lib/api";
import { canEdit, getUser } from "../../lib/auth";
import AppShell from "../../components/AppShell";

interface PlaylistRow {
  id: string;
  title: string;
  description: string | null;
  _count: { videos: number };
}

export default function PlaylistsPage() {
  const user = getUser();
  const [playlists, setPlaylists] = useState<PlaylistRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await apiFetch<PlaylistRow[]>("/playlists");
    setPlaylists(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate() {
    if (!title.trim()) return;
    setCreating(true);
    setError(null);
    try {
      await apiFetch("/playlists", { method: "POST", body: JSON.stringify({ title: title.trim() }) });
      setTitle("");
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create playlist");
    } finally {
      setCreating(false);
    }
  }

  return (
    <AppShell>
      <h1 style={{ marginTop: 0 }}>Playlists</h1>

      {canEdit(user) && (
        <div className="card" style={{ maxWidth: 480, marginBottom: 24 }}>
          <div className="row">
            <input type="text" placeholder="New playlist title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <button className="btn" onClick={handleCreate} disabled={creating || !title.trim()}>
              Create
            </button>
          </div>
          {error && <div className="error-text">{error}</div>}
        </div>
      )}

      {loading ? (
        <p className="muted">Loading...</p>
      ) : playlists.length === 0 ? (
        <p className="muted">No playlists yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Title</th>
              <th># Videos</th>
            </tr>
          </thead>
          <tbody>
            {playlists.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link href={`/playlists/${p.id}`}>{p.title}</Link>
                </td>
                <td>{p._count.videos}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </AppShell>
  );
}
