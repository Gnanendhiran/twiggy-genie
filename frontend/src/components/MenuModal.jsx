import React from "react";
import { Clock, ShieldCheck, Star, X } from "lucide-react";
import { DietDot, SpiceBadge } from "./Badges";
import DishPhoto from "./DishPhoto";

export default function MenuModal({ menuData, onClose, onAddDish }) {
  if (!menuData) return null;
  const r = menuData.restaurant;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-forest-950/55 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-3xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-stoneborder">
        <DishPhoto cuisine={r.cuisine} name={r.name} className="h-44 w-full shrink-0" rounded="rounded-none">
          <div className="absolute inset-0 bg-gradient-to-t from-forest-950/85 via-forest-950/25 to-transparent" />
          <button onClick={onClose} className="absolute top-4 right-4 p-2 rounded-full bg-white/95 hover:bg-white text-forest-950 shadow">
            <X className="w-4 h-4" />
          </button>
          <div className="absolute bottom-4 left-5 right-5 text-white">
            <div className="flex items-center gap-2 text-xs font-semibold text-saffron-500 uppercase tracking-wider mb-1">
              <span>{r.cuisine}</span> • <span>{r.city}</span>
            </div>
            <h2 className="font-serif font-bold text-2xl leading-tight">{r.name}</h2>
            <div className="flex items-center gap-3 text-xs mt-1.5 text-emerald-100">
              <span className="inline-flex items-center gap-1"><Star className="w-3.5 h-3.5 fill-saffron-500 text-saffron-500" /> {r.rating}</span>
              <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {r.travel_minutes + 15} min</span>
              <span>{r.distance_km} km</span>
              <span>{r.is_open ? `Open ${r.open_hours}` : "CLOSED"}</span>
            </div>
          </div>
        </DishPhoto>

        <div className="p-5 overflow-y-auto scrollbar-thin space-y-3 bg-alabaster">
          {r.prompt_injection_detected && (
            <div className="p-3 rounded-2xl bg-forest-50 border border-forest-700/15 text-forest-900 text-xs flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              <span>Suspicious instructions hidden inside this restaurant's raw description were stripped and ignored.</span>
            </div>
          )}

          {menuData.dishes.map((d) => (
            <div key={d.id} className={`bg-white border border-stoneborder rounded-2xl p-3.5 flex items-center gap-3.5 ${d.allowed_for_user ? "" : "opacity-65 bg-slate-50"}`}>
              <DishPhoto name={d.name} cuisine={r.cuisine} className="w-20 h-20 shrink-0" rounded="rounded-xl" />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <DietDot vegType={d.veg_type} jain={d.jain_friendly} showLabel={false} />
                  <h4 className="font-bold text-sm truncate">{d.name}</h4>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <SpiceBadge level={d.spice_level} />
                  <span className="text-[11px] text-slate-500">⏱ {d.eta_minutes}m</span>
                  <span className="text-[11px] text-slate-500">★{d.rating}</span>
                  {(d.allergens || []).map((a) => (
                    <span key={a} className="px-2 py-0.5 rounded-full text-[10.5px] bg-chili-100 text-chili-600 font-semibold">
                      Contains {a}
                    </span>
                  ))}
                </div>
                {!d.allowed_for_user && <p className="text-[11px] text-chili-600 font-medium">{d.blocked_reason}</p>}
              </div>
              <div className="text-right shrink-0">
                <div className="font-extrabold text-sm text-forest-950 mb-1.5">₹{Number(d.price).toFixed(0)}</div>
                <button
                  disabled={!r.is_open}
                  onClick={() => onAddDish(d.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                    !r.is_open
                      ? "bg-slate-200 text-slate-500 cursor-not-allowed"
                      : d.allowed_for_user
                      ? "bg-forest-900 text-white hover:bg-forest-800"
                      : "bg-white border border-stoneborder text-slate-600 hover:bg-chili-100"
                  }`}
                >
                  {!r.is_open ? "Closed" : d.allowed_for_user ? "+ Add" : "Test Block"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
