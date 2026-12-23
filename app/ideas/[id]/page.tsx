"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useReady } from "@/components/AppProvider";
import { CostBar, Drawing, NotReady, Palette, postAi, PriceLadder, Thinking, TimeBar, Timeline, VARIANT_CHOICES, VARIANT_STEPS, VersionCard } from "@/components/ideas";
import { Fab } from "@/components/Fab";
import { MaterialForm } from "@/components/forms";
import { CATEGORY_ICON, Icon } from "@/components/icons";
import { Chip, ErrorText, MarginPill, Screen, Sheet, Spinner, Stepper, Tabs, Tile, TopBar } from "@/components/ui";
import type { DrawResponse, KitResponse, VariantDirection, VariantsResponse } from "@/lib/ai/ideas-schema";
import { SHOP_NAME } from "@/lib/ai/ideas-prompts";
import { fillPlaceholders, fillText, svgDataUrl } from "@/lib/ai/svg";
import { aboutPesos, ROUGH_COST } from "@/lib/ai/usage";
import { priceResult } from "@/lib/calc";
import { putDraft } from "@/lib/draft";
import {
  askPlan,
  costIdea,
  ideaAmount,
  ideaToProduct,
  makeTime,
  minutesLabel,
  priceLabel,
  priceOptions,
  seasonPlan,
  shoppingList,
  type DrawingKind,
  type Idea,
  type IdeaPart,
  type NewMaterial,
  type PriceOption,
} from "@/lib/ideas";
import { isNotReady, loadFamily, loadIdea, loadSeasonChanges, setIdeaStatus } from "@/lib/ideas-data";
import { newKey, norm, orderUse } from "@/lib/recipe";
import { localToday } from "@/lib/sales";
import { applyChanges, occurrence, type SeasonChange } from "@/lib/seasons";
import { unitOf, type Category, type Library, type Material } from "@/lib/types";
import { formatQty, isCounted, measureOf, packsLabel } from "@/lib/units";

export default function IdeaPage() {
  const { id } = useParams<{ id: string }>();
  // A fresh view for each idea, so moving between versions starts clean.
  return (
    <Screen>
      <IdeaView key={id} />
    </Screen>
  );
}

type Busy = Partial<Record<DrawingKind | "kit", boolean>>;

function IdeaView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { sb, library, products, reload } = useReady();
  const today = localToday();
  const [idea, setIdea] = useState<Idea | null | undefined>(undefined);
  const [changes, setChanges] = useState<SeasonChange[]>([]);
  const [notReady, setNotReady] = useState(false);
  const [busy, setBusy] = useState<Busy>({});
  const [errors, setErrors] = useState<Partial<Record<DrawingKind | "kit" | "page", string>>>({});
  const [price, setPrice] = useState<number | null>(null);
  const [pieces, setPieces] = useState<number | null>(null);
  const [adding, setAdding] = useState<NewMaterial | null>(null);
  // The idea it came from and its other versions; null until loaded.
  const [family, setFamily] = useState<Idea[] | null>(null);
  const started = useRef(false);

  useEffect(() => {
    Promise.all([loadIdea(sb, id), loadSeasonChanges(sb)]).then(
      ([i, ch]) => {
        setIdea(i);
        setChanges(ch);
        if (i) loadFamily(sb, i.variant_of ?? i.id).then(setFamily, () => setFamily([]));
      },
      (e) => (isNotReady(e) ? setNotReady(true) : setErrors({ page: e instanceof Error ? e.message : "Could not open this idea." })),
    );
  }, [sb, id]);

  const run = useCallback(
    async (kind: DrawingKind | "kit", redo = false) => {
      if (!idea) return;
      setBusy((b) => ({ ...b, [kind]: true }));
      setErrors((e) => ({ ...e, [kind]: undefined }));
      if (kind === "kit") {
        const r = await postAi<KitResponse>("/api/ideas/kit", { idea_id: idea.id });
        if (r.ok) setIdea((i) => (i ? { ...i, kit: r.kit } : i));
        else if (r.reason !== "confirm") setErrors((e) => ({ ...e, kit: r.message }));
      } else {
        const r = await postAi<DrawResponse>("/api/ideas/draw", { idea_id: idea.id, kind, redo });
        if (r.ok) setIdea((i) => (i ? { ...i, drawings: { ...i.drawings, [kind]: r.drawing } } : i));
        else if (r.reason !== "confirm") setErrors((e) => ({ ...e, [kind]: r.message }));
      }
      setBusy((b) => ({ ...b, [kind]: false }));
    },
    [idea],
  );

  // Opening an idea writes its guide and draws its picture, once.
  useEffect(() => {
    if (!idea || started.current) return;
    started.current = true;
    if (!idea.kit) void run("kit");
    if (!idea.drawings.mockup) void run("mockup");
  }, [idea, run]);

  const c = useMemo(() => (idea ? costIdea(idea, library) : null), [idea, library]);
  const target = library.settings?.target_margin ?? 0.3;
  const options: PriceOption[] = useMemo(() => {
    if (!c?.cost || !idea) return [];
    const list = priceOptions(c.cost, target);
    const budget = idea.ask?.price_each;
    if (budget && !list.some((o) => o.price === budget)) list.push({ label: "Their budget", price: budget, result: priceResult(c.cost, budget) });
    return list.sort((a, b) => a.price - b.price);
  }, [c, idea, target]);

  // The product she already made from this idea, by its name.
  const made = idea ? products.find((p) => p.id === idea.product_id) ?? products.find((p) => norm(p.name) === norm(idea.title)) : undefined;
  useEffect(() => {
    if (idea && made && (idea.status !== "made" || idea.product_id !== made.id)) {
      void setIdeaStatus(sb, idea.id, "made", made.id).then(() => setIdea((i) => (i ? { ...i, status: "made", product_id: made.id } : i)));
    }
  }, [sb, idea, made]);

  if (notReady || idea === null || errors.page) {
    return (
      <div className="app has-tabs">
        <TopBar title="Idea" back="/ideas" />
        <div className="body">{notReady ? <NotReady /> : <p>{errors.page ?? "This idea is not in your list."}</p>}</div>
        <Tabs />
      </div>
    );
  }
  if (!idea || !c) {
    return (
      <div className="app has-tabs">
        <TopBar title="Idea" back="/ideas" />
        <div className="loading" role="status">
          <Spinner />
        </div>
        <Tabs />
      </div>
    );
  }

  // An order with a budget starts at the price the customer offered; she can pick another.
  const chosen = price ?? idea.ask?.price_each ?? c.suggested;
  const result = c.cost && chosen ? priceResult(c.cost, chosen) : null;
  const orderPieces = pieces ?? idea.ask?.pieces ?? idea.order_size;
  const one = makeTime(idea, 1, false);
  const order = makeTime(idea, orderPieces);
  // What the order takes of what she buys by the roll or bottle: 50 tags at 25 cm each are 12.5 m, 7 rolls of 2 m.
  const uses = orderUse(orderPieces, c.product, library).filter((u) => !isCounted(u.unit));
  const list = shoppingList(idea, library);
  // A version goes back to the idea it came from; that idea goes back to its list.
  const back = idea.variant_of
    ? `/ideas/${idea.variant_of}`
    : idea.source === "ask"
      ? `/ideas/batch/${idea.batch_id}`
      : `/ideas/season/${idea.season_key}?year=${idea.season_year}`;
  const original = idea.variant_of ? family?.find((f) => f.id === idea.variant_of) : undefined;
  const entry = idea.source === "season" ? applyChanges(changes).find((e) => e.season.key === idea.season_key) : undefined;
  const plan = entry && idea.season_year ? seasonPlan(occurrence(entry.season, idea.season_year, entry.overrides), today) : idea.ask ? askPlan(idea.ask, order.total, today) : [];
  const values = { price: chosen ? priceLabel(chosen) : "", shop: SHOP_NAME };

  function makeProduct() {
    const product = ideaToProduct(idea!, library, newKey(), chosen ?? null);
    putDraft({
      product,
      meta: { source: "ai", notice: `From your idea “${idea!.title}”. The AI filled in the recipe: check each answer, then save.` },
      step: "product",
    });
    void setIdeaStatus(sb, idea!.id, idea!.status === "made" ? "made" : "kept");
    router.push(`/edit/${product.id}`);
  }

  async function setStatus(status: Idea["status"]) {
    await setIdeaStatus(sb, idea!.id, status);
    setIdea({ ...idea!, status });
    if (status === "dismissed") router.push(back);
  }

  async function materialAdded(m: Material, wanted: NewMaterial) {
    // Point the recipe at the name she saved, in case she changed it.
    if (norm(m.name) !== norm(wanted.name)) {
      const recipe = {
        ...idea!.recipe,
        parts: idea!.recipe.parts.map((p: IdeaPart) => (p.new_material && norm(p.new_material.name) === norm(wanted.name) ? { ...p, material: m.name } : p)),
      };
      await sb.from("ideas").update({ recipe }).eq("id", idea!.id);
      setIdea({ ...idea!, recipe });
    }
    setAdding(null);
    await reload();
  }

  return (
    <div className="app has-tabs has-fab">
      <TopBar title={idea.title} back={back} />
      <div className="body idea-page">
        {idea.variant_of && (
          <Link className="version-of" href={`/ideas/${idea.variant_of}`} data-testid="version-of">
            <span className="tagline vtag">{idea.variant_label || "Version"}</span>
            <span>
              A version of <b>{original?.title ?? "the first idea"}</b>
            </span>
          </Link>
        )}
        <div className="idea-layout">
          <div className="stack idea-visual">
            <figure className="mockup">
              {idea.drawings.mockup ? (
                <Drawing svg={idea.drawings.mockup} alt={`How the ${idea.title} looks`} price={chosen} />
              ) : busy.mockup ? (
                <div className="drawing-wait" role="status">
                  <Spinner />
                  <small>Drawing it…</small>
                </div>
              ) : (
                <button type="button" className="drawing-wait" onClick={() => void run("mockup")}>
                  <Icon name="photo" size={28} />
                  <small>Draw the picture · {aboutPesos(ROUGH_COST.mockup)}</small>
                </button>
              )}
            </figure>
            <ErrorText>{errors.mockup}</ErrorText>
            <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
              <Palette colors={idea.colors} size={18} />
              <span className="tagline">{idea.recipe.product_type}</span>
              <span className="tagline">{idea.recipe.size}</span>
              <span className="tagline">{idea.difficulty === "easy" ? "Easy" : idea.difficulty === "hard" ? "Takes skill" : "Medium"}</span>
            </div>
            <p>{idea.pitch}</p>
            <p className="muted">Who buys it: {idea.buyers}</p>
          </div>

          <div className="stack idea-numbers">
            {made && (
              <Link className="notice good" href={`/products/${made.id}`}>
                <b>You made this: {made.name}</b>
                <span>Open the product</span>
              </Link>
            )}
            {result && c.cost ? (
              <div className="kpis idea-kpis" data-testid="idea-kpis">
                <div className="kpi">
                  <span>Sell at</span>
                  <b>{priceLabel(result.sellingPrice)}</b>
                  <small>each</small>
                </div>
                <div className="kpi">
                  <span>Profit</span>
                  <b>{priceLabel(result.profit)}</b>
                  <MarginPill margin={result.margin} />
                </div>
                <div className="kpi">
                  <span>Time for one</span>
                  <b>{minutesLabel(one.total)}</b>
                  <small>{minutesLabel(one.hands)} by hand</small>
                </div>
                <div className="kpi">
                  <span>Cost of one</span>
                  <b>{priceLabel(c.cost.totalCost)}</b>
                  <small>from your prices</small>
                </div>
              </div>
            ) : (
              <div className="notice warn" data-testid="needs-prices">
                <b>{c.unpriced.length ? `Add ${c.unpriced.length === 1 ? "the price of 1 new thing" : `the prices of ${c.unpriced.length} new things`} to see the profit` : "A few answers are needed first"}</b>
                {c.partialCost != null && <span>Everything else costs {priceLabel(c.partialCost)} a piece.</span>}
                {!c.unpriced.length && <span>Make it a product and the app asks for what is missing.</span>}
              </div>
            )}

            {options.length > 0 && (
              <section className="stack">
                <h2 className="section-title">Pick your price</h2>
                <PriceLadder options={options} chosen={chosen} onChoose={setPrice} />
              </section>
            )}

            {c.cost && (
              <section className="stack">
                <h2 className="section-title">What one piece costs</h2>
                <CostBar cost={c.cost} />
              </section>
            )}

            <section className="stack">
              <h2 className="section-title">An order of {orderPieces}</h2>
              <Stepper label="pieces" value={orderPieces} min={1} step={orderPieces >= 20 ? 10 : 1} onChange={(v) => setPieces(Math.max(1, v))} unit="pieces" />
              {result && (
                <div className="keep">
                  <div className="r">
                    <span>They pay</span>
                    <span>{priceLabel(result.sellingPrice * orderPieces)}</span>
                  </div>
                  <div className="r">
                    <span>You keep as profit</span>
                    <span className="text-good">{priceLabel(result.profit * orderPieces)}</span>
                  </div>
                  <div className="r">
                    <span>Time to make them</span>
                    <span>about {minutesLabel(order.total)}</span>
                  </div>
                </div>
              )}
              <TimeBar time={order} />
              {uses.map((u) => (
                <div key={u.materialId} className="r muted" data-testid="order-use" style={{ fontSize: 14 }}>
                  <span>
                    {u.name}: {formatQty(u.amount, u.unit)} · {packsLabel(u.packs, u.packSize, u.unit)}
                  </span>
                </div>
              ))}
            </section>
          </div>
        </div>

        <OtherVersions idea={idea} family={family} setFamily={setFamily} library={library} />

        <section className="stack">
          <h2 className="section-title">Recipe</h2>
          <ul className="recipe">
            {idea.recipe.parts.map((p, i) => (
              <RecipeRow
                key={i}
                part={p}
                have={p.kind === "machine" || library.materials.some((m) => norm(m.name) === norm(p.material ?? "") || norm(m.name) === norm(p.new_material?.name ?? ""))}
              />
            ))}
            <li>
              <span className="tile shop sm" aria-hidden="true">
                <Icon name="clock" size={18} strokeWidth={2} />
              </span>
              <div>
                <b>Your hands</b>
                <small>{minutesLabel(idea.recipe.hands_on_minutes)} a piece: cutting, folding, packing</small>
              </div>
            </li>
          </ul>
        </section>

        {list.buy.length > 0 && (
          <section className="stack" data-testid="shopping">
            <h2 className="section-title">
              <Icon name="cart" /> To buy
            </h2>
            {list.buy.map((b) => {
              const added = library.materials.some((m) => norm(m.name) === norm(b.name));
              return (
                <div className="buy-row" key={b.name}>
                  <div>
                    <b>{b.name}</b>
                    <small>{[b.pack_hint, b.where].filter(Boolean).join(" · ")}</small>
                  </div>
                  {added ? (
                    <span className="tagline have">Added</span>
                  ) : (
                    <button type="button" className="btn small" onClick={() => setAdding(b)}>
                      Add its price
                    </button>
                  )}
                </div>
              );
            })}
            {list.have.length > 0 && <p className="help">You already have: {list.have.map((h) => h.name).join(", ")}.</p>}
          </section>
        )}

        <section className="stack">
          <h2 className="section-title">How to make it</h2>
          {idea.kit ? (
            <>
              <ol className="kit-steps">
                {idea.kit.steps.map((s, i) => (
                  <li key={i}>
                    {idea.drawings.steps?.[i] ? (
                      <Drawing className="step-pic" svg={idea.drawings.steps[i]} alt="" />
                    ) : (
                      <span className="step-num" aria-hidden="true">
                        {i + 1}
                      </span>
                    )}
                    <div>
                      <b>{s.title}</b>
                      <p>{s.text}</p>
                      <small className="muted">
                        <Icon name="clock" size={13} strokeWidth={2} /> {minutesLabel(s.minutes)}
                      </small>
                    </div>
                  </li>
                ))}
              </ol>
              {!idea.drawings.steps?.some(Boolean) &&
                (busy.steps ? (
                  <div className="row muted" role="status">
                    <Spinner /> Drawing a picture for each step…
                  </div>
                ) : (
                  <button type="button" className="btn ghost" onClick={() => void run("steps")}>
                    Add a picture to each step · {aboutPesos(ROUGH_COST.steps)}
                  </button>
                ))}
              <ErrorText>{errors.steps}</ErrorText>
            </>
          ) : busy.kit ? (
            <Thinking steps={["Writing the steps", "Writing your captions", "Adding tips"]} note="Less than a minute." />
          ) : (
            <>
              <ErrorText>{errors.kit}</ErrorText>
              <button type="button" className="btn ghost" onClick={() => void run("kit")}>
                Write the guide · {aboutPesos(ROUGH_COST.kit)}
              </button>
            </>
          )}
        </section>

        {plan.length > 0 && (
          <section className="stack">
            <h2 className="section-title">When to do what</h2>
            <Timeline steps={plan} today={today} />
          </section>
        )}

        <section className="stack">
          <h2 className="section-title">Print-and-cut guide</h2>
          {idea.drawings.template ? (
            <>
              <Link href={`/ideas/${idea.id}/print`} className="template-preview">
                <Drawing svg={idea.drawings.template} alt="The print-and-cut layout of one sheet" />
              </Link>
              <Link href={`/ideas/${idea.id}/print`} className="btn ghost">
                Open it to print
              </Link>
            </>
          ) : busy.template ? (
            <div className="row muted" role="status">
              <Spinner /> Laying out the sheet…
            </div>
          ) : (
            <button type="button" className="btn ghost" onClick={() => void run("template")}>
              Lay out a sheet to print and cut · {aboutPesos(ROUGH_COST.template)}
            </button>
          )}
          <ErrorText>{errors.template}</ErrorText>
        </section>

        <section className="stack">
          <h2 className="section-title">Post it</h2>
          {idea.drawings.post ? (
            <>
              <Drawing className="post-pic" svg={idea.drawings.post} alt={`A post selling the ${idea.title}`} price={chosen} />
              <button type="button" className="btn ghost" onClick={() => void savePicture(fillPlaceholders(idea.drawings.post!, values), idea.title)}>
                Save the picture
              </button>
            </>
          ) : busy.post ? (
            <div className="row muted" role="status">
              <Spinner /> Making the post…
            </div>
          ) : (
            <button type="button" className="btn ghost" onClick={() => void run("post")}>
              Make a post picture · {aboutPesos(ROUGH_COST.post)}
            </button>
          )}
          <ErrorText>{errors.post}</ErrorText>
          {idea.kit?.captions.map((cap, i) => (
            <Caption key={i} text={fillText(cap, values)} />
          ))}
        </section>

        {idea.kit && idea.kit.tips.length > 0 && (
          <section className="stack">
            <h2 className="section-title">Tips</h2>
            <ul className="tips">
              {idea.kit.tips.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          </section>
        )}

        <div className="stack idea-actions">
          {/* On a phone this is the floating button, so it is never a long scroll away. */}
          <button type="button" className="btn wide-only" onClick={makeProduct} data-testid="make-product">
            {made ? "Make another version" : "Make it a product"}
          </button>
          <div className="btn-row">
            <button type="button" className="btn ghost" onClick={() => void setStatus(idea.status === "kept" ? "new" : "kept")} aria-pressed={idea.status === "kept"}>
              {idea.status === "kept" ? "★ Kept" : "☆ Keep it"}
            </button>
            {idea.status !== "dismissed" ? (
              <button type="button" className="btn ghost" onClick={() => void setStatus("dismissed")}>
                Not for me
              </button>
            ) : (
              <button type="button" className="btn ghost" onClick={() => void setStatus("new")}>
                Bring it back
              </button>
            )}
          </div>
          <p className="help">Prices come from your own materials and settings, so they change when your prices do. The AI wrote the idea, the recipe and the pictures.</p>
        </div>
      </div>
      {adding && (
        <Sheet title="Add its price" onClose={() => setAdding(null)}>
          {(adding.pack_hint || adding.where) && (
            <p className="help">
              {adding.pack_hint && `Usually sold as: ${adding.pack_hint}. `}
              {adding.where && `Where: ${adding.where}.`}
            </p>
          )}
          <MaterialForm
            initial={{ name: adding.name, category: adding.category as Category, paper_size: adding.paper_size, ...(adding.unit ? { unit: adding.unit } : {}) }}
            onSaved={(m) => void materialAdded(m, adding)}
            submitLabel="Save to my materials"
          />
        </Sheet>
      )}
      <Fab label={made ? "Make another version" : "Make it a product"} onClick={makeProduct} testId="make-product-fab" />
      <Tabs />
    </div>
  );
}

/**
 * Other versions of this idea: the ones she has, side by side with their
 * pictures and profit, and a way to ask for four more in the direction she picks.
 */
function OtherVersions({
  idea,
  family,
  setFamily,
  library,
}: {
  idea: Idea;
  family: Idea[] | null;
  setFamily: React.Dispatch<React.SetStateAction<Idea[] | null>>;
  library: Library;
}) {
  const [direction, setDirection] = useState<VariantDirection>("mix");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drawing, setDrawing] = useState<Set<string>>(new Set());
  const strip = useRef<HTMLDivElement>(null);
  const rootId = idea.variant_of ?? idea.id;
  // The idea on screen is the freshest copy of itself (its sketch may have just been drawn).
  const shown = (family ?? []).map((f) => (f.id === idea.id ? { ...f, drawings: { ...f.drawings, sketch: idea.drawings.sketch ?? f.drawings.sketch } } : f));
  const root = shown.find((f) => f.id === rootId);
  const baseProfit = root ? costIdea(root, library, root.ask?.price_each).result?.profit ?? null : null;
  const choice = VARIANT_CHOICES.find((c) => c.key === direction)!;
  const ready = direction !== "own" || note.trim().length > 0;

  function drawSketches(list: Idea[]) {
    const todo = list.filter((i) => !i.drawings.sketch);
    setDrawing((d) => new Set([...d, ...todo.map((i) => i.id)]));
    for (const i of todo) {
      void postAi<DrawResponse>("/api/ideas/draw", { idea_id: i.id, kind: "sketch" }, true).then((r) => {
        setDrawing((d) => {
          const n = new Set(d);
          n.delete(i.id);
          return n;
        });
        if (r.ok && typeof r.drawing === "string") {
          const svg = r.drawing;
          setFamily((all) => all?.map((x) => (x.id === i.id ? { ...x, drawings: { ...x.drawings, sketch: svg } } : x)) ?? all);
        }
      });
    }
  }

  async function more() {
    if (!ready) return;
    setBusy(true);
    setError(null);
    const r = await postAi<VariantsResponse>("/api/ideas/variants", {
      idea_id: idea.id,
      direction,
      ...(direction === "own" ? { note: note.trim() } : {}),
      batch_id: newKey(),
    });
    setBusy(false);
    if (!r.ok) {
      if (r.reason !== "confirm") setError(r.message);
      return;
    }
    setFamily((f) => [...(f ?? []), ...r.ideas]);
    drawSketches(r.ideas);
    // A later batch lands past the edge of the strip: bring its first one into view.
    const firstNew = r.ideas[0]?.id;
    requestAnimationFrame(() => {
      const el = strip.current;
      const card = el?.querySelector<HTMLElement>(`[data-id="${firstNew}"]`);
      if (!el || !card || card === el.children[1]) return;
      el.scrollTo({ left: el.scrollLeft + card.getBoundingClientRect().left - el.getBoundingClientRect().left - 2, behavior: "smooth" });
    });
  }

  return (
    <section className="stack other-versions" data-testid="other-versions">
      <h2 className="section-title">Other versions</h2>
      {shown.length > 1 ? (
        <>
          <p className="help">Tap one to see its picture, recipe, price and guide.</p>
          <div className="versions" ref={strip} data-testid="versions">
            {shown.map((v) => (
              <VersionCard
                key={v.id}
                idea={v}
                library={library}
                current={v.id === idea.id}
                first={v.id === rootId}
                baseProfit={baseProfit}
                drawing={drawing.has(v.id)}
              />
            ))}
          </div>
        </>
      ) : (
        <p className="help">Like this one? See it in other colors or another style, or cheaper or fancier. Each version gets its own picture, recipe and price.</p>
      )}

      {busy ? (
        <Thinking steps={VARIANT_STEPS} note="This takes a minute or two. The versions are saved with this idea." />
      ) : (
        <div className="stack" style={{ gap: 10 }}>
          <div className="chips" role="group" aria-label="What kind of versions">
            {VARIANT_CHOICES.map((c) => (
              <Chip key={c.key} on={direction === c.key} onClick={() => setDirection(c.key)}>
                {c.label}
              </Chip>
            ))}
          </div>
          <small className="help">{choice.hint}</small>
          {direction === "own" && (
            <div className="input">
              <input
                aria-label="What should change?"
                placeholder="e.g. blue for a baby boy, with his name"
                value={note}
                maxLength={300}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          )}
          <button type="button" className="btn ghost" onClick={() => void more()} disabled={!ready} data-testid="more-versions">
            Show 4 {shown.length > 1 ? "more" : "other"} versions <small className="cost">{aboutPesos(ROUGH_COST.variants + 4 * ROUGH_COST.sketch)}</small>
          </button>
        </div>
      )}
      <ErrorText>{error}</ErrorText>
    </section>
  );
}

function RecipeRow({ part, have }: { part: IdeaPart; have: boolean }) {
  const { library } = useReady();
  if (part.kind === "machine") {
    return (
      <li>
        <Tile kind="machines" icon="machine" small />
        <div>
          <b>{part.label}</b>
          <small>
            {part.machine} · {minutesLabel(Number(part.minutes ?? 0))} a piece
          </small>
        </div>
      </li>
    );
  }
  const mat = library.materials.find((m) => norm(m.name) === norm(part.material ?? "")) ?? library.materials.find((m) => norm(m.name) === norm(part.new_material?.name ?? ""));
  const category = mat?.category ?? part.new_material?.category ?? (part.kind === "printed" ? "paper" : "extra");
  const what = mat?.name ?? part.new_material?.name ?? part.material ?? part.label;
  const detail =
    part.kind === "printed"
      ? [part.pieces_per_sheet > 1 ? `${part.pieces_per_sheet} to a sheet` : `${part.sheets ?? 1} ${part.sheets === 1 ? "sheet" : "sheets"} each`, part.color_mode === "bw" ? "black" : "color", part.sides === 2 ? "both sides" : "one side"].join(" · ")
      : componentDetail(part, mat);
  return (
    <li>
      <Tile kind={category} icon={CATEGORY_ICON[category] ?? "extra"} small />
      <div>
        <b>{part.label}</b>
        <small>
          {what} · {detail}
        </small>
      </div>
      <span className={`tagline ${have ? "have" : "buy"}`}>{have ? "Have" : "Buy"}</span>
    </li>
  );
}

/** "1 each" for things counted, "30 cm each" for a length, and what to fill in when the idea left it out. */
function componentDetail(part: IdeaPart, mat: Material | undefined): string {
  const { unit, quantity } = ideaAmount(part, mat);
  // Before units, or a new thing: in the material's own unit, or pieces.
  const u = unit ?? (mat ? unitOf(mat) : (part.new_material?.unit ?? "piece"));
  if (isCounted(u)) return `${quantity ?? 1} each`;
  if (quantity == null) return `${measureOf(u) === "length" ? "length" : "amount"} to fill in`;
  return `${formatQty(quantity, u)} each`;
}

function Caption({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="caption">
      <p>{text}</p>
      <button
        type="button"
        className="link-btn"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            // Clipboard blocked: the text can still be selected by hand.
          }
        }}
      >
        <Icon name="copy" size={16} /> {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

/** The post as a 1080 × 1080 picture: shared straight to an app on a phone, or saved. */
async function savePicture(svg: string, title: string) {
  const img = new Image();
  img.src = svgDataUrl(svg);
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, 1080, 1080);
  ctx.drawImage(img, 0, 0, 1080, 1080);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (!blob) return;
  const name = `${title.replace(/[^\w ]+/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "post"}.png`;
  const file = new File([blob], name, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return;
    } catch {
      // Closed the share sheet: fall back to saving.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
