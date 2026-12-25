import React, { useEffect, useState } from "react";
import { Copy, Plus, Search, ShoppingBag, Users, ArrowLeft } from "lucide-react";
import { apiFetch } from "../lib/api";
import { DietDot, SpiceBadge } from "./Badges";

export default function GroupOrderView({
  token,
  initialCode,
  onCartImported,
  onBack,
  guestMode = false,
  toast,
}) {
  const [title, setTitle] = useState("");
  const [created, setCreated] = useState(null);
  const [code, setCode] = useState(initialCode || "");
  const [group, setGroup] = useState(null);
  const [guestName, setGuestName] = useState("");
  const [menuQuery, setMenuQuery] = useState("");
  const [menuDishes, setMenuDishes] = useState([]);
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [importing, setImporting] = useState(false);

  const load = async (c) => {
    const clean = String(c || "").trim().toUpperCase();
    if (!clean) return;
    try {
      const g = await apiFetch(`/api/groups/${encodeURIComponent(clean)}`);
      setGroup(g);
      setCode(g.share_code);
      await loadMenu(g.share_code, "");
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const loadMenu = async (shareCode, q) => {
    setLoadingMenu(true);
    try {
      const qs = q ? `?query=${encodeURIComponent(q)}` : "";
      const res = await apiFetch(`/api/groups/${encodeURIComponent(shareCode)}/menu${qs}`);
      setMenuDishes(res.dishes || []);
    } catch {
      setMenuDishes([]);
    } finally {
      setLoadingMenu(false);
    }
  };

  useEffect(() => {
    if (initialCode) load(initialCode);
  }, [initialCode]);

  const create = async () => {
    if (!token) return toast("Sign in to create a group bag", "error");
    try {
      const g = await apiFetch("/api/groups", { token, method: "POST", body: { title } });
      setCreated(g);
      await load(g.share_code);
      toast("Group link created!", "success");
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const addDishToGroup = async (dish) => {
    if (!group) return;
    const friend = guestName.trim() || "Friend";
    try {
      const updated = await apiFetch(`/api/groups/${encodeURIComponent(group.share_code)}/items`, {
        method: "POST",
        body: { guest_name: friend, dish_id: dish.id, quantity: 1 },
      });
      setGroup(updated);
      toast(`Added ${dish.name} for ${friend}`, "success");
      await loadMenu(updated.share_code, menuQuery);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const importToCart = async () => {
    if (!token || !group) return;
    setImporting(true);
    try {
      const res = await apiFetch(`/api/groups/${encodeURIComponent(group.share_code)}/checkout`, {
        token,
        method: "POST",
      });
      if (res.blocked_items?.length) {
        toast(
          `Imported ${res.added_count} safe dish(es). Blocked ${res.blocked_items.length} item(s) due to your diet/allergens.`,
          "error"
        );
      } else {
        toast(`Imported ${res.added_count} item(s) into your bag!`, "success");
      }
      onCartImported?.(res.cart);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setImporting(false);
    }
  };

  const activeShareCode = created?.share_code || group?.share_code || "";
  const shareUrl = activeShareCode ? `${window.location.origin}/?group=${activeShareCode}` : "";

  return (
    <div className="max-w-5xl mx-auto px-5 sm:px-8 py-7 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif font-bold text-3xl text-forest-950 flex items-center gap-2.5">
            <Users className="w-7 h-7 text-saffron-600" /> Order with friends
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {guestMode
              ? "You're adding items to a shared Twiggy Genie bag — no account needed."
              : "Share one link so friends pick dishes, then safely import into your guarded bag."}
          </p>
        </div>
        {onBack && (
          <button onClick={onBack} className="px-3.5 py-2 rounded-full border border-stoneborder bg-white text-xs font-semibold flex items-center gap-1.5 hover:bg-linen">
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        {!guestMode && (
          <div className="bg-white border border-stoneborder rounded-3xl p-6 shadow-card space-y-4">
            <h3 className="font-serif font-bold text-xl text-forest-950">Start a group bag</h3>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Friday office lunch"
              className="w-full px-3.5 py-2.5 rounded-xl border border-stoneborder text-sm bg-alabaster"
            />
            <button
              onClick={create}
              className="px-5 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-sm font-semibold"
            >
              Create share link
            </button>
            {created && (
              <div className="p-3.5 rounded-2xl bg-forest-50 border border-forest-700/20 space-y-2 text-xs">
                <div className="font-bold text-forest-900">Share code: {created.share_code}</div>
                <div className="flex gap-2 items-center">
                  <code className="flex-1 bg-white px-2.5 py-1.5 rounded-lg border border-stoneborder truncate">
                    {shareUrl}
                  </code>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(shareUrl);
                      toast("Copied share link!", "success");
                    }}
                    className="p-2 rounded-lg bg-white border border-stoneborder hover:bg-linen"
                    title="Copy share URL"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className={`bg-white border border-stoneborder rounded-3xl p-6 shadow-card space-y-4 ${guestMode ? "md:col-span-2" : ""}`}>
          <h3 className="font-serif font-bold text-xl text-forest-950">
            {guestMode ? "Shared Group Bag" : "Join or inspect a group bag"}
          </h3>
          <div className="flex gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="GRP-XXXXXX"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-stoneborder text-sm font-mono bg-alabaster"
            />
            <button
              onClick={() => load(code)}
              className="px-5 py-2.5 rounded-xl border border-stoneborder hover:bg-linen text-sm font-semibold"
            >
              Load
            </button>
          </div>

          {group && (
            <div className="border-t border-stoneborder pt-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div className="font-bold text-sm text-forest-950">
                    {group.title} <span className="font-normal text-slate-500">hosted by {group.host_name}</span>
                  </div>
                  <div className="text-slate-500">
                    {group.restaurant?.name || "Open to any restaurant in " + group.city} • Subtotal{" "}
                    <strong>₹{group.subtotal.toFixed(2)}</strong>
                  </div>
                </div>
                {shareUrl && (
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(shareUrl);
                      toast("Copied!", "success");
                    }}
                    className="px-3 py-1.5 rounded-full border border-stoneborder bg-alabaster text-[11px] font-semibold flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" /> Copy link
                  </button>
                )}
              </div>

              {!group.items.length ? (
                <p className="text-slate-400 py-2">No items yet — add the first dish below!</p>
              ) : (
                <div className="space-y-1.5 pt-1">
                  {group.items.map((it, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-alabaster border border-stoneborder">
                      <div className="min-w-0">
                        <div className="font-semibold text-forest-950 flex items-center gap-1.5 flex-wrap">
                          <DietDot vegType={it.veg_type || "veg"} jain={it.jain_friendly} />
                          <span>{it.quantity}× {it.name}</span>
                          <em className="text-slate-400 font-normal">({it.added_by})</em>
                        </div>
                        {it.allergens?.length > 0 && (
                          <div className="text-[10px] text-chili-600 font-medium mt-0.5">
                            Contains: {it.allergens.join(", ")}
                          </div>
                        )}
                      </div>
                      <strong className="shrink-0">₹{(it.unit_price * it.quantity).toFixed(0)}</strong>
                    </div>
                  ))}
                </div>
              )}

              {!guestMode && token && group.items.length > 0 && (
                <button
                  onClick={importToCart}
                  disabled={importing}
                  className="mt-2 w-full py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  {importing ? "Checking safety & importing…" : "Import safe items to my bag"}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {group && (
        <div className="bg-white border border-stoneborder rounded-3xl p-6 shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif font-bold text-xl text-forest-950">Add a dish to {group.title}</h3>
              <p className="text-xs text-slate-500">
                {group.restaurant
                  ? `Locked to ${group.restaurant.name} so everything ships together.`
                  : `Showing top open kitchens in ${group.city}. First dish locks the restaurant.`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Your name (e.g. Aarav)"
                className="px-3 py-2 rounded-xl border border-stoneborder text-xs bg-alabaster w-44"
              />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadMenu(group.share_code, menuQuery);
                }}
                className="flex gap-1.5"
              >
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    value={menuQuery}
                    onChange={(e) => setMenuQuery(e.target.value)}
                    placeholder="Search dishes…"
                    className="pl-8 pr-3 py-2 rounded-xl border border-stoneborder text-xs bg-alabaster w-44"
                  />
                </div>
                <button type="submit" className="px-3 py-2 rounded-xl border border-stoneborder text-xs font-semibold hover:bg-linen">
                  Filter
                </button>
              </form>
            </div>
          </div>

          {loadingMenu ? (
            <div className="py-8 text-center text-xs text-slate-400">Loading menu…</div>
          ) : !menuDishes.length ? (
            <div className="py-8 text-center text-xs text-slate-400">No matching dishes found.</div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-96 overflow-y-auto scrollbar-thin pr-1">
              {menuDishes.map((d) => (
                <div key={d.id} className="p-3 rounded-2xl border border-stoneborder bg-alabaster flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold text-xs text-forest-950 leading-snug">{d.name}</span>
                      <span className="font-bold text-xs text-forest-900 shrink-0">₹{Number(d.price).toFixed(0)}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{d.restaurant_name}</div>
                    <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                      <DietDot vegType={d.veg_type} jain={d.jain_friendly} />
                      <SpiceBadge level={d.spice_level} />
                      {d.allergens?.length > 0 && (
                        <span className="text-[10px] text-chili-600 font-medium">{d.allergens.join(", ")}</span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => addDishToGroup(d)}
                    className="w-full py-1.5 rounded-lg bg-white border border-forest-900/20 hover:bg-forest-900 hover:text-white text-forest-900 text-xs font-semibold flex items-center justify-center gap-1 transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add to group
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
