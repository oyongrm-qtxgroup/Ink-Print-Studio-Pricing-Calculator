"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { IDEA_STEPS, postAi, Thinking } from "@/components/ideas";
import { AmountInput, Chip, ErrorText, Screen, TopBar, Tabs } from "@/components/ui";
import type { GenerateResponse } from "@/lib/ai/ideas-schema";
import { aboutPesos, ROUGH_COST } from "@/lib/ai/usage";
import { uploadPhoto } from "@/lib/data";
import { resizeFile } from "@/lib/image";
import { QUICK_PICKS, type AskBrief } from "@/lib/ideas";
import { newKey } from "@/lib/recipe";
import { localToday } from "@/lib/sales";

export default function AskPage() {
  return (
    <Screen>
      <Suspense>
        <AskForm />
      </Suspense>
    </Screen>
  );
}

const ASK_COUNT = 4;
const ASK_COST = ROUGH_COST.ask + ASK_COUNT * ROUGH_COST.sketch;

function AskForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { sb, userId } = useReady();
  const [occasion, setOccasion] = useState(params.get("occasion")?.slice(0, 60) ?? "");
  const [text, setText] = useState("");
  const [pieces, setPieces] = useState<number | null>(null);
  const [budget, setBudget] = useState<number | null>(null);
  const [neededBy, setNeededBy] = useState("");
  const [theme, setTheme] = useState("");
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = localToday();

  const picked = QUICK_PICKS.find((p) => p === occasion);

  async function submit() {
    if (!occasion.trim()) {
      setError("Pick or type the occasion first.");
      return;
    }
    setBusy(true);
    setError(null);
    const batch = newKey();
    let photoPath: string | null = null;
    try {
      if (photo && userId) {
        photoPath = `${userId}/${batch}/reference-${Date.now()}.jpg`;
        await uploadPhoto(sb, photoPath, photo.blob);
      }
    } catch {
      setBusy(false);
      setError("The photo could not be uploaded. Try again, or leave the photo out.");
      return;
    }
    const ask: AskBrief = {
      occasion: occasion.trim(),
      text: text.trim(),
      pieces: pieces && pieces >= 1 ? Math.round(pieces) : null,
      price_each: budget && budget > 0 ? budget : null,
      needed_by: neededBy || null,
      theme: theme.trim() || null,
      photo: photoPath,
    };
    const r = await postAi<GenerateResponse>("/api/ideas/generate", { mode: "ask", ask, batch_id: batch });
    if (!r.ok) {
      setBusy(false);
      if (r.reason !== "confirm") setError(r.message);
      return;
    }
    router.push(`/ideas/batch/${r.batch_id}?new=1`);
  }

  return (
    <div className="app has-tabs narrow">
      <TopBar title="Ask for ideas" back="/ideas" />
      <div className="body">
        {busy ? (
          <Thinking steps={IDEA_STEPS} note="This takes a minute or two. The ideas are saved under What you asked for on the Ideas tab." />
        ) : (
          <>
            <div className="field">
              <span className="label" id="occ-label">
                What is it for?
              </span>
              <div className="chips" role="group" aria-labelledby="occ-label">
                {QUICK_PICKS.map((p) => (
                  <Chip key={p} on={picked === p} onClick={() => setOccasion(p)}>
                    {p}
                  </Chip>
                ))}
              </div>
              <div className="input">
                <input
                  aria-label="Occasion"
                  placeholder="Or type it: a reunion, a store opening…"
                  value={picked ? "" : occasion}
                  maxLength={60}
                  onChange={(e) => setOccasion(e.target.value)}
                />
              </div>
            </div>

            <div className="field">
              <label className="label" htmlFor="ask-text">
                What did they ask for?
              </label>
              <div className="input textarea">
                <textarea
                  id="ask-text"
                  rows={3}
                  maxLength={600}
                  placeholder="Souvenirs for the guests, a baby boy, something useful they can keep"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </div>
            </div>

            <div className="ask-grid">
              <AmountInput label="How many pieces" value={pieces} onChange={setPieces} integer suffix="pcs" />
              <AmountInput label="Their budget a piece" value={budget} onChange={setBudget} prefix="₱" />
            </div>

            <div className="field">
              <label className="label" htmlFor="ask-date">
                Needed by
              </label>
              <div className="input">
                <input id="ask-date" type="date" min={today} value={neededBy} onChange={(e) => setNeededBy(e.target.value)} />
              </div>
            </div>

            <div className="field">
              <label className="label" htmlFor="ask-theme">
                Theme or colors <span className="muted">(if they said)</span>
              </label>
              <div className="input">
                <input id="ask-theme" maxLength={120} placeholder="Little prince, light blue and gold" value={theme} onChange={(e) => setTheme(e.target.value)} />
              </div>
            </div>

            <div className="field">
              <span className="label">A photo they showed you (optional)</span>
              {photo ? (
                <div className="row">
                  <img src={photo.url} alt="Reference photo" className="ref-photo" />
                  <button type="button" className="link-btn" onClick={() => setPhoto(null)}>
                    Remove
                  </button>
                </div>
              ) : (
                <label className="btn ghost small" style={{ alignSelf: "flex-start" }}>
                  Add a photo
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        const blob = await resizeFile(f);
                        setPhoto({ blob, url: URL.createObjectURL(blob) });
                      } catch {
                        setError("That photo could not be opened.");
                      }
                    }}
                  />
                </label>
              )}
            </div>

            <ErrorText>{error}</ErrorText>
            <button type="button" className="btn" onClick={() => void submit()} data-testid="ask-submit">
              Get {ASK_COUNT} ideas <small className="cost">{aboutPesos(ASK_COST)}</small>
            </button>
            <p className="help">You get a simple version, a special one and something in between, each priced from your own materials.</p>
          </>
        )}
      </div>
      <Tabs />
    </div>
  );
}
