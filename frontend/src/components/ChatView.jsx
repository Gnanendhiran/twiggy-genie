import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Heart,
  MapPin,
  Mic,
  MicOff,
  Plus,
  Receipt,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ORDER_STAGES, apiFetch, streamChat } from "../lib/api";
import { DietDot, SafeMarkdown, SpiceBadge } from "./Badges";
import DishPhoto from "./DishPhoto";

const QUICK_PROMPTS = [
  "Order something spicy under ₹300 in 30 mins, no peanuts",
  "Light Jain lunch nearby",
  "A dessert under ₹150",
  "Order 10 paneer biryanis for the office",
  "Swap the dish for something less spicy",
  "Show my cart",
  "Track my order",
  "300 ke andar kuch veg dikhao",
];

const STARTER_CARDS = [
  {
    title: "Spicy under ₹300",
    sub: "Fast veg picks • no peanuts",
    prompt: "Order something spicy under ₹300 in 30 minutes, no peanuts",
    cuisine: "North Indian",
  },
  {
    title: "Light Jain Lunch",
    sub: "Verified Jain-friendly dishes",
    prompt: "Get me a light Jain lunch",
    cuisine: "South Indian",
  },
  {
    title: "Dessert Cravings",
    sub: "Sweet treats under ₹150",
    prompt: "A dessert under ₹150",
    cuisine: "Desserts",
  },
  {
    title: "Try Hinglish",
    sub: "“300 ke andar kuch veg dikhao”",
    prompt: "300 ke andar kuch veg dikhao",
    cuisine: "Street Food",
  },
];

function TraceDrawer({ traces }) {
  const [open, setOpen] = useState(false);
  if (!traces?.length) return null;
  const hasErr = traces.some((t) => t.is_error);
  const totalMs = traces.reduce((s, t) => s + Number(t.latency_ms || 0), 0);

  return (
    <div className="mb-2.5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
          hasErr
            ? "bg-chili-100/80 border-chili-500/30 text-chili-600"
            : "bg-forest-50 border-forest-700/15 text-forest-800 hover:bg-forest-100"
        }`}
      >
        <ShieldCheck className="w-3.5 h-3.5" />
        <span>
          {traces.length} MCP tool step{traces.length > 1 ? "s" : ""} • {Math.round(totalMs)}ms
        </span>
        {open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
      </button>

      {open && (
        <div className="mt-2 space-y-1.5">
          {traces.map((t, i) => (
            <details key={i} className="rounded-xl border border-stoneborder bg-alabaster overflow-hidden text-[11px]">
              <summary className="px-3 py-1.5 cursor-pointer font-mono flex items-center gap-2 text-forest-900">
                <span className={t.is_error ? "text-chili-500 font-bold" : "text-emerald-700 font-bold"}>
                  {t.is_error ? "BLOCKED" : "OK"}
                </span>
                <span className="font-semibold">{t.tool}</span>
                <span className="text-slate-500 truncate">{JSON.stringify(t.arguments || {}).slice(0, 55)}</span>
                <span className="ml-auto text-slate-400">{t.latency_ms ?? 0}ms</span>
              </summary>
              <pre className="p-2.5 bg-white border-t border-stoneborder max-h-44 overflow-auto font-mono text-[10.5px] text-slate-700">
                {JSON.stringify({ arguments: t.arguments, result: t.result }, null, 2)}
              </pre>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}

function InlineOrderCard({ order }) {
  if (!order) return null;
  const cancelled = order.status === "CANCELLED";
  const idx = ORDER_STAGES.indexOf(order.status);

  return (
    <div className="mt-4 rounded-2xl border border-forest-700/20 bg-forest-50/60 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-700">
            {cancelled ? "Order Cancelled" : "Live Order Tracking"}
          </div>
          <div className="font-serif font-bold text-base text-forest-950">
            {order.restaurant_name} <span className="font-mono text-xs font-normal text-slate-500">#{order.order_id}</span>
          </div>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
            cancelled
              ? "bg-chili-100 text-chili-600"
              : order.status === "DELIVERED"
              ? "bg-emerald-100 text-emerald-900"
              : "bg-forest-900 text-white"
          }`}
        >
          {order.status.replace(/_/g, " ")}
        </span>
      </div>

      {!cancelled && (
        <div className="grid grid-cols-5 gap-1">
          {ORDER_STAGES.map((st, i) => (
            <div key={st} className="space-y-1">
              <div
                className={`h-1.5 rounded-full transition-all ${
                  i < idx ? "bg-emerald-600" : i === idx ? "bg-saffron-500 animate-pulse" : "bg-stoneborder"
                }`}
              />
              <div className={`text-[9px] font-bold text-center truncate ${i <= idx ? "text-forest-950" : "text-slate-400"}`}>
                {st.replace(/_/g, " ")}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex justify-between items-center text-xs text-slate-600 pt-1 border-t border-forest-700/10">
        <span>Total: <strong className="text-forest-950">₹{Number(order.pricing?.total || 0).toFixed(2)}</strong></span>
        {!cancelled && order.status !== "DELIVERED" && (
          <span>ETA: <strong className="text-forest-950">{order.eta_remaining_minutes} mins</strong></span>
        )}
      </div>
    </div>
  );
}

export default function ChatView({
  token,
  user,
  cart,
  orders = [],
  initialPrompt,
  onClearInitialPrompt,
  liveOrderEvent,
  onCartSync,
  onOrderSync,
  onAddDish,
  onUpdateQty,
  onClearCart,
  onOpenPreview,
  onOpenAccount,
  onOpenOrders,
  toast,
}) {
  const [sessionId, setSessionId] = useState(localStorage.getItem("twiggy_chat_session") || "");
  const [messages, setMessages] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const endRef = useRef(null);
  const autoSentRef = useRef("");

  useEffect(() => {
    apiFetch("/api/favorites", { token })
      .then((d) => setFavorites(d.favorite_dishes || []))
      .catch(() => {});
  }, [token, orders.length]);

  useEffect(() => {
    (async () => {
      if (sessionId && !initialPrompt) {
        try {
          const data = await apiFetch(`/api/chat/sessions/${sessionId}`, { token });
          if (data.messages?.length) {
            setMessages(data.messages);
            return;
          }
        } catch {
          setSessionId("");
        }
      }
      setMessages([
        {
          id: "welcome",
          role: "assistant",
          content: `Hello **${(user?.name || "there").split(" ")[0]}** — what are you craving today?\n\nYour **${user?.diet}** diet${
            user?.allergens?.length ? `, **no ${user.allergens.join(", ")}**` : ""
          }${user?.budget ? `, and **₹${user.budget}** usual budget` : ""} are locked in on the server. Tell me what you want in English or Hinglish, and I'll handle the rest safely.`,
          metadata: {},
        },
      ]);
    })();
  }, [token, user?.id]);

  useEffect(() => {
    if (initialPrompt && autoSentRef.current !== initialPrompt) {
      autoSentRef.current = initialPrompt;
      sendMessage(initialPrompt);
      onClearInitialPrompt?.();
    }
  }, [initialPrompt]);

  useEffect(() => {
    try {
      endRef.current?.scrollIntoView?.({ behavior: "smooth" });
    } catch {}
  }, [messages]);

  useEffect(() => {
    if (!liveOrderEvent) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `ord_${Date.now()}`,
        role: "assistant",
        content: `### Live Order Update — \`${liveOrderEvent.order_id}\`\nNow **${liveOrderEvent.to.replace(/_/g, " ")}** — ${liveOrderEvent.message}`,
        metadata: { live_update: true },
      },
    ]);
  }, [liveOrderEvent]);

  const speak = (text) => {
    if (!ttsEnabled || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const plain = text.replace(/[#*`•🛡️🎉🛵⚠🧾]/g, "").slice(0, 320);
      const u = new SpeechSynthesisUtterance(plain);
      u.lang = "en-IN";
      window.speechSynthesis.speak(u);
    } catch {}
  };

  const sendMessage = async (override) => {
    const text = (override ?? input).trim();
    if (!text || sending) return;
    setInput("");
    setSending(true);
    const botId = `bot_${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, role: "user", content: text, metadata: {} },
      { id: botId, role: "assistant", content: "", metadata: { tool_trace: [] } },
    ]);

    let streamedText = "";
    const streamedTraces = [];
    try {
      await streamChat({
        token,
        message: text,
        sessionId,
        onEvent: (ev, payload) => {
          if (ev === "tool") {
            streamedTraces.push(payload);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === botId ? { ...m, metadata: { ...(m.metadata || {}), tool_trace: [...streamedTraces] } } : m
              )
            );
          } else if (ev === "token") {
            streamedText += String(payload?.text || "");
            setMessages((prev) => prev.map((m) => (m.id === botId ? { ...m, content: streamedText } : m)));
          } else if (ev === "done" && payload) {
            if (payload.session_id) {
              setSessionId(payload.session_id);
              localStorage.setItem("twiggy_chat_session", payload.session_id);
            }
            setMessages((prev) =>
              prev.map((m) => (m.id === botId ? { ...m, content: String(payload.reply || ""), metadata: payload } : m))
            );
            speak(String(payload.reply || ""));
            onCartSync?.(payload.cart || null);
            if (payload.order) onOrderSync?.();
          }
        },
      });
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) => (m.id === botId ? { ...m, content: `Something went wrong: ${err.message}` } : m))
      );
      toast?.(err.message, "error");
    } finally {
      setSending(false);
    }
  };

  const toggleVoice = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return toast?.("Voice input is not supported in this browser", "error");
    const rec = new SR();
    rec.lang = "en-IN";
    setListening(true);
    rec.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      setInput(transcript);
      sendMessage(transcript);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => {
      setListening(false);
      toast?.("Could not capture voice", "error");
    };
    rec.start();
  };

  const newChat = () => {
    setSessionId("");
    localStorage.removeItem("twiggy_chat_session");
    setMessages([
      {
        id: "fresh",
        role: "assistant",
        content: "Fresh table! Tell me what sounds good today — spicy, light Jain, dessert, or anything in Hinglish.",
        metadata: {},
      },
    ]);
  };

  const activeOrder = orders.find((o) => !["DELIVERED", "CANCELLED"].includes(o.status));
  const showStarterGrid = messages.length <= 1;
  const budgetVal = Number(user?.budget || 0);
  const cartTotal = Number(cart?.pricing?.total || 0);
  const budgetPct = budgetVal > 0 ? Math.min(100, Math.round((cartTotal / budgetVal) * 100)) : 0;

  return (
    <div className="h-[calc(100vh-64px)] bg-alabaster flex overflow-hidden">
      {/* Main Conversational Concierge Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Subtle Concierge Header */}
        <div className="border-b border-stoneborder/70 bg-white/80 backdrop-blur-sm px-5 sm:px-7 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-semibold text-forest-950">Genie Concierge</span>
            <span className="hidden sm:inline text-slate-400">• MCP-verified • Always asks before placing</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTtsEnabled((v) => !v)}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold border flex items-center gap-1.5 transition ${
                ttsEnabled ? "bg-forest-50 border-forest-700/20 text-forest-900" : "bg-white border-stoneborder text-slate-500"
              }`}
            >
              {ttsEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              {ttsEnabled ? "Voice On" : "Voice Off"}
            </button>
            <button onClick={newChat} className="px-3 py-1 rounded-full bg-white border border-stoneborder hover:bg-linen text-xs font-semibold flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> New chat
            </button>
          </div>
        </div>

        {/* Fail-closed unknown allergen warning banner */}
        {user?.unknown_allergens?.length > 0 && (
          <div className="bg-saffron-50 border-b border-saffron-500/40 px-5 sm:px-7 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-forest-950 shrink-0">
            <span className="flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-chili-500 shrink-0" />
              <span>
                <strong>Ordering paused for safety:</strong> our menus cannot verify{" "}
                <strong className="text-chili-600">{user.unknown_allergens.join(", ")}</strong>. Update your profile to continue.
              </span>
            </span>
            <button
              onClick={() => onOpenAccount?.()}
              className="px-3 py-1 rounded-full bg-forest-900 text-white font-semibold hover:bg-forest-800 transition"
            >
              Review in Account
            </button>
          </div>
        )}

        {/* Spacious Conversation Stream */}
        <div className="flex-1 overflow-y-auto scrollbar-thin px-4 sm:px-6 py-6">
          <div className="max-w-3xl mx-auto space-y-5">
            {messages.map((m) => (
              <div key={m.id} className={`flex gap-3 ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                {m.role !== "user" && (
                  <div className="w-8 h-8 rounded-full bg-forest-900 text-saffron-500 flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                    <Sparkles className="w-4 h-4" />
                  </div>
                )}

                <div
                  className={`max-w-[90%] sm:max-w-[85%] rounded-3xl px-5 py-3.5 ${
                    m.role === "user"
                      ? "bg-forest-900 text-white rounded-br-md shadow-sm"
                      : m.metadata?.live_update
                      ? "bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-bl-md"
                      : "bg-white border border-stoneborder rounded-bl-md shadow-card"
                  }`}
                >
                  {m.role !== "user" && <TraceDrawer traces={m.metadata?.tool_trace} />}

                  {m.content ? (
                    m.role === "user" ? (
                      <p className="text-[14px] leading-relaxed">{m.content}</p>
                    ) : (
                      <SafeMarkdown text={m.content} />
                    )
                  ) : (
                    <div className="flex items-center gap-1.5 py-1 text-xs text-slate-500">
                      <span className="w-1.5 h-1.5 rounded-full bg-saffron-500 animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-saffron-500 animate-bounce [animation-delay:0.15s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-saffron-500 animate-bounce [animation-delay:0.3s]" />
                      <span className="ml-1.5 font-medium">Checking menus, allergens &amp; ETA via MCP…</span>
                    </div>
                  )}

                  {/* Editorial Photo Dish Cards */}
                  {m.role !== "user" && m.metadata?.dishes?.length > 0 && (
                    <div className="grid sm:grid-cols-2 gap-3 mt-4">
                      {m.metadata.dishes.slice(0, 4).map((d) => (
                        <div key={d.id} className="group bg-alabaster border border-stoneborder rounded-2xl overflow-hidden hover:shadow-soft transition">
                          <DishPhoto name={d.name} className="h-28 w-full" rounded="rounded-none">
                            <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-white/95 text-[10.5px] font-bold text-forest-950 flex items-center gap-0.5 shadow-sm">
                              <Star className="w-3 h-3 fill-saffron-500 text-saffron-500" /> {d.rating}
                            </div>
                            <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-forest-950/80 text-[10.5px] font-bold text-white flex items-center gap-1 shadow-sm">
                              <Clock className="w-3 h-3" /> {d.eta_minutes ?? d.prep_minutes}m
                            </div>
                          </DishPhoto>
                          <div className="p-3 space-y-2">
                            <div className="flex justify-between items-start gap-2">
                              <span className="font-bold text-xs leading-snug text-charcoal">{d.name}</span>
                              <span className="font-extrabold text-xs text-forest-900 shrink-0">₹{Number(d.price).toFixed(0)}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <DietDot vegType={d.veg_type} jain={d.jain_friendly} />
                              <SpiceBadge level={d.spice_level} />
                              {d.allergens?.length > 0 && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-linen text-slate-500 font-medium">
                                  {d.allergens.join(", ")}
                                </span>
                              )}
                            </div>
                            <button
                              onClick={() => onAddDish?.(d.id)}
                              className="w-full py-1.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold transition"
                            >
                              + Add to bag
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Perforated Receipt-Style Order Preview Card */}
                  {m.role !== "user" && m.metadata?.preview && (
                    <div className="mt-4 rounded-2xl border-2 border-saffron-500/50 bg-saffron-50/60 overflow-hidden">
                      <div className="p-4 space-y-2.5">
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <div className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-saffron-600">
                              <Receipt className="w-3.5 h-3.5" /> Awaiting your explicit yes
                            </div>
                            <div className="font-serif font-bold text-base text-forest-950 mt-0.5">
                              {m.metadata.preview.restaurant.name}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-extrabold text-lg text-forest-900">
                              ₹{m.metadata.preview.pricing.total.toFixed(2)}
                            </div>
                            <div className="text-[11px] text-slate-500">ETA {m.metadata.preview.estimated_eta_minutes} min</div>
                          </div>
                        </div>

                        <div className="border-t border-dashed border-saffron-500/40 pt-2 space-y-1 text-xs text-slate-700">
                          {m.metadata.preview.items.map((it) => (
                            <div key={it.dish_id} className="flex justify-between">
                              <span>{it.quantity}× {it.name}</span>
                              <span className="font-semibold">₹{Number(it.line_total).toFixed(0)}</span>
                            </div>
                          ))}
                        </div>

                        {m.metadata.preview.requires_extra_confirmation && (
                          <div className="text-[11px] font-semibold bg-white/80 border border-saffron-500/40 text-forest-950 rounded-xl px-3 py-1.5">
                            Above ₹2,000 — requires extra explicit confirmation.
                          </div>
                        )}

                        <button
                          onClick={() => onOpenPreview?.(m.metadata.preview)}
                          className="w-full py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold transition"
                        >
                          Review full bill &amp; confirm order →
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Live Order Status Progress Card */}
                  {m.role !== "user" && m.metadata?.order && <InlineOrderCard order={m.metadata.order} />}

                  {m.role !== "user" && m.metadata?.injection_blocked && (
                    <div className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                      <ShieldCheck className="w-3.5 h-3.5" /> Prompt-injection instructions neutralized
                    </div>
                  )}
                </div>
              </div>
            ))}

            {/* Visual Photo Craving Starter Cards */}
            {showStarterGrid && (
              <div className="pt-2 space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                  Popular ways to ask Genie
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  {STARTER_CARDS.map((card) => (
                    <button
                      key={card.title}
                      onClick={() => sendMessage(card.prompt)}
                      className="group text-left bg-white border border-stoneborder rounded-2xl p-2.5 hover:shadow-soft hover:border-forest-800/30 transition flex items-center gap-3"
                    >
                      <DishPhoto cuisine={card.cuisine} name={card.title} className="w-16 h-16 shrink-0" rounded="rounded-xl" />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-forest-950 group-hover:text-forest-800 truncate">{card.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5 truncate">{card.sub}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div ref={endRef} />
          </div>
        </div>

        {/* Bottom Floating Composer */}
        <div className="px-4 sm:px-6 pb-4 pt-2 bg-gradient-to-t from-alabaster via-alabaster to-transparent shrink-0">
          <div className="max-w-3xl mx-auto space-y-2">
            <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
              {QUICK_PROMPTS.map((p) => (
                <button
                  key={p}
                  onClick={() => sendMessage(p)}
                  className="shrink-0 px-3 py-1.5 rounded-full bg-white border border-stoneborder hover:border-forest-800 hover:text-forest-900 text-xs font-medium text-slate-600 transition"
                >
                  {p}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="flex items-center gap-2 bg-white border border-stoneborder focus-within:border-forest-800 rounded-2xl p-2 shadow-soft"
            >
              <button
                type="button"
                onClick={toggleVoice}
                title="Voice input (English/Hinglish)"
                className={`p-2.5 rounded-xl border transition ${
                  listening ? "bg-chili-100 border-chili-500 text-chili-600 animate-pulse" : "border-stoneborder text-slate-600 hover:bg-linen"
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Genie — e.g. 'Spicy veg under ₹300, make it two, or swap paneer'"
                className="flex-1 px-2 py-1.5 text-sm focus:outline-none bg-transparent"
              />
              <button
                disabled={sending}
                className="px-4 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white font-semibold text-sm flex items-center gap-1.5 disabled:opacity-50 transition"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Right Persistent Live Bag & Safety Rail (Desktop xl+) */}
      <aside className="hidden xl:flex flex-col w-80 border-l border-stoneborder bg-white/90 shrink-0 overflow-y-auto scrollbar-thin p-4 space-y-4">
        {/* Active Safety Shield Card */}
        <button
          onClick={() => onOpenAccount?.()}
          className="text-left rounded-2xl bg-forest-900 text-white p-4 space-y-2 hover:bg-forest-800 transition shadow-sm"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-saffron-500">
              <ShieldCheck className="w-3.5 h-3.5" /> Guardrails Active
            </span>
            <span className="text-[10.5px] text-emerald-200 underline">Edit</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-semibold capitalize">{user?.diet}</span>
            <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-semibold inline-flex items-center gap-1">
              <MapPin className="w-2.5 h-2.5" /> {user?.city}
            </span>
            {budgetVal > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-semibold">₹{budgetVal} budget</span>
            )}
          </div>
          {user?.allergens?.length > 0 && (
            <div className="text-[11px] text-emerald-100/90">
              Blocking: <strong>{user.allergens.map((a) => a.replace("_", " ")).join(", ")}</strong>
            </div>
          )}
        </button>

        {/* Active Live Order Mini Tracker */}
        {activeOrder && (
          <button
            onClick={() => onOpenOrders?.()}
            className="text-left rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-2 hover:bg-emerald-100/60 transition"
          >
            <div className="flex items-center justify-between text-[11px] font-bold text-emerald-900">
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Active Order
              </span>
              <span>{activeOrder.eta_remaining_minutes}m left</span>
            </div>
            <div className="text-xs font-semibold text-forest-950 truncate">{activeOrder.restaurant_name}</div>
            <div className="h-1.5 bg-white rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all"
                style={{ width: `${Math.max(20, ((ORDER_STAGES.indexOf(activeOrder.status) + 1) / ORDER_STAGES.length) * 100)}%` }}
              />
            </div>
            <div className="text-[10.5px] font-bold text-emerald-800 uppercase tracking-wide">
              {activeOrder.status.replace(/_/g, " ")} • Track →
            </div>
          </button>
        )}

        {/* Live Shopping Bag Panel */}
        <div className="rounded-2xl border border-stoneborder bg-alabaster p-4 flex-1 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-serif font-bold text-base text-forest-950 flex items-center gap-1.5">
              <ShoppingBag className="w-4 h-4 text-saffron-600" /> Live Bag
            </h3>
            {cart && !cart.empty && (
              <button onClick={() => onClearCart?.()} className="text-[11px] text-chili-500 font-semibold hover:underline flex items-center gap-1">
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            )}
          </div>

          {!cart || cart.empty ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-slate-400">
              <ShoppingBag className="w-9 h-9 opacity-30 mb-2" />
              <p className="text-xs font-semibold text-slate-600">Your bag is empty</p>
              <p className="text-[11px] mt-1">Items Genie adds show up here live.</p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-500">
                  {cart.restaurant?.name} • ETA {cart.estimated_eta_minutes}m
                </div>
                {cart.items.map((it) => (
                  <div key={it.dish_id} className="bg-white border border-stoneborder rounded-xl p-2.5 flex items-center gap-2.5">
                    <DishPhoto name={it.name} className="w-11 h-11 shrink-0" rounded="rounded-lg" />
                    <div className="flex-1 min-w-0">
                      <div className="text-[11.5px] font-bold text-forest-950 truncate">{it.name}</div>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-[11px] font-bold text-forest-900">₹{Number(it.line_total).toFixed(0)}</span>
                        <div className="inline-flex items-center border border-stoneborder rounded-md bg-alabaster text-[11px] font-bold">
                          <button onClick={() => onUpdateQty?.(it.dish_id, it.quantity - 1)} className="w-5 h-5 hover:bg-linen">−</button>
                          <span className="px-1.5">{it.quantity}</span>
                          <button onClick={() => onUpdateQty?.(it.dish_id, it.quantity + 1)} className="w-5 h-5 hover:bg-linen">+</button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5 pt-3 border-t border-stoneborder">
                {budgetVal > 0 && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10.5px] font-semibold text-slate-500">
                      <span>Budget usage</span>
                      <span className={cartTotal > budgetVal ? "text-chili-600" : "text-emerald-700"}>
                        ₹{cartTotal.toFixed(0)} / ₹{budgetVal}
                      </span>
                    </div>
                    <div className="h-1.5 bg-white rounded-full overflow-hidden border border-stoneborder/60">
                      <div
                        className={`h-full rounded-full transition-all ${cartTotal > budgetVal ? "bg-chili-500" : "bg-emerald-600"}`}
                        style={{ width: `${budgetPct}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex justify-between text-sm font-extrabold text-forest-950">
                  <span>To pay</span>
                  <span>₹{cart.pricing.total.toFixed(2)}</span>
                </div>
                <button
                  onClick={() => onOpenPreview?.(null)}
                  className="w-full py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold transition"
                >
                  Review bill &amp; checkout →
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Preference Memory: Your Usual */}
        {favorites.length > 0 && (
          <div className="rounded-2xl border border-stoneborder bg-white p-3.5 space-y-2">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Heart className="w-3 h-3 text-chili-500 fill-chili-500" /> Order your usual
            </div>
            <button
              onClick={() => sendMessage("order my usual")}
              className="w-full text-left flex items-center justify-between gap-2 p-2 rounded-xl bg-alabaster hover:bg-linen transition"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-forest-950 truncate">{favorites[0].dish_name}</div>
                <div className="text-[10.5px] text-slate-500 truncate">{favorites[0].restaurant_name} • {favorites[0].times_ordered}× ordered</div>
              </div>
              <span className="text-[11px] font-bold text-forest-900 shrink-0">Reorder</span>
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
