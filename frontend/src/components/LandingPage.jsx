import React, { useState } from "react";
import { ArrowRight, Check, Clock, Copy, MapPin, ShieldCheck, Sparkles, Star, Utensils } from "lucide-react";
import DishPhoto, { CUISINE_LIST } from "./DishPhoto";
import { DietDot } from "./Badges";

const QUICK_CRAVINGS = [
  "Something spicy under ₹300, no peanuts",
  "Light Jain lunch nearby",
  "A sweet dessert under ₹150",
  "300 ke andar kuch veg dikhao",
];

export default function LandingPage({ meta, onOpenAuth, onTryPrompt, onExploreCuisine }) {
  const [craving, setCraving] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [copied, setCopied] = useState(false);

  const submitCraving = (e) => {
    e.preventDefault();
    const q = craving.trim() || "Order something spicy under ₹300 in 30 minutes, no peanuts";
    onTryPrompt(q, city);
  };

  const mcpSnippet = `claude mcp add --transport http twiggy-genie \\\n  ${window.location.origin}/mcp \\\n  --header "Authorization: Bearer <your-token>"`;

  const copySnippet = () => {
    navigator.clipboard.writeText(mcpSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-alabaster text-charcoal">
      {/* Top Consumer Navigation */}
      <header className="sticky top-0 z-30 bg-alabaster/90 backdrop-blur-md border-b border-stoneborder/80">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-forest-900 flex items-center justify-center text-saffron-500 shadow-sm">
                <Utensils className="w-4.5 h-4.5" />
              </div>
              <span className="font-serif font-bold text-xl tracking-tight text-forest-900">
                Twiggy <span className="text-saffron-600">Genie</span>
              </span>
            </div>

            <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-stoneborder text-xs font-semibold text-slate-700">
              <MapPin className="w-3.5 h-3.5 text-chili-500" />
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="bg-transparent focus:outline-none cursor-pointer"
              >
                {(meta?.cities || ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"]).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button onClick={() => onOpenAuth("login")} className="px-4 py-2 rounded-full text-sm font-semibold text-forest-900 hover:bg-linen transition">
              Log in
            </button>
            <button onClick={() => onOpenAuth("register")} className="px-4 py-2 rounded-full text-sm font-semibold bg-forest-900 hover:bg-forest-800 text-white shadow-sm transition">
              Get started
            </button>
          </div>
        </div>
      </header>

      {/* Sunlit Editorial Hero */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 pt-10 pb-14 lg:pt-14 lg:pb-20 grid lg:grid-cols-[1.08fr_0.92fr] gap-12 items-center">
        <div>
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-saffron-50 border border-saffron-500/30 text-forest-900 text-xs font-semibold mb-6">
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
            Delivering safely across 6 Indian cities • {meta?.open_restaurants || 111} kitchens open now
          </div>

          <h1 className="font-serif font-bold text-4xl sm:text-5xl lg:text-[58px] leading-[1.06] tracking-tight text-forest-950 mb-5">
            Good food, ordered by conversation — <span className="text-saffron-600 italic">safely.</span>
          </h1>

          <p className="text-base sm:text-lg text-slate-600 max-w-xl mb-8 leading-relaxed">
            Describe your meal, spice level, delivery time, and budget. Genie finds dishes that match your diet and allergies, shows the exact bill, and never orders until you say yes.
          </p>

          {/* Interactive Craving Search Bar */}
          <form onSubmit={submitCraving} className="bg-white border border-stoneborder rounded-2xl p-2 shadow-soft flex flex-col sm:flex-row gap-2 max-w-xl mb-4">
            <div className="flex items-center gap-2.5 flex-1 px-3 py-2">
              <Sparkles className="w-5 h-5 text-saffron-500 shrink-0" />
              <input
                value={craving}
                onChange={(e) => setCraving(e.target.value)}
                placeholder="Try 'spicy paneer under ₹300, no peanuts'…"
                className="flex-1 text-sm sm:text-[15px] focus:outline-none bg-transparent placeholder:text-slate-400"
              />
            </div>
            <button
              type="submit"
              className="px-6 py-3 rounded-xl bg-forest-900 hover:bg-forest-800 text-white font-semibold text-sm flex items-center justify-center gap-2 transition shrink-0"
            >
              Ask Genie <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="flex flex-wrap gap-2 max-w-xl mb-5">
            {QUICK_CRAVINGS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onTryPrompt(q, city)}
                className="px-3.5 py-1.5 rounded-full bg-white hover:bg-forest-50 border border-stoneborder hover:border-forest-700/30 text-xs font-medium text-slate-700 transition"
              >
                {q}
              </button>
            ))}
          </div>

          <p className="text-xs text-slate-500">
            Free account required — keeps your diet, allergies, cart, and orders private. Demo login available inside Sign In.
          </p>
        </div>

        {/* Appetizing Editorial Food Collage */}
        <div className="relative hidden sm:block">
          <div className="absolute -inset-6 bg-gradient-to-tr from-forest-100/80 via-saffron-50/70 to-transparent rounded-[40px] blur-2xl -z-10" />

          <div className="grid grid-cols-12 gap-4">
            {/* Large Primary Feature Card */}
            <div className="col-span-8 bg-white rounded-3xl p-2.5 border border-stoneborder shadow-soft group">
              <DishPhoto cuisine="Biryani" name="Paneer Biryani" className="h-64 w-full" rounded="rounded-2xl">
                <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 backdrop-blur text-[11px] font-bold text-forest-900 flex items-center gap-1 shadow-sm">
                  <Star className="w-3 h-3 fill-saffron-500 text-saffron-500" /> 4.7
                </div>
                <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-forest-950/80 text-white text-[11px] font-semibold flex items-center gap-1">
                  <Clock className="w-3 h-3" /> 22 min
                </div>
              </DishPhoto>
              <div className="p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-charcoal">Hyderabadi Dum Biryani</div>
                  <div className="mt-1"><DietDot vegType="nonveg" /></div>
                </div>
                <div className="text-right">
                  <div className="font-extrabold text-forest-900">₹285</div>
                  <div className="text-[10.5px] text-emerald-700 font-semibold">Allergen-safe</div>
                </div>
              </div>
            </div>

            {/* Right Stack */}
            <div className="col-span-4 flex flex-col gap-4">
              <div className="bg-white rounded-3xl p-2 border border-stoneborder shadow-card group">
                <DishPhoto cuisine="South Indian" name="Masala Dosa" className="h-32 w-full" rounded="rounded-2xl" />
                <div className="p-2">
                  <div className="font-bold text-xs truncate">Mysore Dosa</div>
                  <div className="flex justify-between items-center mt-1">
                    <DietDot vegType="veg" showLabel={false} />
                    <span className="text-xs font-bold text-forest-900">₹180</span>
                  </div>
                </div>
              </div>
              <div className="bg-white rounded-3xl p-2 border border-stoneborder shadow-card group">
                <DishPhoto cuisine="Desserts" name="Rasmalai" className="h-32 w-full" rounded="rounded-2xl" />
                <div className="p-2">
                  <div className="font-bold text-xs truncate">Saffron Rasmalai</div>
                  <div className="flex justify-between items-center mt-1">
                    <DietDot vegType="veg" jain showLabel={false} />
                    <span className="text-xs font-bold text-forest-900">₹135</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Floating Safe Checkout Pill */}
          <div className="mt-4 ml-8 bg-white border border-stoneborder rounded-2xl px-4 py-3 shadow-soft flex items-center justify-between gap-4 max-w-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-forest-950">Checked before you pay</div>
                <div className="text-[11px] text-slate-500">Zero peanuts • Within ₹300 • Waiting for yes</div>
              </div>
            </div>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
          </div>
        </div>
      </section>

      {/* Browse by Craving / Cuisine Strip */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-10 border-t border-stoneborder/80">
        <div className="flex items-end justify-between mb-6 gap-4">
          <div>
            <h2 className="font-serif font-bold text-2xl sm:text-3xl text-forest-950">Browse by craving</h2>
            <p className="text-sm text-slate-500 mt-1">{meta?.total_dishes?.toLocaleString("en-IN") || "3,000"} dishes across {meta?.total_restaurants || 120} curated restaurants.</p>
          </div>
          <button onClick={() => onExploreCuisine("")} className="text-sm font-semibold text-forest-900 hover:text-saffron-600 flex items-center gap-1 shrink-0">
            See all <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-4 overflow-x-auto scrollbar-hide pb-2">
          {CUISINE_LIST.map((c) => (
            <button
              key={c.name}
              onClick={() => onExploreCuisine(c.name)}
              className="shrink-0 w-40 group text-left bg-white border border-stoneborder rounded-2xl p-2 hover:shadow-soft hover:-translate-y-0.5 transition"
            >
              <DishPhoto cuisine={c.name} name={c.name} className="h-24 w-full" rounded="rounded-xl" />
              <div className="pt-2.5 pb-1 px-1 flex items-center justify-between">
                <span className="text-xs font-bold text-charcoal">{c.name}</span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-forest-900" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Consumer Safety Promise Band */}
      <section className="bg-forest-900 text-white py-16 mt-6">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="max-w-xl mb-10">
            <div className="text-saffron-500 text-xs font-bold uppercase tracking-widest mb-2">Why diners trust Genie</div>
            <h2 className="font-serif font-bold text-3xl sm:text-4xl leading-tight">
              Smart enough to converse. Strict enough to protect your plate.
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                num: "01",
                title: "Diet & allergy protection",
                desc: "Veg, Jain, Eggetarian, and allergen exclusions are enforced directly at checkout — not just suggested in chat.",
              },
              {
                num: "02",
                title: "Full bill before every order",
                desc: "See dish costs, distance-based delivery, GST, and ETA upfront. Large orders over ₹2,000 ask for a second yes.",
              },
              {
                num: "03",
                title: "Live tracking in your chat",
                desc: "Follow every stage from kitchen acceptance to doorstep delivery in real time, with one-tap cancellation early on.",
              },
            ].map((item) => (
              <div key={item.num} className="bg-forest-800/70 border border-white/10 rounded-3xl p-6 space-y-3">
                <div className="text-saffron-500 font-mono text-sm font-bold">{item.num}</div>
                <h3 className="font-serif font-semibold text-xl">{item.title}</h3>
                <p className="text-sm text-emerald-100/80 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Clean Subtle "Bring Your Own AI" Band */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-14 grid lg:grid-cols-2 gap-8 items-center">
        <div>
          <span className="inline-block px-3 py-1 rounded-full bg-linen text-forest-900 text-xs font-bold mb-3">
            Open via Model Context Protocol (MCP)
          </span>
          <h2 className="font-serif font-bold text-3xl text-forest-950 mb-3">
            Already chatting in Claude or Cursor? Order right there.
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed max-w-lg">
            Every search, cart update, preview, and order tracking step is available at <code className="font-mono bg-linen px-1.5 py-0.5 rounded text-forest-900">/mcp</code> with your personal Bearer token — protected by the exact same safety rules.
          </p>
        </div>

        <div className="bg-forest-950 text-emerald-50 rounded-2xl p-5 shadow-soft relative">
          <button
            onClick={copySnippet}
            className="absolute top-3.5 right-3.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold flex items-center gap-1"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
            {copied ? "Copied" : "Copy"}
          </button>
          <div className="text-[11px] uppercase tracking-wider text-saffron-500 font-bold mb-2">Connect your AI assistant</div>
          <pre className="font-mono text-xs overflow-x-auto leading-relaxed pr-16">{mcpSnippet}</pre>
        </div>
      </section>

      <footer className="border-t border-stoneborder py-6 text-center text-xs text-slate-500">
        Twiggy Genie — Conversational Food Ordering • Simulated checkout for demo purposes
      </footer>
    </div>
  );
}
