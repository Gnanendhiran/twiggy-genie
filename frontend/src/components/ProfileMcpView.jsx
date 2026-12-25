import React, { useEffect, useState } from "react";
import { Copy, RefreshCw, ShieldCheck, Terminal } from "lucide-react";
import { ALLERGENS, apiFetch, apiUrl } from "../lib/api";

export default function ProfileMcpView({ token, user, meta, onUserUpdate, toast }) {
  const [name, setName] = useState(user?.name || "");
  const [city, setCity] = useState(user?.city || "Bengaluru");
  const [address, setAddress] = useState(user?.delivery_address || "");
  const [diet, setDiet] = useState(user?.diet || "veg");
  const [budget, setBudget] = useState(user?.budget ?? "");
  const [allergens, setAllergens] = useState(user?.allergens || []);
  const [logs, setLogs] = useState([]);
  const [mcpToken, setMcpToken] = useState(token);
  const [showDev, setShowDev] = useState(false);

  const mcpUrl = `${apiUrl("/mcp").startsWith("http") ? apiUrl("/mcp") : window.location.origin + "/mcp"}`;

  const loadAudit = async () => {
    try {
      const data = await apiFetch("/api/audit", { token });
      setLogs(data.logs || []);
    } catch {}
  };

  useEffect(() => {
    loadAudit();
  }, [token]);

  const toggleAllergen = (a) =>
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));

  const generateDedicatedToken = async () => {
    try {
      const res = await apiFetch("/api/auth/mcp-token", { token, method: "POST" });
      setMcpToken(res.token);
      toast("Generated dedicated MCP token!", "success");
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const save = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch("/api/auth/profile", {
        token,
        method: "PUT",
        body: { name, city, delivery_address: address, diet, allergens, budget: budget === "" ? null : Number(budget) },
      });
      onUserUpdate(res.user);
      toast("Preferences saved!", "success");
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const mcpConfig = JSON.stringify(
    {
      mcpServers: {
        "twiggy-genie": {
          type: "streamable-http",
          url: mcpUrl,
          headers: { Authorization: `Bearer ${mcpToken}` },
        },
      },
    },
    null,
    2
  );

  const copy = (txt) => {
    navigator.clipboard.writeText(txt);
    toast("Copied!", "success");
  };

  return (
    <div className="max-w-5xl mx-auto px-5 sm:px-8 py-7 space-y-6">
      <div>
        <h1 className="font-serif font-bold text-3xl text-forest-950">Your taste &amp; safety profile</h1>
        <p className="text-sm text-slate-500 mt-1">These rules apply automatically everywhere you order — on web and from any connected AI assistant.</p>
      </div>

      {/* Live Guardrail KPI Cards */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white border border-stoneborder rounded-2xl p-4 shadow-card">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Active Diet</div>
          <div className="font-serif font-bold text-2xl text-forest-950 capitalize mt-1">{user?.diet || diet}</div>
          <div className="text-xs text-emerald-700 font-medium mt-0.5">Hard-enforced in backend</div>
        </div>
        <div className="bg-white border border-stoneborder rounded-2xl p-4 shadow-card">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Allergens Blocked</div>
          <div className="font-serif font-bold text-2xl text-forest-950 mt-1">{(user?.allergens || []).length}</div>
          <div className="text-xs text-slate-500 truncate mt-0.5">
            {(user?.allergens || []).length ? user.allergens.map((a) => a.replace("_", " ")).join(", ") : "None selected"}
          </div>
        </div>
        <div className="bg-white border border-stoneborder rounded-2xl p-4 shadow-card">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Usual Budget</div>
          <div className="font-serif font-bold text-2xl text-forest-950 mt-1">{user?.budget ? `₹${user.budget}` : "No cap"}</div>
          <div className="text-xs text-slate-500 mt-0.5">Extra confirm above ₹2,000</div>
        </div>
      </div>

      {user?.unknown_allergens?.length > 0 && (
        <div className="rounded-2xl bg-saffron-50 border border-saffron-500/40 p-4 text-xs text-forest-950">
          <strong>Action required:</strong> your profile lists unrecognized allergen(s){" "}
          <strong className="text-chili-600">{user.unknown_allergens.join(", ")}</strong>. Remove them and click{" "}
          <strong>Save preferences</strong> to resume safe ordering.
        </div>
      )}

      <form onSubmit={save} className="bg-white border border-stoneborder rounded-3xl p-6 shadow-card space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-slate-500 block mb-1">Full name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stoneborder text-sm bg-alabaster" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-500 block mb-1">City</label>
            <select value={city} onChange={(e) => setCity(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stoneborder text-sm bg-white">
              {(meta?.cities || []).map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-500 block mb-1">Default delivery address</label>
          <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stoneborder text-sm bg-alabaster" />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-semibold text-slate-500 block mb-1">Dietary rule</label>
            <select value={diet} onChange={(e) => setDiet(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stoneborder text-sm bg-white">
              <option value="veg">Vegetarian</option>
              <option value="jain">Jain-friendly only</option>
              <option value="eggetarian">Eggetarian</option>
              <option value="nonveg">Non-Vegetarian</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-500 block mb-1">Usual order budget (₹)</label>
            <input type="number" min="0" value={budget} onChange={(e) => setBudget(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stoneborder text-sm bg-alabaster" />
          </div>
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-500 block mb-1.5">Allergens to strictly block</label>
          <div className="flex flex-wrap gap-2">
            {ALLERGENS.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => toggleAllergen(a)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                  allergens.includes(a) ? "bg-chili-100 border-chili-500/40 text-chili-600" : "bg-white border-stoneborder text-slate-600 hover:bg-linen"
                }`}
              >
                {a.replace("_", " ")}
              </button>
            ))}
          </div>
        </div>
        <div className="pt-1 flex items-center gap-3">
          <button className="px-6 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-sm font-semibold">Save preferences</button>
          <span className="text-xs text-emerald-700 inline-flex items-center gap-1 font-medium"><ShieldCheck className="w-4 h-4" /> Enforced on server</span>
        </div>
      </form>

      {/* Clean Collapsible AI Assistant / MCP Panel */}
      <div className="bg-white border border-stoneborder rounded-3xl overflow-hidden shadow-card">
        <button
          type="button"
          onClick={() => setShowDev((v) => !v)}
          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-linen/50 transition"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-forest-900 text-saffron-500 flex items-center justify-center">
              <Terminal className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-sm text-forest-950">Connect Claude, Cursor or MCP Inspector</div>
              <div className="text-xs text-slate-500">Personal MCP endpoint, Bearer token &amp; live audit log</div>
            </div>
          </div>
          <span className="text-xs font-semibold text-forest-900">{showDev ? "Hide" : "Show"}</span>
        </button>

        {showDev && (
          <div className="p-6 pt-2 border-t border-stoneborder space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-500 block mb-1">MCP Endpoint</label>
                <div className="flex gap-2">
                  <code className="flex-1 bg-linen px-3 py-2 rounded-xl text-xs font-mono truncate">{mcpUrl}</code>
                  <button onClick={() => copy(mcpUrl)} className="px-2.5 rounded-xl border border-stoneborder hover:bg-linen"><Copy className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-500">Bearer Token</label>
                  <button type="button" onClick={generateDedicatedToken} className="text-[11px] font-semibold text-saffron-600 hover:underline">+ Generate new</button>
                </div>
                <div className="flex gap-2">
                  <code className="flex-1 bg-linen px-3 py-2 rounded-xl text-xs font-mono truncate">{mcpToken}</code>
                  <button onClick={() => copy(mcpToken)} className="px-2.5 rounded-xl border border-stoneborder hover:bg-linen"><Copy className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold text-slate-500">Claude Code CLI one-liner</span>
                <button
                  type="button"
                  onClick={() => copy(`claude mcp add --transport http twiggy-genie ${mcpUrl} --header "Authorization: Bearer ${mcpToken}"`)}
                  className="text-[11px] font-semibold text-forest-900 hover:underline flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" /> Copy CLI command
                </button>
              </div>
              <pre className="bg-forest-950 text-emerald-50 p-4 rounded-2xl text-[11px] overflow-x-auto font-mono">{`claude mcp add --transport http twiggy-genie \\\n  ${mcpUrl} \\\n  --header "Authorization: Bearer ${mcpToken}"`}</pre>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold text-slate-500">Cursor / Claude Desktop JSON config</span>
                <button type="button" onClick={() => copy(mcpConfig)} className="text-[11px] font-semibold text-forest-900 hover:underline flex items-center gap-1">
                  <Copy className="w-3 h-3" /> Copy JSON
                </button>
              </div>
              <pre className="bg-forest-950 text-emerald-50 p-4 rounded-2xl text-[11px] overflow-x-auto font-mono">{mcpConfig}</pre>
            </div>

            <div>
              <div className="flex justify-between items-center mb-2">
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500">Recent tool activity</h4>
                <button onClick={loadAudit} className="text-xs font-semibold text-forest-900 flex items-center gap-1"><RefreshCw className="w-3 h-3" /> Refresh</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-400 border-b border-stoneborder">
                      <th className="py-1.5 pr-3">Tool</th>
                      <th className="py-1.5 pr-3">Arguments</th>
                      <th className="py-1.5 pr-3">Status</th>
                      <th className="py-1.5">Latency</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.slice(0, 12).map((l) => (
                      <tr key={l.id} className="border-b border-stoneborder/60">
                        <td className="py-2 pr-3 font-mono font-semibold">{l.tool_name}</td>
                        <td className="py-2 pr-3 font-mono text-[11px] text-slate-500 truncate max-w-xs">{JSON.stringify(l.arguments)}</td>
                        <td className="py-2 pr-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${l.is_error ? "bg-chili-100 text-chili-600" : "bg-emerald-50 text-emerald-800"}`}>
                            {l.is_error ? l.error_code || "ERR" : "OK"}
                          </span>
                        </td>
                        <td className="py-2 text-slate-500">{l.latency_ms} ms</td>
                      </tr>
                    ))}
                    {!logs.length && <tr><td colSpan="4" className="py-3 text-slate-400">No tool calls yet.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
