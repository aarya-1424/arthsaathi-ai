import { AlertTriangle, Check, Pencil, Plus, Scale, Share2, Store, Trash2, Wallet, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../lib/api";
import { dayHeading } from "../money/types";
import { rupees } from "../profile/types";
import { Button, Card, cn, CountUpRupees, Progress, Skeleton, type ProgressStatus } from "../ui/components";
import { Sheet, useToast } from "../ui/overlays";
import { CompareForm, LimitForm, PayForm, PurchaseForm, ShopForm } from "./forms";
import { addedAt, statementText, type LimitStatus, type Line, type Overview, type ShopDetail } from "./types";

type SheetState =
  | { kind: "add" } | { kind: "edit"; line: Line } | { kind: "delete"; line: Line }
  | { kind: "pay" } | { kind: "compare" } | { kind: "limit" }
  | { kind: "shop" } | { kind: "rename" } | { kind: "delete-shop" }
  | null;

const METER: Record<LimitStatus["status"], ProgressStatus> = { ok: "ok", near: "near", reached: "over", over: "over" };
const LIMIT_TONE: Record<LimitStatus["status"], string> = { ok: "text-muted", near: "text-warn", reached: "text-danger", over: "text-danger" };

/**
 * Udhaar: the person's own notebook of things bought on credit from local shops.
 * They write each thing down as they buy it, so on payment day they know their own total
 * and can show the list. Every amount and message comes from the server.
 */
export function UdhaarPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [shopId, setShopId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ShopDetail | null>(null);
  const [error, setError] = useState("");
  const [sheet, setSheet] = useState<SheetState>(null);
  const [alert, setAlert] = useState<string | null>(null); // spoken right after a purchase crosses the limit
  const [toast, showToast] = useToast();

  const load = useCallback(async (preferShop?: string | null) => {
    setError("");
    try {
      const o = await api<Overview>("/udhaar");
      setOverview(o);
      const wanted = preferShop !== undefined ? preferShop : shopId;
      const current = o.shops.find((s) => s.id === wanted)?.id ?? o.shops[0]?.id ?? null;
      setShopId(current);
      setDetail(current ? await api<ShopDetail>(`/udhaar/shops/${current}`) : null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong. Please try again.");
    }
  }, [shopId]);

  // Load once when the page opens. (Later reloads are asked for by the actions below.)
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const done = (message: string, preferShop?: string | null) => {
    setSheet(null);
    showToast(message);
    void load(preferShop);
  };

  const remove = async (path: string, message: string, preferShop?: string | null) => {
    try {
      await api(path, { method: "DELETE" });
      done(message, preferShop);
    } catch (e) {
      setSheet(null);
      setError(e instanceof ApiError ? e.message : "Something went wrong. Please try again.");
    }
  };

  const share = async () => {
    if (!detail) return;
    const text = statementText(detail);
    try {
      if (typeof navigator.share === "function") await navigator.share({ title: `Udhaar at ${detail.shop.name}`, text });
      else {
        await navigator.clipboard.writeText(text);
        showToast("List copied. Paste it in WhatsApp or anywhere.");
      }
    } catch {
      /* the person closed the share menu: nothing to do */
    }
  };

  const shop = detail?.shop ?? null;
  const limit = overview?.limit ?? null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Udhaar</h1>
        <p className="mt-1 text-muted">Your own record of what you bought on credit. Write it down as you buy, and know your total before you pay.</p>
      </div>

      {error && (
        <Card role="alert" className="flex flex-col items-start gap-3">
          <p>{error}</p>
          <Button onClick={() => void load()}>Try again</Button>
        </Card>
      )}

      {alert && (
        <div role="alert" className="pop-in flex items-start gap-3 rounded-2xl border border-danger/50 bg-danger/10 p-4">
          <AlertTriangle size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-danger" />
          <p className="flex-1 text-sm font-semibold">{alert}</p>
          <button type="button" aria-label="Close this alert" onClick={() => setAlert(null)} className="shrink-0 rounded-full p-1 text-muted transition hover:bg-ink-800 hover:text-text">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {!overview && !error && (
        <div role="status" aria-label="Loading your udhaar" className="flex flex-col gap-4">
          <Skeleton className="h-36" />
          <Skeleton className="h-64" />
        </div>
      )}

      {overview && (
        <section aria-label="Udhaar summary">
          <Card variant="highlight" className="flex flex-col gap-4">
            <div>
              <p className="text-sm text-muted">{overview.shops.length > 1 ? `You owe, across ${overview.shops.length} shops` : "You owe"}</p>
              <CountUpRupees value={overview.total_owed} className="mt-1 block text-4xl font-semibold tracking-tight" />
            </div>
            {limit ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-muted">Taken this month</span>
                  <span>{rupees(limit.taken)} of {rupees(limit.limit)}</span>
                </div>
                <Progress value={limit.taken} max={limit.limit} status={METER[limit.status]} label="Udhaar used of your monthly limit" />
                <p className={cn("text-sm", LIMIT_TONE[limit.status])}>{limit.message}</p>
                <div><Button variant="ghost" onClick={() => setSheet({ kind: "limit" })} className="-ml-3 px-3">Change limit</Button></div>
              </div>
            ) : (
              <div className="flex flex-col items-start gap-2">
                <p className="text-sm text-muted">Want to keep udhaar under control? Set the most you want to take in a month, and get a warning before you cross it.</p>
                <Button onClick={() => setSheet({ kind: "limit" })}>Set a monthly limit</Button>
              </div>
            )}
          </Card>
        </section>
      )}

      {overview && overview.shops.length === 0 && (
        <Card className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent"><Store size={18} aria-hidden="true" /></span>
            <div>
              <h2 className="font-semibold">Start your udhaar notebook</h2>
              <p className="mt-1 text-sm text-muted">Add the shop where you buy on credit. Then write down each thing you take, and ArthSaathi keeps the total for you.</p>
            </div>
          </div>
          <ShopForm onSaved={(id) => done("Shop added", id)} />
        </Card>
      )}

      {overview && overview.shops.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Your shops">
          {overview.shops.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={s.id === shopId}
              onClick={() => void load(s.id)}
              className={cn(
                "flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm transition",
                s.id === shopId ? "border-accent bg-accent/15 font-semibold text-text" : "border-line text-muted hover:border-line-strong hover:text-text",
              )}
            >
              {s.name}
              <span className="text-xs text-muted">{rupees(Math.max(0, s.balance))}</span>
            </button>
          ))}
          <Button variant="ghost" onClick={() => setSheet({ kind: "shop" })} className="px-3"><Plus size={16} aria-hidden="true" />Add shop</Button>
        </div>
      )}

      {shop && detail && (
        <section aria-label={`${shop.name} notebook`}>
          <Card className="flex flex-col gap-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-semibold">{shop.name}</h2>
                <p className="mt-1 text-sm text-muted">
                  {shop.balance > 0 && <>To pay: <b className="text-text">{rupees(shop.balance)}</b></>}
                  {shop.balance === 0 && (shop.entry_count > 0 ? "All paid. Nothing to pay right now." : "Nothing written yet.")}
                  {shop.balance < 0 && <>You've paid {rupees(-shop.balance)} extra.</>}
                  {shop.paid > 0 && shop.balance > 0 && <> · Bought {rupees(shop.bought)}, paid {rupees(shop.paid)}</>}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <IconButton label={`Rename ${shop.name}`} onClick={() => setSheet({ kind: "rename" })}><Pencil size={16} aria-hidden="true" /></IconButton>
                <IconButton label={`Delete ${shop.name}`} onClick={() => setSheet({ kind: "delete-shop" })}><Trash2 size={16} aria-hidden="true" /></IconButton>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => setSheet({ kind: "add" })}><Plus size={18} aria-hidden="true" />Add item</Button>
              <Button onClick={() => setSheet({ kind: "pay" })}><Wallet size={16} aria-hidden="true" />Pay</Button>
              <Button onClick={() => setSheet({ kind: "compare" })} disabled={shop.entry_count === 0}><Scale size={16} aria-hidden="true" />Compare</Button>
              <Button onClick={() => void share()} disabled={shop.entry_count === 0}><Share2 size={16} aria-hidden="true" />Share list</Button>
            </div>

            {detail.entries.length === 0 ? (
              <p className="text-sm text-muted">Tap "Add item" each time you take something on credit. Your list will build up here.</p>
            ) : (
              <ul className="flex flex-col">
                {detail.entries.map((line, i) => {
                  const newDay = i === 0 || detail.entries[i - 1].occurred_on !== line.occurred_on;
                  const paid = line.kind === "payment";
                  return (
                    <li key={line.id}>
                      {newDay && <p className={cn("pb-1 text-xs font-semibold tracking-wide text-muted uppercase", i > 0 && "pt-4")}>{dayHeading(line.occurred_on)}</p>}
                      <div className="flex items-center gap-3 border-b border-line py-3">
                        <span aria-hidden="true" className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", paid ? "bg-success/15 text-success" : "bg-ink-800 text-muted")}>
                          {paid ? <Check size={16} /> : <Store size={16} />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{paid ? "Paid to shop" : line.item ?? "Item"}</p>
                          <p className="text-xs text-muted">
                            Written {addedAt(line.created_at)}
                            {line.edited_at && <span className="ml-2 rounded-full border border-line px-1.5 py-0.5">edited</span>}
                            {line.in_money && <span className="ml-2">· also in My Money</span>}
                          </p>
                        </div>
                        <span className={cn("shrink-0 text-sm font-semibold tabular-nums", paid && "text-success")}>{paid ? "−" : ""}{rupees(line.amount)}</span>
                        <div className="flex shrink-0">
                          {!paid && <IconButton label={`Change ${line.item ?? "item"}, ${rupees(line.amount)}`} onClick={() => setSheet({ kind: "edit", line })}><Pencil size={15} aria-hidden="true" /></IconButton>}
                          <IconButton label={`Delete ${paid ? "payment" : line.item ?? "item"}, ${rupees(line.amount)}`} onClick={() => setSheet({ kind: "delete", line })}><Trash2 size={15} aria-hidden="true" /></IconButton>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="text-xs text-muted">This is your own record. It helps you check the shop's total; it is not a bill from the shop.</p>
          </Card>
        </section>
      )}

      {shop && sheet?.kind === "add" && (
        <Sheet title={`Add to ${shop.name}`} onClose={() => setSheet(null)}>
          <PurchaseForm shop={shop} onCancel={() => setSheet(null)} onSaved={(a) => { setAlert(a); done("Added to your udhaar"); }} />
        </Sheet>
      )}
      {shop && sheet?.kind === "edit" && (
        <Sheet title="Change item" onClose={() => setSheet(null)}>
          <PurchaseForm shop={shop} editing={sheet.line} onCancel={() => setSheet(null)} onSaved={(a) => { setAlert(a); done("Saved"); }} />
        </Sheet>
      )}
      {shop && sheet?.kind === "pay" && (
        <Sheet title={`Pay ${shop.name}`} onClose={() => setSheet(null)}>
          <PayForm shop={shop} onCancel={() => setSheet(null)} onSaved={() => done("Payment saved")} />
        </Sheet>
      )}
      {shop && sheet?.kind === "compare" && (
        <Sheet title="Compare with the shop" onClose={() => setSheet(null)}>
          <CompareForm shop={shop} onClose={() => setSheet(null)} />
        </Sheet>
      )}
      {sheet?.kind === "limit" && (
        <Sheet title="Monthly udhaar limit" onClose={() => setSheet(null)}>
          <LimitForm current={limit?.limit ?? null} onCancel={() => setSheet(null)} onSaved={() => { setAlert(null); done("Limit saved"); }} />
        </Sheet>
      )}
      {sheet?.kind === "shop" && (
        <Sheet title="Add a shop" onClose={() => setSheet(null)}>
          <ShopForm onCancel={() => setSheet(null)} onSaved={(id) => done("Shop added", id)} />
        </Sheet>
      )}
      {shop && sheet?.kind === "rename" && (
        <Sheet title="Rename shop" onClose={() => setSheet(null)}>
          <ShopForm editing={shop} onCancel={() => setSheet(null)} onSaved={() => done("Name saved")} />
        </Sheet>
      )}
      {sheet?.kind === "delete" && (
        <Sheet title="Delete this line?" onClose={() => setSheet(null)}>
          <Confirm
            text={sheet.line.kind === "payment"
              ? `This removes the payment of ${rupees(sheet.line.amount)}${sheet.line.in_money ? ", and the matching spending in My Money" : ""}.`
              : `This removes "${sheet.line.item ?? "Item"}" (${rupees(sheet.line.amount)}) from your list.`}
            action="Delete"
            onConfirm={() => void remove(`/udhaar/entries/${sheet.line.id}`, "Deleted")}
            onCancel={() => setSheet(null)}
          />
        </Sheet>
      )}
      {shop && sheet?.kind === "delete-shop" && (
        <Sheet title={`Delete ${shop.name}?`} onClose={() => setSheet(null)}>
          <Confirm
            text={`This deletes the shop and all ${shop.entry_count} lines in its notebook. Spending already added to My Money stays there. This cannot be undone.`}
            action="Delete shop"
            onConfirm={() => void remove(`/udhaar/shops/${shop.id}`, "Shop deleted", null)}
            onCancel={() => setSheet(null)}
          />
        </Sheet>
      )}
      {toast}
    </div>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:bg-ink-800 hover:text-text">
      {children}
    </button>
  );
}

function Confirm({ text, action, onConfirm, onCancel }: { text: string; action: string; onConfirm: () => void; onCancel: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{text}</p>
      <div className="flex flex-wrap gap-3">
        <Button variant="danger" disabled={busy} onClick={() => { setBusy(true); onConfirm(); }}>{busy ? "Deleting..." : action}</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}
