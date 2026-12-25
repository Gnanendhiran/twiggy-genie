import React, { useEffect, useState } from "react";
import { LogOut, ShieldCheck, ShoppingBag, Utensils } from "lucide-react";
import { apiFetch, apiUrl } from "./lib/api";
import LandingPage from "./components/LandingPage";
import AuthModal from "./components/AuthModal";
import ChatView from "./components/ChatView";
import ExploreView from "./components/ExploreView";
import OrdersView from "./components/OrdersView";
import GroupOrderView from "./components/GroupOrderView";
import ProfileMcpView from "./components/ProfileMcpView";
import CartSidebar from "./components/CartSidebar";
import ConfirmModal from "./components/ConfirmModal";
import MenuModal from "./components/MenuModal";

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("twiggy_token") || "");
  const [user, setUser] = useState(null);
  const [meta, setMeta] = useState(null);
  const [view, setView] = useState("chat");
  const [initialCuisine, setInitialCuisine] = useState("");
  const [pendingPrompt, setPendingPrompt] = useState("");
  const [cart, setCart] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [orders, setOrders] = useState([]);
  const [liveOrderEvent, setLiveOrderEvent] = useState(null);
  const [menuData, setMenuData] = useState(null);
  const [preview, setPreview] = useState(null);
  const [authModal, setAuthModal] = useState(null); // "login" | "register" | null
  const [toasts, setToasts] = useState([]);
  const [booting, setBooting] = useState(true);

  const initialGroupCode = new URLSearchParams(window.location.search).get("group") || "";

  const toast = (msg, kind = "info") => {
    const id = Date.now() + Math.random();
    setToasts((p) => [...p, { id, msg, kind }]);
    setTimeout(() => setToasts((p) => p.filter((x) => x.id !== id)), 3500);
  };

  useEffect(() => {
    (async () => {
      try {
        setMeta(await apiFetch("/api/meta"));
      } catch {}
      if (token) {
        try {
          const me = await apiFetch("/api/auth/me", { token });
          setUser(me.user);
          if (initialGroupCode) setView("group");
        } catch {
          setToken("");
          localStorage.removeItem("twiggy_token");
        }
      }
      setBooting(false);
    })();
  }, []);

  const refreshCart = async (t = token) => {
    if (!t) return;
    try { setCart(await apiFetch("/api/cart", { token: t })); } catch {}
  };

  const refreshOrders = async (t = token) => {
    if (!t) return;
    try { setOrders((await apiFetch("/api/orders", { token: t })).orders || []); } catch {}
  };

  useEffect(() => {
    if (!token || !user) return;
    refreshCart(token);
    refreshOrders(token);
    const es = new EventSource(apiUrl(`/api/orders/stream?token=${encodeURIComponent(token)}`));
    es.addEventListener("order_update", (e) => {
      const ev = JSON.parse(e.data);
      setLiveOrderEvent(ev);
      toast(`Order ${ev.order_id} → ${ev.to.replace(/_/g, " ")}`, "success");
      refreshOrders(token);
    });
    return () => es.close();
  }, [token, user?.id]);

  const [afterAuthAction, setAfterAuthAction] = useState(null); // { prompt?, cuisine? }

  const handleAuth = (tok, usr) => {
    setToken(tok);
    setUser(usr);
    setAuthModal(null);
    localStorage.setItem("twiggy_token", tok);
    if (afterAuthAction?.prompt) {
      setPendingPrompt(afterAuthAction.prompt);
      setView("chat");
    } else if (afterAuthAction?.cuisine) {
      setInitialCuisine(afterAuthAction.cuisine);
      setView("explore");
    }
    setAfterAuthAction(null);
  };

  // Account-first gating: save intent and require Sign In / Sign Up before entering the app
  const requireAuthForAction = ({ prompt = "", cuisine = "" } = {}) => {
    setAfterAuthAction({ prompt, cuisine });
    setAuthModal("login");
  };

  const handleLogout = async () => {
    try { await apiFetch("/api/auth/logout", { token, method: "POST" }); } catch {}
    setToken("");
    setUser(null);
    setCart(null);
    setOrders([]);
    setPendingPrompt("");
    localStorage.removeItem("twiggy_token");
    localStorage.removeItem("twiggy_chat_session");
  };

  const addDish = async (dishId, quantity = 1, replaceCart = false) => {
    try {
      const res = await apiFetch("/api/cart/items", {
        token, method: "POST", body: { dish_id: dishId, quantity, replace_cart: replaceCart },
      });
      setCart(res.cart);
      toast(`Added ${res.added.dish_name}`, "success");
      if (res.warnings?.length) toast(res.warnings[0]);
    } catch (err) {
      if (err.code === "MULTIPLE_RESTAURANTS" && confirm(`${err.message}\n\nReplace current bag?`)) {
        return addDish(dishId, quantity, true);
      }
      toast(err.message, "error");
    }
  };

  const updateQty = async (dishId, qty) => {
    try {
      const res = await apiFetch(`/api/cart/items/${dishId}`, {
        token, method: "PATCH", body: { quantity: qty },
      });
      setCart(res.cart || res);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const clearCart = async () => {
    try {
      setCart(await apiFetch("/api/cart", { token, method: "DELETE" }));
      toast("Bag cleared");
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const openPreview = async (existing) => {
    if (existing) return setPreview(existing);
    try {
      setPreview(await apiFetch("/api/orders/preview", { token, method: "POST", body: {} }));
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const confirmOrder = async (payload) => {
    try {
      const order = await apiFetch("/api/orders", { token, method: "POST", body: payload });
      setPreview(null);
      toast(`Order ${order.order_id} placed!`, "success");
      await Promise.all([refreshCart(), refreshOrders()]);
      setView("orders");
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const openMenu = async (rid) => {
    try {
      setMenuData(await apiFetch(`/api/restaurants/${rid}/menu?include_unsafe=true`, { token }));
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const simulateStep = async () => {
    const res = await apiFetch("/api/orders/simulate-step", { token, method: "POST" });
    toast(res.advanced.length ? `Advanced ${res.advanced.length} order(s)` : "No active orders");
    refreshOrders();
  };

  const cancelOrder = async (oid) => {
    if (!confirm(`Cancel ${oid} for a full refund?`)) return;
    try {
      await apiFetch(`/api/orders/${oid}/cancel`, { token, method: "POST", body: { reason: "Cancelled by user" } });
      toast("Order cancelled & refunded", "success");
      refreshOrders();
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const reorderOrder = async (order) => {
    if (!order?.items?.length) return;
    try {
      let lastCart = null;
      for (let i = 0; i < order.items.length; i++) {
        const it = order.items[i];
        const res = await apiFetch("/api/cart/items", {
          token,
          method: "POST",
          body: { dish_id: it.dish_id, quantity: it.quantity, replace_cart: i === 0 },
        });
        lastCart = res.cart;
      }
      if (lastCart) setCart(lastCart);
      setCartOpen(true);
      toast(`Added ${order.items.length} item(s) back to your bag!`, "success");
    } catch (err) {
      toast(err.message, "error");
    }
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-alabaster text-forest-900 font-serif text-lg">
        Setting your table…
      </div>
    );
  }

  if (!user) {
    if (initialGroupCode) {
      return (
        <div className="min-h-screen bg-alabaster">
          <GroupOrderView
            token=""
            initialCode={initialGroupCode}
            guestMode
            onBack={() => {
              window.history.replaceState({}, "", "/");
              window.location.reload();
            }}
            toast={toast}
          />
          <ToastStack toasts={toasts} />
        </div>
      );
    }
    return (
      <>
        <LandingPage
          meta={meta}
          onOpenAuth={(tab) => setAuthModal(tab)}
          onTryPrompt={(q) => requireAuthForAction({ prompt: q })}
          onExploreCuisine={(cuisine) => requireAuthForAction({ cuisine })}
        />
        {authModal && (
          <AuthModal
            initialTab={authModal}
            meta={meta}
            onClose={() => setAuthModal(null)}
            onAuth={handleAuth}
          />
        )}
        <ToastStack toasts={toasts} />
      </>
    );
  }

  const isGuestDemo = Boolean(user?.email?.endsWith("@eval.twiggy.local"));
  const activeAllergens = user?.allergens || [];
  const safetyTooltip = `Active safety profile: ${user.diet}${
    activeAllergens.length ? ` • Blocking: ${activeAllergens.join(", ")}` : " • No allergens blocked"
  }. Click to edit.`;
  const activeOrderCount = orders.filter((o) => !["DELIVERED", "CANCELLED"].includes(o.status)).length;
  const tabs = [
    { id: "chat", label: "Ask Genie" },
    { id: "explore", label: "Restaurants" },
    { id: "orders", label: activeOrderCount ? `Orders (${activeOrderCount})` : "Orders" },
    { id: "group", label: "Group" },
    { id: "profile", label: "Account" },
  ];

  return (
    <div className="min-h-screen bg-alabaster flex flex-col">
      {/* Clean Consumer Sticky Top Navbar */}
      <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur-md border-b border-stoneborder px-4 sm:px-7 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-5 min-w-0">
          <button onClick={() => setView("chat")} className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 rounded-xl bg-forest-900 flex items-center justify-center text-saffron-500">
              <Utensils className="w-4 h-4" />
            </div>
            <span className="font-serif font-bold text-lg text-forest-900 hidden sm:inline">
              Twiggy <span className="text-saffron-600">Genie</span>
            </span>
          </button>

          <nav className="flex items-center gap-1 bg-linen p-1 rounded-full overflow-x-auto scrollbar-hide">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setView(t.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                  view === t.id ? "bg-white text-forest-950 shadow-sm" : "text-slate-600 hover:text-forest-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isGuestDemo && (
            <button
              onClick={() => setAuthModal("login")}
              title="You are browsing in a temporary guest demo session. Click to sign in or create a permanent account."
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-saffron-50 border border-saffron-500/40 text-forest-950 text-xs font-semibold hover:bg-saffron-100 transition"
            >
              Guest Demo • <span className="underline">Sign in</span>
            </button>
          )}

          <button
            onClick={() => setView("profile")}
            title={safetyTooltip}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-forest-50 border border-forest-700/15 text-forest-900 text-xs font-semibold hover:bg-forest-100 transition"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
            <span className="capitalize">{user.diet}</span>
            {activeAllergens.length > 0 && (
              <span>
                • No {activeAllergens[0].replace("_", " ")}
                {activeAllergens.length > 1 ? ` +${activeAllergens.length - 1}` : ""}
              </span>
            )}
          </button>

          <button
            onClick={() => setCartOpen(true)}
            className="px-3.5 py-2 rounded-full bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm transition"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>{cart?.item_count || 0}</span>
            {cart && !cart.empty && <span className="hidden sm:inline">• ₹{cart.pricing.total.toFixed(0)}</span>}
          </button>

          <button onClick={handleLogout} title="Sign out" className="p-2 rounded-full border border-stoneborder hover:bg-linen text-slate-600">
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <main className="flex-1">
        {view === "chat" && (
          <ChatView
            token={token}
            user={user}
            cart={cart}
            orders={orders}
            initialPrompt={pendingPrompt}
            onClearInitialPrompt={() => setPendingPrompt("")}
            liveOrderEvent={liveOrderEvent}
            onCartSync={(c) => (c ? setCart(c) : refreshCart())}
            onOrderSync={refreshOrders}
            onAddDish={addDish}
            onUpdateQty={updateQty}
            onClearCart={clearCart}
            onOpenPreview={openPreview}
            onOpenAccount={() => setView("profile")}
            onOpenOrders={() => setView("orders")}
            toast={toast}
          />
        )}
        {view === "explore" && (
          <ExploreView token={token} meta={meta} userCity={user.city} initialCuisine={initialCuisine} onOpenMenu={openMenu} toast={toast} />
        )}
        {view === "orders" && (
          <OrdersView orders={orders} onRefresh={refreshOrders} onSimulate={simulateStep} onCancel={cancelOrder} onReorder={reorderOrder} />
        )}
        {view === "group" && (
          <GroupOrderView
            token={token}
            initialCode={initialGroupCode}
            onCartImported={(newCart) => {
              if (newCart) setCart(newCart);
              setCartOpen(true);
            }}
            toast={toast}
          />
        )}
        {view === "profile" && (
          <ProfileMcpView token={token} user={user} meta={meta} onUserUpdate={(u) => { setUser(u); refreshCart(); }} toast={toast} />
        )}
      </main>

      <CartSidebar
        cart={cart}
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onUpdateQty={updateQty}
        onClear={clearCart}
        onPreview={() => openPreview(null)}
      />
      <MenuModal menuData={menuData} onClose={() => setMenuData(null)} onAddDish={addDish} />
      <ConfirmModal preview={preview} onClose={() => setPreview(null)} onConfirm={confirmOrder} />
      {authModal && (
        <AuthModal
          initialTab={authModal}
          meta={meta}
          onClose={() => setAuthModal(null)}
          onAuth={handleAuth}
        />
      )}
      <ToastStack toasts={toasts} />
    </div>
  );
}

function ToastStack({ toasts }) {
  return (
    <div className="fixed bottom-4 right-4 z-[80] space-y-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`px-4 py-2.5 rounded-xl text-white text-xs font-semibold shadow-lg ${
            t.kind === "error" ? "bg-chili-500" : t.kind === "success" ? "bg-forest-900" : "bg-charcoal"
          }`}
        >
          {t.msg}
        </div>
      ))}
    </div>
  );
}
