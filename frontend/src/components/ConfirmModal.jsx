import React, { useEffect, useState } from "react";
import { ShieldAlert, X } from "lucide-react";

export default function ConfirmModal({ preview, onClose, onConfirm }) {
  const [above2000, setAbove2000] = useState(false);
  const [overBudget, setOverBudget] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setAbove2000(false);
    setOverBudget(false);
  }, [preview?.confirmation_id]);

  if (!preview) return null;
  const p = preview.pricing;

  const submit = async () => {
    setSubmitting(true);
    try {
      await onConfirm({
        confirmation_id: preview.confirmation_id,
        confirm_above_2000: above2000,
        confirm_over_budget: overBudget || above2000,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-forest-950/55 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-stoneborder">
        <div className="flex justify-between items-start mb-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-saffron-600">Nothing charged yet</div>
            <h3 className="font-serif font-bold text-2xl text-forest-950">Confirm your order</h3>
            <p className="text-xs text-slate-500 mt-0.5">{preview.restaurant.name} • ETA {preview.estimated_eta_minutes} mins</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-linen text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-alabaster border border-stoneborder rounded-2xl p-3.5 space-y-2 mb-4">
          {preview.items.map((it) => (
            <div key={it.dish_id} className="flex justify-between text-sm">
              <span>{it.quantity}× {it.name}</span>
              <strong>₹{it.line_total.toFixed(2)}</strong>
            </div>
          ))}
        </div>

        <div className="text-xs space-y-1.5 text-slate-600 mb-4">
          <div className="flex justify-between"><span>Item total</span><span>₹{p.subtotal.toFixed(2)}</span></div>
          <div className="flex justify-between"><span>Delivery fee</span><span>₹{p.delivery_fee.toFixed(2)}</span></div>
          <div className="flex justify-between"><span>Platform fee</span><span>₹{p.platform_fee.toFixed(2)}</span></div>
          <div className="flex justify-between"><span>GST (5%)</span><span>₹{p.taxes_gst.toFixed(2)}</span></div>
          <div className="flex justify-between font-extrabold text-base text-forest-950 pt-2 border-t border-stoneborder">
            <span>Grand Total</span><span>₹{p.total.toFixed(2)}</span>
          </div>
        </div>

        <div className="space-y-2 mb-4 text-xs">
          <div>
            <span className="font-semibold text-slate-500 block mb-1">Delivering to</span>
            <div className="bg-linen px-3 py-2 rounded-xl font-medium">{preview.delivery_address}</div>
          </div>
          <div className="text-[11px] text-slate-400">
            Confirmation ref: <code className="font-mono text-forest-900">{preview.confirmation_id}</code> (expires in {Math.round(preview.ttl_seconds / 60)} min)
          </div>
        </div>

        {preview.requires_extra_confirmation && (
          <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-saffron-50 border border-saffron-500/40 text-xs text-forest-950 mb-3 cursor-pointer">
            <input type="checkbox" checked={above2000} onChange={(e) => setAbove2000(e.target.checked)} className="mt-0.5 accent-forest-900" />
            <span><ShieldAlert className="w-3.5 h-3.5 inline mr-1 text-saffron-600" /><strong>Extra check (over ₹2,000):</strong> I explicitly confirm placing this order of ₹{p.total.toFixed(2)}.</span>
          </label>
        )}

        {preview.exceeds_user_budget && !preview.requires_extra_confirmation && (
          <label className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-saffron-50 border border-saffron-500/40 text-xs text-forest-950 mb-3 cursor-pointer">
            <input type="checkbox" checked={overBudget} onChange={(e) => setOverBudget(e.target.checked)} className="mt-0.5 accent-forest-900" />
            <span><strong>Budget check:</strong> I approve going above my usual budget of ₹{preview.budget}.</span>
          </label>
        )}

        <div className="flex gap-2.5 mt-4">
          <button onClick={onClose} className="flex-1 py-3 rounded-xl border border-stoneborder font-semibold text-sm hover:bg-linen">Back</button>
          <button
            disabled={submitting || (preview.requires_extra_confirmation && !above2000) || (preview.exceeds_user_budget && !preview.requires_extra_confirmation && !overBudget)}
            onClick={submit}
            className="flex-[2] py-3 rounded-xl bg-forest-900 hover:bg-forest-800 text-white font-semibold text-sm disabled:opacity-50 transition"
          >
            {submitting ? "Placing order…" : "Yes, place order"}
          </button>
        </div>
      </div>
    </div>
  );
}
