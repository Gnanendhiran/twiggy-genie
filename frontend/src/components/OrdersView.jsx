import React, { useState } from "react";
import { Check, ChevronDown, ChevronRight, FastForward, MapPin, RefreshCw, RotateCcw } from "lucide-react";
import { ORDER_STAGES } from "../lib/api";
import { DietDot } from "./Badges";
import DishPhoto from "./DishPhoto";

function formatTime(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export default function OrdersView({ orders, onRefresh, onSimulate, onCancel, onReorder }) {
  const [openTimeline, setOpenTimeline] = useState({});
  const toggleTl = (id) => setOpenTimeline((p) => ({ ...p, [id]: !p[id] }));

  return (
    <div className="max-w-5xl mx-auto px-5 sm:px-8 py-7 space-y-6">
      <div className="flex flex-wrap justify-between items-end gap-3">
        <div>
          <h1 className="font-serif font-bold text-3xl text-forest-950">Your orders</h1>
          <p className="text-sm text-slate-500 mt-1">Live status updates stream here and right into your Genie chat.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={onSimulate} className="px-3.5 py-2 rounded-full bg-white border border-stoneborder hover:bg-linen text-xs font-semibold flex items-center gap-1.5 shadow-sm">
            <FastForward className="w-3.5 h-3.5 text-saffron-600" /> Advance status (demo)
          </button>
          <button onClick={onRefresh} className="px-3.5 py-2 rounded-full bg-white border border-stoneborder hover:bg-linen text-xs font-semibold flex items-center gap-1.5 shadow-sm">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {!orders.length ? (
        <div className="bg-white border border-stoneborder rounded-3xl p-12 text-center text-sm text-slate-500 shadow-card">
          No orders yet. Ask Genie what you're craving to place your first safe order!
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((o) => {
            const cancelled = o.status === "CANCELLED";
            const idx = ORDER_STAGES.indexOf(o.status);
            const tlOpen = Boolean(openTimeline[o.order_id]);

            return (
              <div key={o.order_id} className="bg-white border border-stoneborder rounded-3xl p-6 shadow-card space-y-5">
                {/* Header */}
                <div className="flex flex-wrap justify-between items-start gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-serif font-bold text-xl text-forest-950">{o.restaurant_name}</h3>
                      <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-linen text-slate-500">#{o.order_id}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                      <MapPin className="w-3 h-3 text-chili-500 shrink-0" /> {o.delivery_address} • {o.distance_km} km
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold ${
                        cancelled
                          ? "bg-chili-100 text-chili-600"
                          : o.status === "DELIVERED"
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-saffron-100 text-forest-950"
                      }`}
                    >
                      {o.status.replace(/_/g, " ")}
                    </span>
                    {o.can_cancel && (
                      <button
                        onClick={() => onCancel(o.order_id)}
                        className="px-3 py-1 rounded-full bg-white border border-chili-500/40 text-chili-600 text-xs font-semibold hover:bg-chili-100"
                      >
                        Cancel
                      </button>
                    )}
                    {onReorder && o.items?.length > 0 && (
                      <button
                        onClick={() => onReorder(o)}
                        className="px-3 py-1 rounded-full bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> Reorder
                      </button>
                    )}
                  </div>
                </div>

                {/* Animated Progress Stepper */}
                {!cancelled ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-5 gap-2">
                      {ORDER_STAGES.map((st, i) => {
                        const done = i < idx;
                        const active = i === idx;
                        return (
                          <div key={st} className="space-y-1.5">
                            <div
                              className={`py-2 px-1 rounded-xl text-[10px] font-bold flex items-center justify-center gap-1 transition ${
                                done
                                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                  : active
                                  ? "bg-forest-900 text-white shadow-sm"
                                  : "bg-linen text-slate-400"
                              }`}
                            >
                              {done && <Check className="w-3 h-3 shrink-0" />}
                              <span className="truncate">{st.replace(/_/g, " ")}</span>
                            </div>
                            <div className={`h-1 rounded-full ${done ? "bg-emerald-600" : active ? "bg-saffron-500 animate-pulse" : "bg-stoneborder/60"}`} />
                          </div>
                        );
                      })}
                    </div>
                    {o.status !== "DELIVERED" && (
                      <p className="text-xs text-slate-500">
                        Estimated arrival in <strong className="text-forest-900">{o.eta_remaining_minutes} mins</strong>
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="p-3.5 rounded-2xl bg-chili-100/70 text-xs text-chili-600 font-medium">
                    Cancelled — Full refund of ₹{Number(o.refund_amount || 0).toFixed(2)} initiated.
                    {o.cancel_reason ? ` Reason: ${o.cancel_reason}` : ""}
                  </div>
                )}

                {/* Items with Thumbnails + Bill Breakdown */}
                <div className="grid md:grid-cols-[1.4fr_1fr] gap-4 pt-4 border-t border-stoneborder">
                  <div className="space-y-2">
                    {o.items.map((it) => (
                      <div key={it.dish_id} className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <DishPhoto name={it.name} className="w-10 h-10 shrink-0" rounded="rounded-lg" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-forest-950 truncate flex items-center gap-1.5">
                              <DietDot vegType={it.veg_type} jain={it.jain_friendly} />
                              <span>{it.quantity}× {it.name}</span>
                            </div>
                            <div className="text-[11px] text-slate-400">₹{Number(it.unit_price).toFixed(0)} each</div>
                          </div>
                        </div>
                        <span className="text-xs font-bold text-forest-900 shrink-0">₹{Number(it.line_total).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>

                  <div className="rounded-2xl bg-alabaster border border-stoneborder p-3.5 text-xs space-y-1 text-slate-600">
                    <div className="flex justify-between"><span>Subtotal</span><span>₹{o.pricing.subtotal.toFixed(2)}</span></div>
                    <div className="flex justify-between"><span>Delivery fee</span><span>₹{o.pricing.delivery_fee.toFixed(2)}</span></div>
                    <div className="flex justify-between"><span>Platform fee</span><span>₹{o.pricing.platform_fee.toFixed(2)}</span></div>
                    <div className="flex justify-between"><span>GST (5%)</span><span>₹{o.pricing.taxes_gst.toFixed(2)}</span></div>
                    <div className="flex justify-between font-extrabold text-sm text-forest-950 pt-1.5 border-t border-stoneborder">
                      <span>Total paid</span><span>₹{o.pricing.total.toFixed(2)}</span>
                    </div>
                  </div>
                </div>

                {/* Expandable Timestamped Event Timeline */}
                {o.timeline?.length > 0 && (
                  <div>
                    <button
                      onClick={() => toggleTl(o.order_id)}
                      className="text-xs font-semibold text-forest-900 flex items-center gap-1 hover:underline"
                    >
                      {tlOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      Order event history ({o.timeline.length})
                    </button>
                    {tlOpen && (
                      <div className="mt-2.5 pl-3 border-l-2 border-forest-700/20 space-y-2">
                        {o.timeline.map((ev, i) => (
                          <div key={i} className="text-xs">
                            <span className="font-bold text-forest-950">{ev.status.replace(/_/g, " ")}</span>{" "}
                            <span className="text-slate-400 font-mono text-[10.5px]">{formatTime(ev.timestamp)}</span>
                            <div className="text-slate-600">{ev.message}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
