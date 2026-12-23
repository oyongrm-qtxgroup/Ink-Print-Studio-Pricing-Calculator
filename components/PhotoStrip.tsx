"use client";
import "./PhotoStrip.css";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { removePhotoFiles, signedPhotoUrls, uploadPhoto } from "@/lib/data";
import { resizeFile } from "@/lib/image";
import { makeCover, MAX_PHOTOS, newPhotoPath, PhotosChangedError, removePhoto, replacePhoto } from "@/lib/photos";
import { useReady } from "./AppProvider";
import { Icon } from "./icons";
import { ErrorText, Sheet } from "./ui";

/** One photo large, or where a new photo comes from (for an existing one: its replacement). */
type Open = { show: "photo"; path: string } | { show: "source"; replace: string | null };

/** What a failed change needs to run again, from the strip that is on screen by then. */
interface Strip {
  upload: (files: File[], replace: string | null) => Promise<void>;
  keep: (next: string[], undoTo: string[], done?: string) => Promise<void>;
}

/**
 * Whether a product's photos are being changed, and what went wrong. Kept here
 * and not in the strip, because an upload goes on when she leaves, and she can
 * be back before it ends.
 */
interface Work {
  busy: boolean;
  failed: { text: string; again?: (strip: Strip) => Promise<void> } | null;
}
const IDLE: Work = { busy: false, failed: null };
const works = new Map<string, Work>();
const watchers = new Set<() => void>();
const workOn = (productId: string) => works.get(productId) ?? IDLE;

function setWork(productId: string, change: Partial<Work>) {
  works.set(productId, { ...workOn(productId), ...change });
  watchers.forEach((tell) => tell());
}

function watch(tell: () => void) {
  watchers.add(tell);
  return () => void watchers.delete(tell);
}

/**
 * A product's photos, to add, replace, delete and put first. The owner keeps
 * the list: onChange gets the new one and the one Undo goes back to, and
 * rejects when it could not be saved. One change at a time.
 */
export function PhotoStrip({
  productId,
  photos,
  onChange,
  onAdded,
  onBusy,
  say,
}: {
  productId: string;
  photos: string[];
  onChange: (next: string[], undoTo: string[]) => void | Promise<void>;
  /** A new file is in storage, about to be part of the next onChange. */
  onAdded: (path: string) => void;
  /** While photos are uploaded or saved: leaving with an older list would lose them. */
  onBusy?: (busy: boolean) => void;
  /** From useToast. */
  say: (text: string, undo?: () => void) => void;
}) {
  const { sb, userId } = useReady();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<Open | null>(null);
  const { busy, failed } = useSyncExternalStore(
    watch,
    () => workOn(productId),
    () => IDLE,
  );
  const root = useRef<HTMLDivElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  // Undo and Try again are tapped later, when the owner may have a newer onChange.
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });

  // Also when it opens busy, from an upload she started before she left.
  useEffect(() => {
    onBusy?.(busy);
  }, [busy]);
  // What she saw go wrong is not shown again the next time.
  useEffect(() => () => setWork(productId, { failed: null }), [productId]);

  useEffect(() => {
    // Only the links it does not have yet, so the photos already shown stay as they are.
    const missing = photos.filter((p) => !urls[p]);
    if (missing.length) void signedPhotoUrls(sb, missing).then((more) => setUrls((u) => ({ ...u, ...more })));
    // urls is left out: a link that failed is asked for again with the next change, not in a loop.
  }, [sb, photos]);

  async function run(work: () => Promise<void>) {
    if (workOn(productId).busy) return;
    setWork(productId, { busy: true, failed: null });
    try {
      await work();
    } finally {
      setWork(productId, { busy: false });
      // The effect above does not run once this strip is gone.
      onBusy?.(false);
    }
  }

  function fail(text: string, again?: (strip: Strip) => Promise<void>) {
    setWork(productId, { failed: { text, again } });
    // She moved on while it was busy: said now if she is still near, and shown when these photos are.
    // The editor keeps the strip on its other steps, but hidden.
    if (!root.current?.offsetParent) say(text);
  }

  /** Hands the new list to the owner, then says what happened. Without done, it is the Undo of a change. */
  async function keep(next: string[], undoTo: string[], done?: string) {
    try {
      await latest.current(next, undoTo);
    } catch (e) {
      if (e instanceof PhotosChangedError) return fail(e.message);
      const why = e instanceof Error ? e.message : "Try again.";
      fail(`${done ? "Your photos were not changed." : "Undo did not work."} ${why}`, (strip) => strip.keep(next, undoTo, done));
      return;
    }
    if (done) offerUndo(done, next, undoTo);
    else say("Undone. Your photos are as they were.");
  }

  function offerUndo(text: string, next: string[], undoTo: string[]) {
    // Tapped while another change is on its way: the offer stays, instead of the tap being lost.
    say(text, () => (workOn(productId).busy ? offerUndo(text, next, undoTo) : void run(() => keep(undoTo, next))));
  }

  const change = (next: string[], done: string) => {
    setOpen(null);
    void run(() => keep(next, photos, done));
  };

  /** Adds the files, or puts the first one in the place of a photo. All of them or none. */
  async function upload(files: File[], replace: string | null) {
    const room = MAX_PHOTOS - photos.length;
    // The list can change while she is in the camera or gallery, when it was changed on another device.
    if (replace && !photos.includes(replace)) return fail("That photo is not on this product any more, so nothing was replaced.");
    if (!replace && room <= 0) return fail(`This product already has ${MAX_PHOTOS} photos, so nothing was added.`);
    const picked = files.slice(0, replace ? 1 : room);
    const it = picked.length === 1 ? "The photo" : "The photos";
    let blobs: Blob[];
    try {
      blobs = await Promise.all(picked.map(resizeFile));
    } catch {
      fail("That photo could not be opened. Try another one.");
      return;
    }
    const paths = blobs.map(() => newPhotoPath(userId!, productId));
    const sent = await Promise.allSettled(blobs.map((b, i) => uploadPhoto(sb, paths[i], b)));
    if (sent.some((r) => r.status === "rejected")) {
      // All of them: a file can be in storage although its answer never came.
      void removePhotoFiles(sb, paths);
      fail(`${it} could not be uploaded, so nothing was changed. Check the connection.`, (strip) => strip.upload(files, replace));
      return;
    }
    paths.forEach(onAdded);
    if (replace) return keep(replacePhoto(photos, photos.indexOf(replace), paths[0]), photos, "Photo replaced.");
    const left = files.length - picked.length;
    const added = paths.length === 1 ? "Photo added." : `${paths.length} photos added.`;
    await keep([...photos, ...paths], photos, left > 0 ? `${added} ${left} left out: a product has up to ${MAX_PHOTOS}.` : added);
  }

  function onPicked(e: React.ChangeEvent<HTMLInputElement>, replace: string | null) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setOpen(null);
    void run(() => upload(files, replace));
  }

  const nameOf = (i: number) => `Photo ${i + 1} of ${photos.length}${i === 0 ? ", cover" : ""}`;
  // A photo that is no longer on the product cannot be shown.
  const at = open?.show === "photo" ? photos.indexOf(open.path) : -1;
  const lost = (path: string) => setUrls(({ [path]: _gone, ...rest }) => rest);

  // By place, not by path: after a change the focus is on what is in that place now.
  const tiles = photos.map((path, i) => (
    <button key={i} type="button" className="photo-tile" aria-label={nameOf(i)} aria-disabled={busy} onClick={() => !busy && setOpen({ show: "photo", path })}>
      {urls[path] ? <img src={urls[path]} alt="" onError={() => lost(path)} /> : <Icon name="camera" />}
      {i === 0 && <b>Cover</b>}
    </button>
  ));
  if (photos.length < MAX_PHOTOS) {
    tiles.push(
      <button key={photos.length} type="button" className="photo-tile add" aria-disabled={busy} onClick={() => !busy && setOpen({ show: "source", replace: null })}>
        <Icon name="plus" />
        Add photo
      </button>,
    );
  }

  return (
    <div className="stack" ref={root}>
      <div className="photo-strip" role="group" aria-label="Photos">
        <div className="photos-strip" aria-busy={busy}>
          {tiles}
        </div>
        <div className="photo-busy" role="status">
          {busy && <span>Saving your photos…</span>}
        </div>
      </div>
      {failed && (
        <div>
          <ErrorText>{failed.text}</ErrorText>
          {failed.again && (
            <button type="button" className="link-btn" onClick={() => void run(() => failed.again!({ upload, keep }))}>
              Try again
            </button>
          )}
        </div>
      )}

      {open?.show === "photo" && at >= 0 && (
        <Sheet
          title={nameOf(at)}
          onClose={() => setOpen(null)}
          footer={
            <>
              {at > 0 && (
                <button type="button" className="btn small ghost photo-act" onClick={() => change(makeCover(photos, at), "Cover changed.")}>
                  Make cover
                </button>
              )}
              <button type="button" className="btn small ghost photo-act" onClick={() => setOpen({ show: "source", replace: open.path })}>
                Replace
              </button>
              <button type="button" className="btn small danger photo-act" onClick={() => change(removePhoto(photos, at), "Photo deleted.")}>
                Delete
              </button>
            </>
          }
        >
          {urls[open.path] ? (
            <img className="photo-large" src={urls[open.path]} alt={nameOf(at)} onError={() => lost(open.path)} />
          ) : (
            <div className="photo-missing">
              <Icon name="camera" size={40} />
              This photo cannot be shown right now.
            </div>
          )}
        </Sheet>
      )}

      {open?.show === "source" && (
        <Sheet title={open.replace ? "Replace photo" : "Add photo"} onClose={() => setOpen(null)}>
          {/* The sheet stays open behind the camera or gallery: closing it takes these inputs, and the photo, with it. */}
          <button type="button" className="btn" onClick={() => camera.current?.click()}>
            <Icon name="camera" />
            Take a photo
          </button>
          <button type="button" className="btn ghost" onClick={() => gallery.current?.click()}>
            Choose from gallery
          </button>
          {!open.replace && (
            <p className="help">Room for {MAX_PHOTOS - photos.length} more.</p>
          )}
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden data-testid="photo-camera" onChange={(e) => onPicked(e, open.replace)} />
          <input ref={gallery} type="file" accept="image/*" multiple={!open.replace} hidden data-testid="photo-gallery" onChange={(e) => onPicked(e, open.replace)} />
        </Sheet>
      )}
    </div>
  );
}
