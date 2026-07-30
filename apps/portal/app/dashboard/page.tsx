"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { CreateVideoResponse, VideoDetailResponse } from "@spectado/types";
import { ApiError, apiFetch, uploadToPresignedUrl } from "../../lib/api";
import { canEdit, getUser } from "../../lib/auth";
import AppShell from "../../components/AppShell";

const ACTIVE_STATUSES = new Set(["UPLOADING", "QUEUED", "PROCESSING"]);

function StatusBadge({ status }: { status: string }) {
  return <span className={`badge badge-${status.toLowerCase()}`}>{status}</span>;
}

function UploadForm({ onDone }: { onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [stage, setStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  async function handleUpload() {
    if (!file || !title.trim()) return;
    setError(null);
    try {
      setStage("Requesting upload URL...");
      const created = await apiFetch<CreateVideoResponse>("/videos", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          fileName: file.name,
          fileSizeBytes: file.size,
          contentType: file.type || "application/octet-stream",
        }),
      });

      setStage("Uploading...");
      setProgress(0);
      await uploadToPresignedUrl(created.upload.url, file, setProgress);

      setStage("Finalizing...");
      await apiFetch(`/videos/${created.videoId}/complete-upload`, { method: "POST" });

      setStage(null);
      setProgress(null);
      setTitle("");
      setFile(null);
      setOpen(false);
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Upload failed");
      setStage(null);
      setProgress(null);
    }
  }

  if (!open) {
    return (
      <button className="btn" onClick={() => setOpen(true)}>
        Upload video
      </button>
    );
  }

  return (
    <div className="card" style={{ maxWidth: 480 }}>
      <div className="stack">
        <div className="field">
          <label>Title</label>
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Video title" />
        </div>
        <div className="field">
          <label>File</label>
          <input type="file" accept="video/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
        {stage && (
          <div>
            <div className="muted" style={{ marginBottom: 4 }}>
              {stage}
              {progress !== null ? ` (${progress}%)` : ""}
            </div>
            {progress !== null && (
              <div className="progress-bar">
                <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
              </div>
            )}
          </div>
        )}
        {error && <div className="error-text">{error}</div>}
        <div className="row">
          <button className="btn" onClick={handleUpload} disabled={!file || !title.trim() || stage !== null}>
            {stage ? "Uploading..." : "Start upload"}
          </button>
          <button className="btn btn-secondary" onClick={() => setOpen(false)} disabled={stage !== null}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [videos, setVideos] = useState<VideoDetailResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const user = getUser();

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<VideoDetailResponse[]>("/videos");
      setVideos(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const hasActive = videos.some((v) => ACTIVE_STATUSES.has(v.status));
    if (hasActive && !pollRef.current) {
      pollRef.current = setInterval(load, 3000);
    } else if (!hasActive && pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = null;
    };
  }, [videos, load]);

  return (
    <AppShell>
      <div className="row-between" style={{ marginBottom: 20 }}>
        <h1 style={{ margin: 0 }}>Videos</h1>
        {canEdit(user) && <UploadForm onDone={load} />}
      </div>

      {loading ? (
        <p className="muted">Loading...</p>
      ) : videos.length === 0 ? (
        <p className="muted">No videos yet.</p>
      ) : (
        <div className="video-grid">
          {videos.map((v) => (
            <Link key={v.id} href={`/videos/${v.id}`} className="video-card">
              <div className="video-thumb">
                {v.thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.thumbnailUrl} alt="" />
                ) : (
                  <span>No thumbnail</span>
                )}
              </div>
              <div className="video-card-body">
                <div className="video-card-title">{v.title}</div>
                <StatusBadge status={v.status} />
              </div>
            </Link>
          ))}
        </div>
      )}
    </AppShell>
  );
}
