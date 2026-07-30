"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import type { CreateEmbedTokenResponse, VideoDetailResponse } from "@spectado/types";
import { ApiError, apiFetch } from "../../../lib/api";
import { canAdmin, canEdit, getUser } from "../../../lib/auth";
import { aspectRatioFromRenditions, buildEmbedSnippet } from "../../../lib/embed";
import AppShell from "../../../components/AppShell";
import HlsPlayer from "../../../components/HlsPlayer";

interface EmbedTokenRow {
  id: string;
  label: string | null;
  allowedDomains: string[];
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
}

const ACTIVE_STATUSES = new Set(["UPLOADING", "QUEUED", "PROCESSING"]);

function StatusBadge({ status }: { status: string }) {
  return <span className={`badge badge-${status.toLowerCase()}`}>{status}</span>;
}

export default function VideoDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const user = getUser();
  const videoId = params.id;

  const [video, setVideo] = useState<VideoDetailResponse | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);
  const [tokens, setTokens] = useState<EmbedTokenRow[]>([]);
  const [newToken, setNewToken] = useState<CreateEmbedTokenResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    const data = await apiFetch<VideoDetailResponse>(`/videos/${videoId}`);
    setVideo(data);
    setTitle(data.title);
    setDescription(data.description ?? "");
  }, [videoId]);

  const loadTokens = useCallback(async () => {
    if (!canAdmin(user)) return;
    const data = await apiFetch<EmbedTokenRow[]>(`/videos/${videoId}/embed-tokens`);
    setTokens(data);
  }, [videoId, user]);

  useEffect(() => {
    load();
    loadTokens();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  useEffect(() => {
    const active = video && ACTIVE_STATUSES.has(video.status);
    if (active && !pollRef.current) {
      pollRef.current = setInterval(load, 3000);
    } else if (!active && pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = null;
    };
  }, [video, load]);

  async function saveMeta() {
    setSavingMeta(true);
    setError(null);
    try {
      const updated = await apiFetch<VideoDetailResponse>(`/videos/${videoId}`, {
        method: "PATCH",
        body: JSON.stringify({ title, description: description || null }),
      });
      setVideo(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Save failed");
    } finally {
      setSavingMeta(false);
    }
  }

  async function handleDelete() {
    if (!confirm("Delete this video? This cannot be undone.")) return;
    await apiFetch(`/videos/${videoId}`, { method: "DELETE" });
    router.replace("/dashboard");
  }

  async function handleRetry() {
    const updated = await apiFetch<VideoDetailResponse>(`/videos/${videoId}/retry`, { method: "POST" });
    setVideo((prev) => (prev ? { ...prev, status: updated.status, failureReason: updated.failureReason } : prev));
  }

  async function createToken() {
    const token = await apiFetch<CreateEmbedTokenResponse>(`/videos/${videoId}/embed-tokens`, {
      method: "POST",
      body: JSON.stringify({ expiresInSeconds: 60 * 60 * 24 * 30, allowedDomains: [] }),
    });
    setNewToken(token);
    loadTokens();
  }

  async function revokeToken(tokenId: string) {
    await apiFetch(`/videos/${videoId}/embed-tokens/${tokenId}`, { method: "DELETE" });
    loadTokens();
  }

  if (!video) {
    return (
      <AppShell>
        <p className="muted">Loading...</p>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="row-between" style={{ marginBottom: 16 }}>
        <h1 style={{ margin: 0 }}>{video.title}</h1>
        <StatusBadge status={video.status} />
      </div>

      {video.status === "READY" && video.masterPlaylistUrl && (
        <div className="card" style={{ marginBottom: 20, padding: 0, overflow: "hidden" }}>
          <HlsPlayer src={video.masterPlaylistUrl} poster={video.thumbnailUrl} />
        </div>
      )}

      {video.status === "FAILED" && (
        <div className="card" style={{ marginBottom: 20 }}>
          <p className="error-text">Transcode failed: {video.failureReason ?? "unknown error"}</p>
          {canAdmin(user) && (
            <button className="btn" onClick={handleRetry}>
              Retry
            </button>
          )}
        </div>
      )}

      {ACTIVE_STATUSES.has(video.status) && (
        <div className="card" style={{ marginBottom: 20 }}>
          <p className="muted">Processing... this page refreshes automatically.</p>
        </div>
      )}

      <div className="card" style={{ marginBottom: 20 }}>
        <h3 style={{ marginTop: 0 }}>Details</h3>
        <div className="field">
          <label>Title</label>
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} disabled={!canEdit(user)} />
        </div>
        <div className="field">
          <label>Description</label>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} disabled={!canEdit(user)} />
        </div>
        {error && <div className="error-text">{error}</div>}
        {canEdit(user) && (
          <div className="row">
            <button className="btn" onClick={saveMeta} disabled={savingMeta}>
              {savingMeta ? "Saving..." : "Save changes"}
            </button>
            {canAdmin(user) && (
              <button className="btn btn-danger" onClick={handleDelete}>
                Delete video
              </button>
            )}
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <h3 style={{ marginTop: 0 }}>Renditions</h3>
        {video.renditions.length === 0 ? (
          <p className="muted">No renditions yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Quality</th>
                <th>Resolution</th>
                <th>Bitrate</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {video.renditions.map((r) => (
                <tr key={r.quality}>
                  <td>{r.quality}</td>
                  <td>
                    {r.width}×{r.height}
                  </td>
                  <td>{r.bitrateKbps} kbps</td>
                  <td>
                    <StatusBadge status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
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
              <code className="snippet">{buildEmbedSnippet(newToken.embedUrl, aspectRatioFromRenditions(video.renditions))}</code>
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
