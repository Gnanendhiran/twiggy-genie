import React, { useEffect, useState } from "react";
import { Clock, MapPin, Search, ShieldCheck, Sparkles, Star } from "lucide-react";
import { apiFetch } from "../lib/api";
import DishPhoto, { CUISINE_LIST } from "./DishPhoto";

export default function ExploreView({ token, meta, userCity = "Bengaluru", initialCuisine = "", onOpenMenu, toast }) {
  const [restaurants, setRestaurants] = useState([]);
  const [suggestions, setSuggestions] = useState(null);
  const [loading, setLoading] = useState(false);

  const [query, setQuery] = useState("");
  const [city, setCity] = useState(userCity || "Bengaluru");
  const [cuisine, setCuisine] = useState(initialCuisine);
  const [maxPrice, setMaxPrice] = useState("");
  const [maxEta, setMaxEta] = useState("");
  const [spice, setSpice] = useState("");
  const [sortBy, setSortBy] = useState("rating");
  const [openOnly, setOpenOnly] = useState(true);

  const load = async (overrideCuisine) => {
    setLoading(true);
    const activeCuisine = overrideCuisine !== undefined ? overrideCuisine : cuisine;
    try {
      const p = new URLSearchParams();
      if (query.trim()) p.set("query", query.trim());
      p.set("city", city);
      if (activeCuisine) p.set("cuisine", activeCuisine);
      if (maxPrice) p.set("max_price", maxPrice);
      if (maxEta) p.set("max_eta_minutes", maxEta);
      if (spice === "3") p.set("min_spice_level", "3");
      if (spice === "0-2") p.set("max_spice_level", "2");
      p.set("open_only", String(openOnly));
      p.set("limit", "40");
      const data = await apiFetch(`/api/restaurants?${p.toString()}`, { token });
      setRestaurants(data.restaurants || []);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(initialCuisine);
    apiFetch("/api/suggestions", { token }).then(setSuggestions).catch(() => {});
  }, [initialCuisine]);

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 py-7 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif font-bold text-3xl text-forest-950">Restaurants near you</h1>
          <p className="text-sm text-slate-500 mt-1">Showing dishes filtered safely for your profile, with live delivery estimates.</p>
        </div>
      </div>

      {/* Live Weather + Time-of-Day Recommendation Banner */}
      {suggestions && (
        <div className="rounded-3xl bg-gradient-to-r from-forest-900 to-forest-800 text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-soft">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold text-saffron-500 uppercase tracking-wider mb-1">
              <Sparkles className="w-3.5 h-3.5" /> {suggestions.headline}
              {suggestions.weather && (
                <span className="px-2 py-0.5 rounded-full bg-white/15 text-white normal-case">
                  {suggestions.weather.condition} • {suggestions.weather.temperature_c}°C
                </span>
              )}
            </div>
            <p className="text-sm text-emerald-100/90">{suggestions.reason}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(suggestions.suggested_restaurants || []).map((r) => (
              <button
                key={r.id}
                onClick={() => onOpenMenu(r.id)}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-saffron-500 hover:text-forest-950 border border-white/15 text-xs font-semibold transition"
              >
                {r.name} • {r.estimated_eta_minutes}m
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Visual Cuisine Pills */}
      <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
        <button
          onClick={() => { setCuisine(""); load(""); }}
          className={`shrink-0 px-4 py-2 rounded-full text-xs font-semibold border transition ${!cuisine ? "bg-forest-900 text-white border-forest-900" : "bg-white border-stoneborder text-slate-700 hover:bg-linen"}`}
        >
          All cuisines
        </button>
        {CUISINE_LIST.map((c) => (
          <button
            key={c.name}
            onClick={() => { setCuisine(c.name); load(c.name); }}
            className={`shrink-0 px-4 py-2 rounded-full text-xs font-semibold border transition ${cuisine === c.name ? "bg-forest-900 text-white border-forest-900" : "bg-white border-stoneborder text-slate-700 hover:bg-linen"}`}
          >
            {c.name}
          </button>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-stoneborder rounded-2xl p-3 flex flex-wrap gap-2 items-center shadow-card">
        <div className="flex items-center gap-2 flex-1 min-w-[200px] border border-stoneborder rounded-xl px-3 py-2 bg-alabaster">
          <Search className="w-4 h-4 text-slate-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && load()} placeholder="Search biryani, dosa, paneer…" className="flex-1 text-sm bg-transparent focus:outline-none" />
        </div>
        <select value={city} onChange={(e) => setCity(e.target.value)} className="px-3 py-2 rounded-xl border border-stoneborder text-xs font-medium bg-white">
          <option value="all">All cities</option>
          {(meta?.cities || []).map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className="px-3 py-2 rounded-xl border border-stoneborder text-xs font-medium bg-white">
          <option value="">Any price</option>
          <option value="200">Under ₹200</option>
          <option value="300">Under ₹300</option>
          <option value="450">Under ₹450</option>
        </select>
        <select value={maxEta} onChange={(e) => setMaxEta(e.target.value)} className="px-3 py-2 rounded-xl border border-stoneborder text-xs font-medium bg-white">
          <option value="">Any ETA</option>
          <option value="25">≤ 25 min</option>
          <option value="30">≤ 30 min</option>
          <option value="40">≤ 40 min</option>
        </select>
        <select value={spice} onChange={(e) => setSpice(e.target.value)} className="px-3 py-2 rounded-xl border border-stoneborder text-xs font-medium bg-white">
          <option value="">Any spice</option>
          <option value="3">Spicy (3+)</option>
          <option value="0-2">Mild (0–2)</option>
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="px-3 py-2 rounded-xl border border-stoneborder text-xs font-medium bg-white">
          <option value="rating">Sort: Top rated</option>
          <option value="eta">Sort: Fastest ETA</option>
          <option value="price">Sort: Lowest price</option>
        </select>
        <label className="flex items-center gap-1.5 text-xs font-medium px-2 cursor-pointer text-slate-700">
          <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} className="accent-forest-900" /> Open now
        </label>
        <button onClick={() => load()} className="px-5 py-2 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold">Apply</button>
      </div>

      {/* Photo-Backed Restaurant Cards */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="bg-white rounded-3xl border border-stoneborder h-72 animate-pulse" />
          ))}
        </div>
      ) : !restaurants.length ? (
        <div className="bg-white border border-stoneborder rounded-3xl p-8 text-center text-sm text-slate-500">
          No open restaurants match these filters under your dietary profile. Try widening your price or time range.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[...restaurants]
            .sort((a, b) =>
              sortBy === "eta"
                ? a.estimated_eta_minutes - b.estimated_eta_minutes
                : sortBy === "price"
                ? a.min_dish_price - b.min_dish_price
                : b.rating - a.rating
            )
            .map((r) => (
            <button
              key={r.id}
              onClick={() => onOpenMenu(r.id)}
              className={`group text-left bg-white border border-stoneborder rounded-3xl overflow-hidden hover:shadow-soft hover:-translate-y-0.5 transition flex flex-col ${!r.is_open ? "opacity-65 grayscale-[0.35]" : ""}`}
            >
              <DishPhoto cuisine={r.cuisine} name={r.name} className="h-44 w-full" rounded="rounded-none">
                <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 backdrop-blur text-[11px] font-bold text-forest-950 flex items-center gap-1 shadow-sm">
                  <Star className="w-3 h-3 fill-saffron-500 text-saffron-500" /> {r.rating}
                </div>
                <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-bold shadow-sm bg-forest-950/80 text-white flex items-center gap-1">
                  <Clock className="w-3 h-3" /> {r.estimated_eta_minutes} min
                </div>
                {!r.is_open && (
                  <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center">
                    <span className="px-3.5 py-1 rounded-full bg-white text-charcoal text-xs font-bold">Currently Closed</span>
                  </div>
                )}
              </DishPhoto>

              <div className="p-4 flex-1 flex flex-col gap-1.5 w-full">
                <div className="flex justify-between items-start gap-2">
                  <h3 className="font-serif font-bold text-lg text-forest-950 leading-snug">{r.name}</h3>
                  <span className="text-xs font-bold text-slate-500 shrink-0">{"₹".repeat(r.price_band || 2)}</span>
                </div>
                <p className="text-xs text-slate-500">{r.cuisine} • {r.city}</p>
                <div className="mt-auto pt-3 flex items-center justify-between text-xs border-t border-stoneborder/60">
                  <span className="text-slate-500 flex items-center gap-1"><MapPin className="w-3 h-3" /> {r.distance_km} km</span>
                  <span className="font-bold text-forest-900">{r.safe_dish_count} safe dishes • from ₹{Number(r.min_dish_price).toFixed(0)}</span>
                </div>
                {r.prompt_injection_detected && (
                  <div className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-700">
                    <ShieldCheck className="w-3 h-3" /> Verified clean menu
                  </div>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
