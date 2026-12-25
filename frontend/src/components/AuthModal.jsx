import React, { useState } from "react";
import { Sparkles, X } from "lucide-react";
import { ALLERGENS, apiFetch } from "../lib/api";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

export default function AuthModal({ initialTab = "login", meta, onClose, onAuth }) {
  const [tab, setTab] = useState(initialTab);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [address, setAddress] = useState("");
  const [diet, setDiet] = useState("veg");
  const [budget, setBudget] = useState("500");
  const [allergens, setAllergens] = useState([]);

  const toggleAllergen = (a) =>
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));

  const handleLogin = async (e, overrideEmail, overridePass) => {
    if (e) e.preventDefault();
    setError("");
    setLoading(true);
    const em = overrideEmail ?? email;
    const pw = overridePass ?? password;
    try {
      const isDemo = em.trim().toLowerCase() === (meta?.demo_email || "demo@twiggy.ai").toLowerCase();
      if (isSupabaseConfigured && !overrideEmail && !isDemo) {
        const { data, error: sbErr } = await supabase.auth.signInWithPassword({ email: em, password: pw });
        if (sbErr) throw sbErr;
        const tok = data.session.access_token;
        const me = await apiFetch("/api/auth/me", { token: tok });
        onAuth(tok, me.user);
        return;
      }
      const res = await apiFetch("/api/auth/login", { method: "POST", body: { email: em, password: pw } });
      onAuth(res.token, res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (isSupabaseConfigured) {
        const { data, error: sbErr } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { name, city, delivery_address: address, diet, allergens, budget: budget ? Number(budget) : null },
          },
        });
        if (sbErr) throw sbErr;
        if (data.session?.access_token) {
          const tok = data.session.access_token;
          const me = await apiFetch("/api/auth/me", { token: tok });
          onAuth(tok, me.user);
          return;
        }
        setError("Check your email to confirm your account, then sign in.");
        return;
      }
      const res = await apiFetch("/api/auth/register", {
        method: "POST",
        body: { name, email, password, city, delivery_address: address, diet, allergens, budget: budget ? Number(budget) : null },
      });
      onAuth(res.token, res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-forest-950/55 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-3xl w-full max-w-md max-h-[92vh] overflow-y-auto p-7 shadow-2xl border border-stoneborder">
        <button onClick={onClose} className="absolute top-5 right-5 p-2 rounded-full hover:bg-linen text-slate-500">
          <X className="w-4 h-4" />
        </button>

        <div className="mb-5">
          <h2 className="font-serif font-bold text-2xl text-forest-900">
            {tab === "login" ? "Welcome back" : "Create your table"}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {tab === "login" ? "Sign in to load your dietary limits, cart, and orders." : "Save your diet, allergies, and budget once — enforced everywhere."}
          </p>
        </div>

        <div className="grid grid-cols-2 bg-linen p-1 rounded-xl mb-5">
          {["login", "register"].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => { setTab(t); setError(""); }}
              className={`py-2 rounded-lg text-sm font-semibold transition ${tab === t ? "bg-white text-forest-900 shadow-sm" : "text-slate-500"}`}
            >
              {t === "login" ? "Sign In" : "Sign Up"}
            </button>
          ))}
        </div>

        {error && <div className="mb-4 p-3 rounded-xl bg-chili-100 text-chili-600 text-xs font-medium">{error}</div>}

        {tab === "login" ? (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="w-full px-3.5 py-2.5 rounded-xl border border-stoneborder text-sm focus:outline-none focus:ring-2 focus:ring-forest-800/20 focus:border-forest-800" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Password</label>
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full px-3.5 py-2.5 rounded-xl border border-stoneborder text-sm focus:outline-none focus:ring-2 focus:ring-forest-800/20 focus:border-forest-800" />
            </div>
            <button disabled={loading} className="w-full py-3 rounded-xl bg-forest-900 hover:bg-forest-800 text-white font-semibold text-sm transition">
              {loading ? "Signing in…" : "Sign In"}
            </button>
            <div className="relative text-center text-xs text-slate-400 my-2">
              <span className="bg-white px-2.5 relative z-10">or skip sign-up</span>
              <div className="absolute inset-x-0 top-1/2 border-t border-stoneborder" />
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleLogin(null, meta?.demo_email || "demo@twiggy.ai", meta?.demo_password_hint || "TwiggyDemo123!")}
              className="w-full py-2.5 rounded-xl bg-saffron-50 hover:bg-saffron-100 text-forest-900 font-semibold text-sm border border-saffron-500/40 flex items-center justify-center gap-2 transition"
            >
              <Sparkles className="w-4 h-4 text-saffron-600" />
              Try Demo Account (Veg • No Peanuts)
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" className="px-3.5 py-2.5 rounded-xl border border-stoneborder text-sm" />
              <select value={city} onChange={(e) => setCity(e.target.value)} className="px-3 py-2.5 rounded-xl border border-stoneborder text-sm bg-white">
                {(meta?.cities || ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"]).map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" className="w-full px-3.5 py-2.5 rounded-xl border border-stoneborder text-sm" />
            <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (6+ characters)" className="w-full px-3.5 py-2.5 rounded-xl border border-stoneborder text-sm" />
            <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Delivery address" className="w-full px-3.5 py-2.5 rounded-xl border border-stoneborder text-sm" />
            <div className="grid grid-cols-2 gap-2.5">
              <select value={diet} onChange={(e) => setDiet(e.target.value)} className="px-3 py-2.5 rounded-xl border border-stoneborder text-sm bg-white">
                <option value="veg">Vegetarian</option>
                <option value="jain">Jain-friendly</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="nonveg">Non-Vegetarian</option>
              </select>
              <input type="number" min="0" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Budget ₹" className="px-3.5 py-2.5 rounded-xl border border-stoneborder text-sm" />
            </div>
            <div>
              <span className="block text-xs font-semibold text-slate-500 mb-1.5">Allergies to avoid</span>
              <div className="flex flex-wrap gap-1.5">
                {ALLERGENS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition ${allergens.includes(a) ? "bg-chili-100 border-chili-500/40 text-chili-600 font-semibold" : "bg-white border-stoneborder text-slate-600"}`}
                  >
                    {a.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>
            <button disabled={loading} className="w-full py-3 rounded-xl bg-forest-900 hover:bg-forest-800 text-white font-semibold text-sm transition">
              {loading ? "Creating account…" : "Create Safe Account"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
