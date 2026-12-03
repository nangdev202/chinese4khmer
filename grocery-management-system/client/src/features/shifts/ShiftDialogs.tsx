import type { CashShift, CashShiftDetail, CurrencyCode } from "@grocery/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Badge, Spinner } from "../../components/ui/Common";
import { CheckboxField, FormError, SelectField, TextAreaField, TextField } from "../../components/ui/Form";
import { Modal } from "../../components/ui/Modal";
import { useAppMutation } from "../../hooks/useForm";
import { shiftsApi } from "../../lib/api";
import { errorMessage } from "../../lib/api-client";
import { formatDateTime, formatKhr, formatMoney, formatUsd, humanize } from "../../lib/format";
import { deviceUuid } from "../pos/cart";

export const SHIFT_KEYS = [["shifts"], ["finance"], ["settings", "cash-accounts"], ["reports"]];

export function ShiftStatusBadge({ shift }: { shift: Pick<CashShift, "status" | "differenceKhr"> }) {
  if (shift.status === "OPEN") return <Badge tone="blue">Open</Badge>;
  if (!shift.differenceKhr) return <Badge tone="green">Balanced</Badge>;
  return (
    <Badge tone={shift.differenceKhr > 0 ? "amber" : "red"}>
      {shift.differenceKhr > 0 ? "Over" : "Short"} {formatKhr(Math.abs(shift.differenceKhr))}
    </Badge>
  );
}

const pair = (value: { khr: number; usd: number }) => (value.usd ? `${formatKhr(value.khr)} + ${formatUsd(value.usd)}` : formatKhr(value.khr));

// ─── Open ────────────────────────────────────────────────────────────────────

export function OpenShiftModal({ open, onClose, onOpened }: { open: boolean; onClose: () => void; onOpened?: (shift: CashShiftDetail) => void }) {
  const [khr, setKhr] = useState("");
  const [usd, setUsd] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mutation = useAppMutation(shiftsApi.open, { invalidate: SHIFT_KEYS, success: (s) => `Shift ${s.shiftNo} opened` });

  useEffect(() => {
    if (!open) return;
    setKhr("");
    setUsd("");
    setNotes("");
    setError(null);
  }, [open]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const shift = await mutation.mutateAsync({ openingFloatKhr: Number(khr || 0), openingFloatUsd: Number(usd || 0), deviceUuid: deviceUuid(), notes: notes || null });
      onOpened?.(shift);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Open till shift" description="Count the float in the drawer before your first sale" size="sm">
      <form className="form-stack" onSubmit={submit}>
        <FormError message={error} />
        <div className="form-grid">
          <TextField label="Riel in drawer" type="number" min={0} step="100" required value={khr} onChange={(e) => setKhr(e.target.value)} autoFocus placeholder="0" />
          <TextField label="Dollars in drawer" type="number" min={0} step="0.01" value={usd} onChange={(e) => setUsd(e.target.value)} placeholder="0.00" optional />
        </div>
        <TextField label="Note" optional maxLength={255} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Morning shift" />
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={mutation.isPending}>
            Open shift
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Pay in / pay out ────────────────────────────────────────────────────────

export function ShiftCashModal({ direction, onClose }: { direction: "IN" | "OUT" | null; onClose: () => void }) {
  const [currencyCode, setCurrencyCode] = useState<CurrencyCode>("KHR");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mutation = useAppMutation(shiftsApi.cash, { invalidate: SHIFT_KEYS, success: direction === "OUT" ? "Pay-out recorded" : "Pay-in recorded" });

  useEffect(() => {
    if (!direction) return;
    setCurrencyCode("KHR");
    setAmount("");
    setDescription("");
    setError(null);
  }, [direction]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await mutation.mutateAsync({ direction: direction!, currencyCode, amount: Number(amount), description });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Modal open={!!direction} onClose={onClose} title={direction === "OUT" ? "Pay out from drawer" : "Pay into drawer"} description={direction === "OUT" ? "Cash taken out during the shift, e.g. paying a delivery" : "Cash added during the shift, e.g. more float"} size="sm">
      <form className="form-stack" onSubmit={submit}>
        <FormError message={error} />
        <div className="form-grid">
          <SelectField label="Currency" value={currencyCode} onChange={(e) => setCurrencyCode(e.target.value as CurrencyCode)}>
            <option value="KHR">Riel (៛)</option>
            <option value="USD">Dollars ($)</option>
          </SelectField>
          <TextField label="Amount" type="number" min={0} step={currencyCode === "USD" ? "0.01" : "100"} required value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </div>
        <TextField label="Reason" required maxLength={255} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={direction === "OUT" ? "e.g. Ice delivery" : "e.g. Extra change from the safe"} />
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={mutation.isPending}>
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Close ───────────────────────────────────────────────────────────────────

export function CloseShiftModal({ shift, onClose, onClosed }: { shift: CashShift | null; onClose: () => void; onClosed?: (shift: CashShiftDetail) => void }) {
  const [khr, setKhr] = useState("");
  const [usd, setUsd] = useState("");
  const [notes, setNotes] = useState("");
  const [postDifference, setPostDifference] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mutation = useAppMutation((input: { id: string; countedKhr: number; countedUsd: number; notes: string | null; postDifference: boolean }) => shiftsApi.close(input.id, input), {
    invalidate: SHIFT_KEYS,
    success: (s) => `Shift ${s.shiftNo} closed`,
  });

  useEffect(() => {
    if (!shift) return;
    setKhr("");
    setUsd("");
    setNotes("");
    setPostDifference(true);
    setError(null);
  }, [shift]);

  if (!shift) return <Modal open={false} onClose={onClose} title="" children={null} />;
  const countedKhr = Number(khr || 0);
  const countedUsd = Number(usd || 0);
  const diffKhr = countedKhr - shift.expected.khr;
  const diffUsd = countedUsd - shift.expected.usd;
  const entered = khr !== "";

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const closed = await mutation.mutateAsync({ id: shift!.id, countedKhr, countedUsd, notes: notes || null, postDifference });
      onClosed?.(closed);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Modal open={!!shift} onClose={onClose} title={`Close ${shift.shiftNo}`} description={`${shift.cashier.name} · opened ${formatDateTime(shift.openedAt)}`} size="sm">
      <form className="form-stack" onSubmit={submit}>
        <FormError message={error} />
        <div className="detail-grid">
          <div>
            <span>Expected riel</span>
            <strong>{formatKhr(shift.expected.khr)}</strong>
          </div>
          <div>
            <span>Expected dollars</span>
            <strong>{formatUsd(shift.expected.usd)}</strong>
          </div>
        </div>
        <div className="form-grid">
          <TextField label="Counted riel" type="number" min={0} step="100" required value={khr} onChange={(e) => setKhr(e.target.value)} autoFocus />
          <TextField label="Counted dollars" type="number" min={0} step="0.01" value={usd} onChange={(e) => setUsd(e.target.value)} placeholder="0.00" />
        </div>
        {entered && (
          <div className={`alert ${diffKhr === 0 && diffUsd === 0 ? "alert-success" : "alert-warning"}`}>
            <span>
              {diffKhr === 0 && diffUsd === 0
                ? "The drawer balances."
                : [diffKhr !== 0 && `${diffKhr > 0 ? "Over" : "Short"} ${formatKhr(Math.abs(diffKhr))}`, diffUsd !== 0 && `${diffUsd > 0 ? "over" : "short"} ${formatUsd(Math.abs(diffUsd))}`].filter(Boolean).join(", ")}
            </span>
          </div>
        )}
        <CheckboxField label="Post the difference to the cash accounts" hint="Keeps the drawer account balance equal to what was counted" checked={postDifference} onChange={(e) => setPostDifference(e.target.checked)} />
        <TextAreaField label="Closing note" optional maxLength={255} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button button-primary" disabled={mutation.isPending}>
            Close shift
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Detail ──────────────────────────────────────────────────────────────────

export function ShiftSummary({ shift }: { shift: CashShiftDetail }) {
  return (
    <>
      <div className="detail-grid">
        <div>
          <span>Status</span>
          <strong>
            <ShiftStatusBadge shift={shift} />
          </strong>
        </div>
        <div>
          <span>Sales</span>
          <strong>
            {formatKhr(shift.salesKhr)} <small className="muted">· {shift.saleCount}</small>
          </strong>
        </div>
        <div>
          <span>Opening float</span>
          <strong>{pair(shift.openingFloat)}</strong>
        </div>
        <div>
          <span>{shift.status === "OPEN" ? "Expected in drawer now" : "Expected at close"}</span>
          <strong>{pair(shift.expected)}</strong>
        </div>
        {shift.counted && (
          <div>
            <span>Counted</span>
            <strong>{pair(shift.counted)}</strong>
          </div>
        )}
        <div>
          <span>Credit sales</span>
          <strong>{formatKhr(shift.creditSalesKhr)}</strong>
        </div>
        <div>
          <span>Returns</span>
          <strong>{formatKhr(shift.returnsKhr)}</strong>
        </div>
        <div>
          <span>Voided sales</span>
          <strong>{shift.voidedCount}</strong>
        </div>
        {shift.device && (
          <div>
            <span>Till</span>
            <strong>{shift.device}</strong>
          </div>
        )}
        {shift.closedAt && (
          <div>
            <span>Closed</span>
            <strong>
              {formatDateTime(shift.closedAt)}
              {shift.closedBy && shift.closedBy !== shift.cashier.name && <small className="muted"> by {shift.closedBy}</small>}
            </strong>
          </div>
        )}
        {(shift.openingNotes || shift.closingNotes) && (
          <div className="span-2">
            <span>Notes</span>
            <strong>{[shift.openingNotes, shift.closingNotes].filter(Boolean).join(" · ")}</strong>
          </div>
        )}
      </div>
      <div className="report-grid section-gap">
        <div>
          <h3 className="section-title">Payments taken</h3>
          <ul className="plain-list">
            {shift.payments.map((p) => (
              <li key={`${p.method}-${p.currencyCode}`}>
                <span>
                  {p.method} <small className="muted">· {p.count}</small>
                </span>
                <strong>{formatMoney(p.amount, p.currencyCode)}</strong>
              </li>
            ))}
            {shift.payments.length === 0 && <li className="muted">No payments yet.</li>}
          </ul>
        </div>
        <div>
          <h3 className="section-title">Drawer movements</h3>
          <ul className="plain-list">
            {shift.drawer.map((d) => (
              <li key={`${d.type}-${d.direction}-${d.currencyCode}`}>
                <span>{humanize(d.type)}</span>
                <strong className={d.direction === "OUT" ? "text-negative" : "text-positive"}>
                  {d.direction === "OUT" ? "−" : "+"} {formatMoney(d.amount, d.currencyCode)}
                </strong>
              </li>
            ))}
            {shift.drawer.length === 0 && <li className="muted">No cash movements yet.</li>}
          </ul>
        </div>
      </div>
    </>
  );
}

export function ShiftDetailModal({ shiftId, onClose, onCloseShift }: { shiftId: string | null; onClose: () => void; onCloseShift?: (shift: CashShiftDetail) => void }) {
  const detail = useQuery({ queryKey: ["shifts", "detail", shiftId], queryFn: () => shiftsApi.get(shiftId!), enabled: !!shiftId });
  const shift = detail.data;
  return (
    <Modal open={!!shiftId} onClose={onClose} title={shift ? shift.shiftNo : "Shift"} description={shift ? `${shift.cashier.name} · opened ${formatDateTime(shift.openedAt)}` : undefined} size="lg">
      {detail.isPending && <Spinner />}
      {detail.error && <div className="alert alert-error">{errorMessage(detail.error)}</div>}
      {shift && (
        <>
          <ShiftSummary shift={shift} />
          {onCloseShift && shift.status === "OPEN" && (
            <div className="form-actions">
              <button type="button" className="button button-primary" onClick={() => onCloseShift(shift)}>
                Count and close
              </button>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
