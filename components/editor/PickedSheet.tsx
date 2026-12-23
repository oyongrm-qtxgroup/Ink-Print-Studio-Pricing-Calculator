"use client";
// Every part of the product with what it costs, and what is still to be answered.
import { useRef } from "react";
import { peso } from "@/lib/calc";
import { hasOwnName, partQuestion } from "@/lib/editor";
import { materialsSoFar, norm, partCost, partUnitOf, piecesPerSheetOf } from "@/lib/recipe";
import { isSheet, type Library, type Machine, type Material, type Part, type Product } from "@/lib/types";
import { formatQty } from "@/lib/units";
import { useReady } from "../AppProvider";
import { Chip, Sheet } from "../ui";
import "./PickedSheet.css";

/** Whether this material can take this part's place: a sheet for a printed part, anything but paper for the others. */
export function fitsPart(part: Part, m: Pick<Material, "category" | "paper_size">): boolean {
  return part.kind === "printed" ? isSheet(m) : part.kind === "component" && m.category !== "paper";
}

/** Its material or machine was deleted, was never found, or is a paper with no size: it needs another one. */
export function needsAnother(part: Part, lib: Library): boolean {
  if (part.kind === "machine") return !lib.machines.some((m) => m.id === part.machine_id);
  const material = lib.materials.find((m) => m.id === part.material_id);
  return !material || (part.kind === "printed" && !material.paper_size);
}

/** What a part is called: what it is used for, else its material or machine. */
export function partTitle(part: Part, lib: Library): string {
  const thing: Material | Machine | undefined =
    part.kind === "machine" ? lib.machines.find((m) => m.id === part.machine_id) : lib.materials.find((m) => m.id === part.material_id);
  // Only a printed part has a name of its own; the others keep an old label when their material is renamed.
  if (part.kind === "printed" && hasOwnName(part, thing as Material | undefined)) return part.label.trim();
  return thing?.name ?? (part.label.trim() || "No name");
}

/** "12 sheets", "3 pieces", "25 cm", "4 min"; empty while not answered. */
export function partAmount(part: Part, lib: Library): string {
  if (part.kind === "machine") return part.minutes != null ? `${part.minutes} min` : "";
  if (part.kind === "printed") {
    const per = piecesPerSheetOf(part);
    if (per > 1) return `1 sheet for ${per} pieces`;
    return part.sheets != null ? `${part.sheets} ${part.sheets === 1 ? "sheet" : "sheets"}` : "";
  }
  const material = lib.materials.find((m) => m.id === part.material_id);
  const unit = material && partUnitOf(part, material);
  return unit && part.quantity != null ? formatQty(part.quantity, unit, 4) : "";
}

/** One part, to tap: what it is, how much of it, and its cost (a machine shows its minutes instead). */
export function PartLine({ part, question, onClick }: { part: Part; question: string | null; onClick: () => void }) {
  const { library } = useReady();
  const title = partTitle(part, library);
  const material = library.materials.find((m) => m.id === part.material_id);
  const cost = partCost(part, library);
  const amount = partAmount(part, library);
  const about = [material && norm(material.name) !== norm(title) ? material.name : "", part.kind === "machine" ? "" : amount].filter(Boolean).join(" · ");
  return (
    <button type="button" className="part-line" onClick={onClick}>
      <span>
        <b>{title}</b>
        {about && <small>{about}</small>}
        {question && <small className="part-question">{question}</small>}
        {part.ai_fields.length > 0 && (
          <small>
            <em className="ai-mark">AI</em> filled this in, check it
          </small>
        )}
      </span>
      <span className="num">{part.kind === "machine" ? amount || "–" : cost != null ? peso(cost) : "–"}</span>
    </button>
  );
}

const GROUPS: { title: string; kind: Part["kind"] }[] = [
  { title: "Printed", kind: "printed" },
  { title: "Binding, packaging and extras", kind: "component" },
  { title: "Machines", kind: "machine" },
];

export function PickedSheet({
  product,
  onOpen,
  onRemove,
  onChoose,
  onPickAnother,
  onClose,
  toast,
}: {
  product: Product;
  onOpen: (key: string) => void;
  onRemove: (key: string) => void;
  /** One of the AI's suggestions for a part with no material. */
  onChoose: (part: Part, material: Material) => void;
  /** Close, and let her pick from the list what takes this part's place. */
  onPickAnother: (part: Part) => void;
  onClose: () => void;
  toast?: React.ReactNode;
}) {
  const { library } = useReady();
  const total = useRef<HTMLParagraphElement>(null);
  const questions = new Map(product.parts.map((p) => [p.key, partQuestion(product, library, p.key)]));
  const soFar = materialsSoFar(product, library);
  const groups = [
    { title: "Needs an answer", parts: product.parts.filter((p) => questions.get(p.key)) },
    ...GROUPS.map((g) => ({ title: g.title, parts: product.parts.filter((p) => p.kind === g.kind && !questions.get(p.key)) })),
  ].filter((g) => g.parts.length > 0);

  /** The row she tapped in goes away, so the focus goes to the total, which has just changed. */
  const settle = (act: () => void) => {
    total.current?.focus({ preventScroll: true });
    act();
  };

  return (
    <Sheet
      title="Picked for this product"
      onClose={onClose}
      toast={toast}
      footer={
        <p className="picked-total" data-testid="picked-total" ref={total} tabIndex={-1}>
          <span>Materials{soFar.complete && product.parts.length > 0 ? "" : " so far"}</span>
          <b className="num">{peso(soFar.total)}</b>
        </p>
      }
    >
      {groups.length === 0 && <p className="help">Nothing picked yet. Close this and tap what the product is made of.</p>}
      {groups.map((g) => {
        const asks = g.title === "Needs an answer";
        return (
          <section key={g.title} className={`picked-group${asks ? " ask" : ""}`} aria-label={g.title} data-testid={asks ? "picked-asks" : undefined}>
            <h3 className="label">{g.title}</h3>
            <ul>
              {g.parts.map((part) => {
                const title = partTitle(part, library);
                if (needsAnother(part, library)) {
                  const candidates = (part.candidates ?? [])
                    .map((n) => library.materials.find((m) => norm(m.name) === norm(n)))
                    .filter((m, at, all): m is Material => !!m && fitsPart(part, m) && all.indexOf(m) === at);
                  return (
                    <li key={part.key} className="picked-lost" data-testid="picked-row">
                      <span>
                        <b>{title}</b>
                        <small className="part-question">{questions.get(part.key)}</small>
                      </span>
                      <div className="chips" role="group" aria-label={title}>
                        {candidates.map((m) => (
                          <Chip key={m.id} suggest onClick={() => settle(() => onChoose(part, m))}>
                            {m.name}
                          </Chip>
                        ))}
                        <Chip add onClick={() => onPickAnother(part)}>
                          Pick another
                        </Chip>
                        <Chip add onClick={() => settle(() => onRemove(part.key))}>
                          Not needed
                        </Chip>
                      </div>
                    </li>
                  );
                }
                return (
                  <li key={part.key} className="picked-row" data-testid="picked-row">
                    <PartLine part={part} question={questions.get(part.key) ?? null} onClick={() => onOpen(part.key)} />
                    <button type="button" className="picked-bin" aria-label={`Remove ${title}`} onClick={() => settle(() => onRemove(part.key))}>
                      <Bin />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </Sheet>
  );
}

/** Drawn like the icons in icons.tsx, which has no bin. */
function Bin() {
  return (
    <svg className="icon" width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </svg>
  );
}
