"use client";

import { FormEvent, useState } from "react";

type UploadKind = "original" | "preview";

export default function DeliveryUploadForm({ projectId }: { projectId: string }) {
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewFile, setPreviewFile] = useState<File | null>(null);
  const [days, setDays] = useState("30");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function uploadOne(selectedFile: File, kind: UploadKind) {
    const init = await fetch(`/api/admin/projects/${projectId}/deliveries/upload-url`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        fileName: selectedFile.name,
        contentType: selectedFile.type,
        size: selectedFile.size,
        kind,
      }),
    });
    const signed = await init.json();
    if (!init.ok) throw new Error(signed.error || `Could not prepare ${kind} upload.`);

    const uploaded = await fetch(signed.uploadUrl, {
      method: "PUT",
      headers: signed.headers,
      body: selectedFile,
    });
    if (!uploaded.ok) throw new Error(`The ${kind} upload failed. Check R2 CORS and try again.`);
    return { objectKey: signed.objectKey, contentType: selectedFile.type };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !previewFile) return;

    setBusy(true);
    setMessage("");
    try {
      const original = await uploadOne(file, "original");
      const preview = await uploadOne(previewFile, "preview");

      const saved = await fetch(`/api/admin/projects/${projectId}/deliveries`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title,
          objectKey: original.objectKey,
          previewObjectKey: preview.objectKey,
          contentType: original.contentType,
          previewContentType: preview.contentType,
          fileSizeBytes: file.size,
          expiryDays: Number(days),
        }),
      });
      const data = await saved.json();
      if (!saved.ok) throw new Error(data.error || "Uploads completed but delivery could not be registered.");

      setMessage("Private delivery registered. Clients can view the preview; the original stays locked until the invoice balance is fully paid.");
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ display: "grid", gap: 10, padding: 16, border: "1px solid var(--line)", borderRadius: 12 }}>
      <h3 style={{ margin: 0 }}>Upload final delivery</h3>
      <label className="form-label">
        Gallery / file title
        <input className="field" required value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <label className="form-label">
        Full-resolution original (max 500 MB)
        <input
          className="field"
          type="file"
          required
          accept="image/jpeg,image/png,image/webp,image/heic,video/mp4,video/quicktime,application/pdf"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </label>
      <label className="form-label">
        Client preview (watermarked / reduced resolution, max 50 MB)
        <input
          className="field"
          type="file"
          required
          accept="image/jpeg,image/png,image/webp,image/heic,video/mp4,video/quicktime"
          onChange={(event) => setPreviewFile(event.target.files?.[0] ?? null)}
        />
      </label>
      <label className="form-label">
        Private gallery expiry (days)
        <input className="field" type="number" min="1" max="365" value={days} onChange={(event) => setDays(event.target.value)} />
      </label>
      <button className="primary" disabled={busy || !file || !previewFile}>{busy ? "Uploading…" : "Upload securely"}</button>
      {message && <p role="status" style={{ fontSize: 12, color: "var(--gold)" }}>{message}</p>}
    </form>
  );
}
