"use client";
import { useId, useState } from "react";
import { deleteExpense, saveExpense } from "@/lib/data";
import { EXPENSE_KINDS, EXPENSE_LABEL, PAID_WITH, PAID_WITH_LABEL } from "@/lib/expenses";
import { newKey } from "@/lib/recipe";
import { localToday } from "@/lib/sales";
import type { Expense, ExpenseKind, ExpenseType, PaidWith } from "@/lib/types";
import { useApp } from "./AppProvider";
import { AmountInput, Chip, ErrorText, Sheet } from "./ui";

/** Log money that went out, or change or delete one already logged. */
export function ExpenseSheet({
  expense,
  onSaved,
  onDeleted,
  onClose,
  toast,
}: {
  /** An expense to change; leave out to log a new one. */
  expense?: Expense;
  onSaved: (e: Expense) => void;
  onDeleted: (e: Expense) => void;
  onClose: () => void;
  /** From useToast. */
  toast?: React.ReactNode;
}) {
  const { sb, reload } = useApp();
  const ids = useId();
  // One id for as long as the sheet is open, so saving again after an error never logs it twice.
  const [id] = useState(() => expense?.id ?? newKey());
  const [type, setType] = useState<ExpenseType>(expense?.type ?? "shop");
  const [amount, setAmount] = useState<number | null>(expense?.amount ?? null);
  const [date, setDate] = useState(expense?.spent_on ?? localToday());
  const [kind, setKind] = useState<ExpenseKind | null>(expense?.kind ?? null);
  const [note, setNote] = useState(expense?.note ?? "");
  const [paidTo, setPaidTo] = useState(expense?.paid_to ?? "");
  const [paidWith, setPaidWith] = useState<PaidWith | null>(expense?.paid_with ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shop = type === "shop";
  /** What is still needed, or null when it can be saved. */
  const missing = !amount
    ? "Type the amount."
    : !/^\d{4}-\d{2}-\d{2}$/.test(date)
      ? "Pick the date."
      : shop && !kind
        ? "Pick a kind."
        : null;

  async function save() {
    if (missing) return;
    setBusy(true);
    setError(null);
    const saved: Expense = {
      id,
      type,
      amount: amount!,
      spent_on: date,
      kind: shop ? kind : null,
      note: note.trim() || null,
      paid_to: paidTo.trim() || null,
      paid_with: paidWith,
      created_at: expense?.created_at,
    };
    try {
      await saveExpense(sb, saved);
      await reload();
      onSaved(saved);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the expense.");
      setBusy(false);
    }
  }

  // Not asked first: the message that follows has Undo.
  async function remove() {
    if (!expense) return;
    setBusy(true);
    setError(null);
    try {
      await deleteExpense(sb, expense.id);
      await reload();
      onDeleted(expense);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete the expense.");
      setBusy(false);
    }
  }

  return (
    <Sheet
      title={expense ? "Change expense" : "Log an expense"}
      onClose={onClose}
      toast={toast}
      footer={
        <div className="stack grow">
          <ErrorText>{error}</ErrorText>
          <span className="help" role="status" data-testid="expense-hint">
            {missing ?? (shop ? "Comes off your money left. Profit stays the same." : "Comes off your money left, not the shop’s profit.")}
          </span>
          <div className="btn-row">
            {expense && (
              <button type="button" className="btn danger" disabled={busy} onClick={remove}>
                Delete
              </button>
            )}
            <button type="button" className="btn" style={{ flex: 2 }} disabled={!!missing || busy} onClick={save}>
              {expense ? "Save changes" : "Save expense"}
            </button>
          </div>
        </div>
      }
    >
      <div className="segmented" role="group" aria-label="What was it for">
        <button type="button" aria-pressed={shop} onClick={() => setType("shop")}>
          Shop expense
        </button>
        <button type="button" aria-pressed={!shop} onClick={() => setType("personal")}>
          Personal
        </button>
      </div>

      <div className="ink-fields expense-fields">
        <AmountInput label="Amount" prefix="₱" placeholder="0" value={amount} onChange={setAmount} name="amount" />
        <div className="field">
          <label className="label" htmlFor={`${ids}-date`}>
            Date
          </label>
          <div className="input">
            <input id={`${ids}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
        </div>
      </div>

      {shop && (
        <div className="field">
          <span className="label">Kind</span>
          <div className="chips" role="group" aria-label="Kind">
            {EXPENSE_KINDS.map((k) => (
              <Chip key={k} on={kind === k} onClick={() => setKind(k)}>
                {EXPENSE_LABEL[k]}
              </Chip>
            ))}
          </div>
        </div>
      )}

      <div className="field">
        <label className="label" htmlFor={`${ids}-note`}>
          What for? (optional)
        </label>
        <div className="input">
          <input
            id={`${ids}-note`}
            value={note}
            maxLength={120}
            autoComplete="off"
            placeholder={shop ? "Photo paper, internet" : "Groceries, sent money"}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </div>
      <div className="field">
        <label className="label" htmlFor={`${ids}-to`}>
          Paid to (optional)
        </label>
        <div className="input">
          <input
            id={`${ids}-to`}
            value={paidTo}
            maxLength={80}
            autoComplete="off"
            placeholder={shop ? "Shop or person" : "Name of the person"}
            onChange={(e) => setPaidTo(e.target.value)}
          />
        </div>
      </div>
      <div className="field">
        <span className="label">Paid with (optional)</span>
        <div className="chips" role="group" aria-label="Paid with">
          {PAID_WITH.map((p) => (
            <Chip key={p} on={paidWith === p} onClick={() => setPaidWith(paidWith === p ? null : p)}>
              {PAID_WITH_LABEL[p]}
            </Chip>
          ))}
        </div>
      </div>
    </Sheet>
  );
}
