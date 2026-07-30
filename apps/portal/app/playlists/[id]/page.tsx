"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import type { CreateEmbedTokenResponse, VideoDetailResponse } from "@spectado/types";
import { ApiError, apiFetch } from "../../../lib/api";
import { canAdmin, canEdit, getUser } from "../../../lib/auth";
import { buildEmbedSnippet } from "../../../lib/embed";
import AppShell from "../../../components/AppShell";

interface PlaylistVideoEntry {
  position: number;
  video: { id: string; title: string; status: string; durationSeconds: number | null };
}

interface PlaylistDetail {
  id: string;
  title: string;
  description: string | null;
  videos: PlaylistVideoEntry[];
}

interface EmbedTokenRow {
  id: string;
  label: string | null;
  expiresAt: string;
  revokedAt: string | null;
}

export default function PlaylistDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const user = getUser();
  const playlistId = params.id;

  const [playlist, setPlaylist] = useState<PlaylistDetail | null>(null);
  const [allVideos, setAllVideos] = useState<VideoDetailResponse[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState("");
  const [tokens, setTokens] = useState<EmbedTokenRow[]>([]);
  const [newToken, setNewToken] = useState<CreateEmbedTokenResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await apiFetch<PlaylistDetail>(`/playlists/${playlistId}`);
    setPlaylist(data);
  }, [playlistId]);

  const loadTokens = useCallback(async () => {
    if (!canAdmin(user)) return;
    const data = await apiFetch<EmbedTokenRow[]>(`/playlists/${playlistId}/embed-tokens`);
    setTokens(data);
  }, [playlistId, user]);

  useEffect(() => {
    load();
    loadTokens();
    apiFetch<VideoDetailResponse[]>("/videos?status=READY").then(setAllVideos).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playlistId]);

  async function addVideo() {
    if (!selectedVideoId) return;
    setError(null);
    try {
      await apiFetch(`/playlists/${playlistId}/videos`, { method: "POST", body: JSON.stringify({ videoId: selectedVideoId }) });
      setSelectedVideoId("");
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to add video");
    }
  }

  async function removeVideo(videoId: string) {
    await apiFetch(`/playlists/${playlistId}/videos/${videoId}`, { method: "DELETE" });
    load();
  }

  async function move(index: number, direction: -1 | 1) {
    if (!playlist) return;
    const ids = playlist.videos.map((e) => e.video.id);
    const target = index + direction;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    await apiFetch(`/playlists/${playlistId}/videos/reorder`, {
      method: "PATCH",
      body: JSON.stringify({ orderedVideoIds: ids }),
    });
    load();
  }

  async function handleDeletePlaylist() {
    if (!confirm("Delete this playlist? Videos themselves are not deleted.")) return;
    await apiFetch(`/playlists/${playlistId}`, { method: "DELETE" });
    router.replace("/playlists");
  }

  async function createToken() {
    const token = await apiFetch<CreateEmbedTokenResponse>(`/playlists/${playlistId}/embed-tokens`, {
      method: "POST",
      body: JSON.stringify({ expiresInSeconds: 60 * 60 * 24 * 30, allowedDomains: [] }),
    });
    setNewToken(token);
    loadTokens();
  }

  async function revokeToken(tokenId: string) {
    await apiFetch(`/playlists/${playlistId}/embed-tokens/${tokenId}`, { method: "DELETE" });
    loadTokens();
  }

  if (!playlist) {
    return (
      <AppShell>
        <p className="muted">Loading...</p>
      </AppShell>
    );
  }

  const playlistVideoIds = new Set(playlist.videos.map((e) => e.video.id));
  const availableVideos = allVideos.filter((v) => !playlistVideoIds.has(v.id));

  return (
    <AppShell>
      <div className="row-between" style={{ marginBottom: 16 }}>
        <h1 style={{ margin: 0 }}>{playlist.title}</h1>
        {canAdmin(user) && (
          <button className="btn btn-danger" onClick={handleDeletePlaylist}>
            Delete playlist
          </button>
        )}
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <h3 style={{ marginTop: 0 }}>Videos</h3>
        {playlist.videos.length === 0 ? (
          <p className="muted">No videos in this playlist yet.</p>
        ) : (
          <table style={{ marginBottom: canEdit(user) ? 16 : 0 }}>
            <thead>
              <tr>
                <th>#</th>
                <th>Title</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {playlist.videos.map((entry, index) => (
                <tr key={entry.video.id}>
                  <td>{index + 1}</td>
                  <td>{entry.video.title}</td>
                  <td>
                    <span className={`badge badge-${entry.video.status.toLowerCase()}`}>{entry.video.status}</span>
                  </td>
                  <td>
                    {canEdit(user) && (
                      <div className="row">
                        <button className="btn btn-secondary btn-sm" onClick={() => move(index, -1)} disabled={index === 0}>
                          ↑
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => move(index, 1)}
                          disabled={index === playlist.videos.length - 1}
                        >
                          ↓
                        </button>
                        <button className="btn btn-danger btn-sm" onClick={() => removeVideo(entry.video.id)}>
                          Remove
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {canEdit(user) && (
          <div className="row">
            <select value={selectedVideoId} onChange={(e) => setSelectedVideoId(e.target.value)} style={{ flex: 1, padding: 8 }}>
              <option value="">Select a ready video to add...</option>
              {availableVideos.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
            </select>
            <button className="btn" onClick={addVideo} disabled={!selectedVideoId}>
              Add
            </button>
          </div>
        )}
        {error && <div className="error-text">{error}</div>}
      </div>

      {canAdmin(user) && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Embed links</h3>
          <button className="btn" onClick={createToken} style={{ marginBottom: 12 }}>
            Generate embed link
          </button>

          {newToken && (
            <div style={{ marginBottom: 16 }}>
              <p className="muted" style={{ marginBottom: 4 }}>
                Copy this now — the full link won&apos;t be shown again.
              </p>
              <code className="snippet">{buildEmbedSnippet(newToken.embedUrl, "16/9")}</code>
            </div>
          )}

          <table>
            <thead>
              <tr>
                <th>Label</th>
                <th>Expires</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {tokens.map((t) => (
                <tr key={t.id}>
                  <td>{t.label ?? "—"}</td>
                  <td>{new Date(t.expiresAt).toLocaleString()}</td>
                  <td>{t.revokedAt ? "Revoked" : new Date(t.expiresAt) < new Date() ? "Expired" : "Active"}</td>
                  <td>
                    {!t.revokedAt && (
                      <button className="btn btn-danger btn-sm" onClick={() => revokeToken(t.id)}>
                        Revoke
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}
