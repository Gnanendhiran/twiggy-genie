import React from "react";
import { ShoppingBag, Trash2, X } from "lucide-react";
import { DietDot } from "./Badges";
import DishPhoto from "./DishPhoto";

export default function CartSidebar({ cart, open, onClose, onUpdateQty, onClear, onPreview }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-forest-950/45 backdrop-blur-xs" onClick={onClose} />
      <aside className="relative bg-white w-full max-w-sm h-full flex flex-col shadow-2xl border-l border-stoneborder">
        <div className="px-6 py-5 border-b border-stoneborder flex items-center justify-between">
          <div>
            <h3 className="font-serif font-bold text-xl text-forest-950">Your Bag</h3>
            <p className="text-xs text-slate-500">
              {cart && !cart.empty ? `${cart.restaurant.name} • ETA ${cart.estimated_eta_minutes}m` : "Nothing added yet"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {cart && !cart.empty && (
              <button onClick={onClear} className="text-xs font-semibold text-chili-500 hover:underline flex items-center gap-1">
                <Trash2 className="w-3.5 h-3.5" /> Clear
              </button>
            )}
            <button onClick={onClose} className="p-2 rounded-full hover:bg-linen text-slate-500">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin p-5 space-y-3">
          {!cart || cart.empty ? (
            <div className="text-center py-20 text-slate-400">
              <ShoppingBag className="w-12 h-12 mx-auto mb-3 opacity-35" />
              <p className="font-semibold text-slate-600 text-sm">Your bag is empty</p>
              <p className="text-xs mt-1">Ask Genie or browse restaurants to add safe dishes.</p>
            </div>
          ) : (
            cart.items.map((it) => (
              <div key={it.dish_id} className="flex gap-3 p-3 rounded-2xl border border-stoneborder bg-alabaster">
                <DishPhoto name={it.name} className="w-16 h-16 shrink-0" rounded="rounded-xl" />
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between gap-2">
                    <span className="font-bold text-xs leading-snug truncate">{it.name}</span>
                    <span className="font-bold text-xs text-forest-900">₹{Number(it.line_total).toFixed(0)}</span>
                  </div>
                  <div className="mt-1"><DietDot vegType={it.veg_type} jain={it.jain_friendly} /></div>
                  <div className="mt-2 flex items-center justify-end">
                    <div className="inline-flex items-center border border-stoneborder rounded-lg overflow-hidden bg-white">
                      <button onClick={() => onUpdateQty(it.dish_id, it.quantity - 1)} className="w-7 h-7 font-bold hover:bg-linen text-forest-900">−</button>
                      <span className="px-2.5 text-xs font-bold">{it.quantity}</span>
                      <button onClick={() => onUpdateQty(it.dish_id, it.quantity + 1)} className="w-7 h-7 font-bold hover:bg-linen text-forest-900">+</button>
                    </div>
                  </div>
                  {!it.safety_ok && <p className="text-[11px] text-chili-600 font-medium mt-1">Blocked: {it.safety_issue}</p>}
                </div>
              </div>
            ))
          )}
        </div>

        {cart && !cart.empty && (
          <div className="border-t border-stoneborder p-5 bg-alabaster space-y-3">
            {cart.requires_extra_confirmation && (
              <div className="text-xs bg-saffron-50 border border-saffron-500/40 text-forest-950 rounded-xl p-2.5 font-medium">
                Above ₹2,000 — we'll ask for one extra confirmation before placing.
              </div>
            )}
            {!cart.requires_extra_confirmation && cart.exceeds_user_budget && (
              <div className="text-xs bg-saffron-50 border border-saffron-500/40 text-forest-950 rounded-xl p-2.5 font-medium">
                Exceeds your usual budget of ₹{cart.budget}.
              </div>
            )}
            <div className="text-xs space-y-1.5 text-slate-600">
              <div className="flex justify-between"><span>Item total</span><span>₹{cart.pricing.subtotal.toFixed(2)}</span></div>
              <div className="flex justify-between"><span>Delivery ({cart.restaurant.distance_km} km)</span><span>₹{cart.pricing.delivery_fee.toFixed(2)}</span></div>
              <div className="flex justify-between"><span>Platform fee</span><span>₹{cart.pricing.platform_fee.toFixed(2)}</span></div>
              <div className="flex justify-between"><span>GST (5%)</span><span>₹{cart.pricing.taxes_gst.toFixed(2)}</span></div>
              <div className="flex justify-between font-extrabold text-base text-forest-950 pt-2 border-t border-stoneborder">
                <span>To pay</span><span>₹{cart.pricing.total.toFixed(2)}</span>
              </div>
            </div>
            <button
              onClick={() => { onClose(); onPreview(); }}
              className="w-full py-3 rounded-xl bg-forest-900 hover:bg-forest-800 text-white font-semibold text-sm transition shadow-sm"
            >
              Review bill &amp; checkout →
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
