import React from "react";
import { FastForward, RefreshCw } from "lucide-react";
import { ORDER_STAGES } from "../lib/api";

export default function OrdersView({ orders, onRefresh, onSimulate, onCancel }) {
  return (
    <div className="max-w-5xl mx-auto px-5 sm:px-8 py-7 space-y-6">
      <div className="flex flex-wrap justify-between items-end gap-3">
        <div>
          <h1 className="font-serif font-bold text-3xl text-forest-950">Your orders</h1>
          <p className="text-sm text-slate-500 mt-1">Updates stream live here and straight into your Genie chat.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onSimulate} className="px-3.5 py-2 rounded-full bg-white border border-stoneborder hover:bg-linen text-xs font-semibold flex items-center gap-1.5">
            <FastForward className="w-3.5 h-3.5 text-saffron-600" /> Advance status (demo)
          </button>
          <button onClick={onRefresh} className="px-3.5 py-2 rounded-full bg-white border border-stoneborder hover:bg-linen text-xs font-semibold flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {!orders.length ? (
        <div className="bg-white border border-stoneborder rounded-3xl p-10 text-center text-sm text-slate-500">
          No orders yet. Tell Genie what you're craving to place your first safe order!
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => {
            const cancelled = o.status === "CANCELLED";
            const idx = ORDER_STAGES.indexOf(o.status);
            return (
              <div key={o.order_id} className="bg-white border border-stoneborder rounded-3xl p-6 shadow-card space-y-4">
                <div className="flex flex-wrap justify-between items-start gap-2">
                  <div>
                    <h3 className="font-serif font-bold text-xl text-forest-950">
                      {o.restaurant_name} <span className="text-xs font-mono font-normal text-slate-400">#{o.order_id}</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">{o.delivery_address} • Paid <strong>₹{o.pricing.total.toFixed(2)}</strong></p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold ${cancelled ? "bg-chili-100 text-chili-600" : o.status === "DELIVERED" ? "bg-emerald-50 text-emerald-800" : "bg-saffron-100 text-forest-950"}`}>
                      {o.status.replace(/_/g, " ")}
                    </span>
                    {o.can_cancel && (
                      <button onClick={() => onCancel(o.order_id)} className="px-3 py-1 rounded-full bg-white border border-chili-500/40 text-chili-600 text-xs font-semibold hover:bg-chili-100">
                        Cancel
                      </button>
                    )}
                  </div>
                </div>

                {!cancelled ? (
                  <>
                    <div className="grid grid-cols-5 gap-1.5">
                      {ORDER_STAGES.map((st, i) => (
                        <div key={st} className={`text-center py-2.5 px-1 rounded-xl text-[10px] font-bold transition ${i < idx ? "bg-emerald-50 text-emerald-800" : i === idx ? "bg-forest-900 text-white shadow-sm" : "bg-linen text-slate-400"}`}>
                          {st.replace(/_/g, " ")}
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-slate-500">Estimated arrival in <strong className="text-forest-900">{o.eta_remaining_minutes} mins</strong></p>
                  </>
                ) : (
                  <div className="p-3 rounded-2xl bg-chili-100/70 text-xs text-chili-600 font-medium">
                    Cancelled — Full refund of ₹{Number(o.refund_amount || 0).toFixed(2)} initiated.
                  </div>
                )}

                <div className="text-xs text-slate-600 pt-3 border-t border-stoneborder">
                  {o.items.map((it) => `${it.quantity}× ${it.name}`).join(" • ")}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
