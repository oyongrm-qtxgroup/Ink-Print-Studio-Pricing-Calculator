"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { Screen, Spinner } from "@/components/ui";
import type { DraftResponse } from "@/lib/ai/schema";
import { buildDraft, manualDraftWithPhotos } from "@/lib/ai/validate";
import { uploadPhoto } from "@/lib/data";
import { putDraft } from "@/lib/draft";
import { captureFrame, resizeFile } from "@/lib/image";
import { MAX_PHOTOS } from "@/lib/photos";
import { newKey } from "@/lib/recipe";

const NEXT_HINT = ["the cover", "one inside page", "the binding", "the back", "any extras", "the packaging"];

interface Shot {
  id: string;
  blob: Blob;
  url: string;
}

export default function PhotosPage() {
  return (
    <Screen>
      <Scan />
    </Screen>
  );
}

function Scan() {
  const { sb, userId, library, products } = useReady();
  const router = useRouter();
  const [productId] = useState(() => newKey());
  const [shots, setShots] = useState<Shot[]>([]);
  const [camera, setCamera] = useState<"starting" | "live" | "off">("starting");
  const [phase, setPhase] = useState<"shoot" | "uploading" | "reading">("shoot");
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const captureRef = useRef<HTMLInputElement>(null);
  const shotsRef = useRef<Shot[]>([]);
  shotsRef.current = shots;

  useEffect(() => {
    let cancelled = false;
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) return setCamera("off");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } },
          audio: false,
        });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCamera("live");
      } catch {
        setCamera("off");
      }
    }
    void start();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      shotsRef.current.forEach((s) => URL.revokeObjectURL(s.url));
    };
  }, []);

  const room = MAX_PHOTOS - shots.length;

  function addBlobs(blobs: Blob[]) {
    setShots((s) => [...s, ...blobs.slice(0, MAX_PHOTOS - s.length).map((blob) => ({ id: newKey(), blob, url: URL.createObjectURL(blob) }))]);
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    try {
      const picked = Array.from(files).slice(0, room);
      addBlobs(await Promise.all(picked.map(resizeFile)));
    } catch {
      setError("That photo could not be opened. Try another one.");
    }
  }

  async function shutter() {
    if (room <= 0) return;
    if (camera === "live" && videoRef.current && videoRef.current.videoWidth > 0) {
      try {
        addBlobs([await captureFrame(videoRef.current)]);
      } catch {
        setError("Could not take the photo. Try again.");
      }
    } else {
      captureRef.current?.click();
    }
  }

  async function done() {
    if (!shots.length || !userId) return;
    setError(null);
    setPhase("uploading");
    streamRef.current?.getTracks().forEach((t) => t.stop());
    const stamp = Date.now();
    const paths = shots.map((_, i) => `${userId}/${productId}/${stamp}-${i + 1}.jpg`);
    try {
      await Promise.all(shots.map((s, i) => uploadPhoto(sb, paths[i], s.blob)));
    } catch {
      setPhase("shoot");
      setError("The photos could not be uploaded. Check the connection and try again.");
      return;
    }

    setPhase("reading");
    const templates = products.filter((p) => p.is_template);
    let next;
    try {
      const res = await fetch("/api/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paths }),
      });
      const body = (await res.json()) as DraftResponse;
      next = body.ok
        ? buildDraft(body.draft, library, templates, productId, paths, body.dropped)
        : manualDraftWithPhotos(library, productId, paths, body.message);
    } catch {
      next = manualDraftWithPhotos(library, productId, paths, "The photos could not be read right now, so enter the parts by hand.");
    }
    putDraft({ ...next, meta: { ...next.meta, photosAdded: paths }, step: "product", touched: true });
    router.replace(`/edit/${productId}`);
  }

  if (phase !== "shoot") {
    return (
      <div className="cam" aria-busy="true">
        <div className="spacer" />
        <div className="working" role="status">
          <Spinner />
          <b>{phase === "uploading" ? "Saving your photos…" : "Reading your photos…"}</b>
          <span style={{ opacity: 0.8 }}>
            {phase === "reading" ? "The AI is listing the parts. This takes a few seconds." : `${shots.length} photo${shots.length === 1 ? "" : "s"}`}
          </span>
        </div>
        <div className="spacer" />
      </div>
    );
  }

  return (
    <div className="cam">
      <div className="cam-top">
        <button type="button" onClick={() => router.push("/new")}>
          Cancel
        </button>
        <span className="hint">
          {room > 0 ? `Photo ${shots.length + 1} of up to ${MAX_PHOTOS} · now ${NEXT_HINT[shots.length]}` : "That is 6 photos"}
        </span>
        <span style={{ width: 52 }} />
      </div>
      <div className="view">
        <i className="crop tl" />
        <i className="crop tr" />
        <i className="crop bl" />
        <i className="crop br" />
        <video ref={videoRef} playsInline muted aria-label="Camera" hidden={camera !== "live"} />
        {camera !== "live" && (
          <div className="idle">
            {camera === "starting" ? (
              <span role="img" aria-label="Starting camera">
                <Spinner />
              </span>
            ) : (
              <>
                <b>Tap the round button to take a photo</b>
                <span>or Upload to pick photos you already have. Any order works, and one photo is enough for a simple product.</span>
              </>
            )}
          </div>
        )}
      </div>
      <div className="tray" aria-label="Photos taken">
        {shots.map((s, i) => (
          <span className="t" key={s.id}>
            <img src={s.url} alt={`Photo ${i + 1}`} />
            <button
              type="button"
              className="x"
              aria-label={`Remove photo ${i + 1}`}
              onClick={() => {
                URL.revokeObjectURL(s.url);
                setShots((all) => all.filter((x) => x.id !== s.id));
              }}
            >
              ×
            </button>
            {i + 1}
          </span>
        ))}
        {room > 0 && (
          <span className="t">
            <i />
            Next
          </span>
        )}
      </div>
      {error && (
        <p role="alert" style={{ color: "var(--cam-fg)", textAlign: "center" }}>
          {error}
        </p>
      )}
      <div className="cam-bar">
        <button type="button" className="txt" onClick={() => uploadRef.current?.click()} disabled={room <= 0}>
          Upload
        </button>
        <button type="button" className="shutter" aria-label="Take photo" onClick={shutter} disabled={room <= 0} />
        <button type="button" className="txt done" onClick={done} disabled={!shots.length}>
          Done · {shots.length}
        </button>
      </div>
      <input
        ref={uploadRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        data-testid="upload-input"
        onChange={(e) => {
          void onFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={captureRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          void onFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
