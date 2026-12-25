import React, { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Clock,
  Mic,
  MicOff,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { apiFetch, streamChat } from "../lib/api";
import { DietDot, SafeMarkdown, SpiceBadge } from "./Badges";
import DishPhoto from "./DishPhoto";

const QUICK_PROMPTS = [
  "Order something spicy under ₹300 in 30 mins, no peanuts",
  "Light Jain lunch nearby",
  "A dessert under ₹150",
  "Order 10 paneer biryanis for the office",
  "Order from Dosa Junction 7, whatever they recommend",
  "Show my cart",
  "Track my order",
  "300 ke andar kuch veg dikhao",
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
        <span>Checked {traces.length} tool step{traces.length > 1 ? "s" : ""} • {Math.round(totalMs)}ms</span>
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

export default function ChatView({
  token,
  user,
  initialPrompt,
  onClearInitialPrompt,
  liveOrderEvent,
  onCartSync,
  onOrderSync,
  onAddDish,
  onOpenPreview,
  onOpenAccount,
  toast,
}) {
  const [sessionId, setSessionId] = useState(localStorage.getItem("twiggy_chat_session") || "");
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const endRef = useRef(null);
  const autoSentRef = useRef("");

  const scrollBottom = () => endRef.current?.scrollIntoView({ behavior: "smooth" });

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
          content: `Hello **${(user?.name || "there").split(" ")[0]}** — what are you in the mood for today?\n\nI'm keeping your **${user?.diet}** diet${
            user?.allergens?.length ? `, **no ${user.allergens.join(", ")}**` : ""
          }${user?.budget ? `, and **₹${user.budget}** usual budget` : ""} locked in automatically. Just tell me your craving in English or Hinglish.`,
          metadata: {},
        },
      ]);
    })();
  }, [token, user?.id]);

  // Auto-run prompt launched from Landing Page craving bar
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

  const sendMessage = async (rawText) => {
    const text = String(rawText ?? input ?? "").trim();
    if (!text || sending) return;
    setInput("");
    setSending(true);

    const userMsg = { id: `u_${Date.now()}`, role: "user", content: text, metadata: {} };
    const botId = `b_${Date.now() + 1}`;
    const botMsg = { id: botId, role: "assistant", content: "", metadata: { tool_trace: [] } };
    setMessages((prev) => [...prev, userMsg, botMsg]);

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
              prev.map((m) => (m.id === botId ? { ...m, metadata: { ...(m.metadata || {}), tool_trace: [...streamedTraces] } } : m))
            );
          } else if (ev === "token") {
            streamedText += String(payload?.text || "");
            setMessages((prev) =>
              prev.map((m) => (m.id === botId ? { ...m, content: streamedText } : m))
            );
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
    if (!SR) return toast("Voice input is not supported in this browser", "error");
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
      toast("Mic unavailable or permission denied", "error");
    };
    rec.start();
  };

  const newChat = () => {
    setSessionId("");
    localStorage.removeItem("twiggy_chat_session");
    setMessages([
      { id: "fresh", role: "assistant", content: "Fresh table! Tell me what sounds good today.", metadata: {} },
    ]);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-64px)] bg-alabaster">
      {/* Subtle Concierge Header */}
      <div className="border-b border-stoneborder/70 bg-white/70 px-5 sm:px-8 py-2.5 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Sparkles className="w-4 h-4 text-saffron-500" />
          <span className="font-semibold text-forest-950">Genie Concierge</span>
          <span className="hidden sm:inline text-slate-400">• Always confirms before charging</span>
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
        <div className="bg-saffron-50 border-b border-saffron-500/40 px-5 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-forest-950 shrink-0">
          <span>
            <strong>Ordering paused for safety:</strong> our menus cannot verify{" "}
            <strong className="text-chili-600">{user.unknown_allergens.join(", ")}</strong>. Update your profile to continue.
          </span>
          <button
            onClick={() => onOpenAccount?.()}
            className="px-3 py-1 rounded-full bg-forest-900 text-white font-semibold hover:bg-forest-800 transition"
          >
            Review in Account
          </button>
        </div>
      )}

      {/* Spacious Centered Conversation Stream */}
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
                className={`max-w-[88%] rounded-3xl px-5 py-3.5 ${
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
                  <div className="flex items-center gap-1.5 py-1 text-xs text-slate-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-saffron-500 animate-bounce" />
                    <span className="w-1.5 h-1.5 rounded-full bg-saffron-500 animate-bounce [animation-delay:0.15s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-saffron-500 animate-bounce [animation-delay:0.3s]" />
                    <span className="ml-1">Checking kitchens &amp; allergens…</span>
                  </div>
                )}

                {/* Appetizing Photo Dish Cards */}
                {m.role !== "user" && m.metadata?.dishes?.length > 0 && (
                  <div className="grid sm:grid-cols-2 gap-3 mt-4">
                    {m.metadata.dishes.slice(0, 4).map((d) => (
                      <div key={d.id} className="group bg-alabaster border border-stoneborder rounded-2xl overflow-hidden hover:shadow-soft transition">
                        <DishPhoto name={d.name} className="h-28 w-full" rounded="rounded-none">
                          <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-white/95 text-[10.5px] font-bold text-forest-900 flex items-center gap-1 shadow-sm">
                            <Clock className="w-3 h-3" /> {d.eta_minutes ?? d.prep_minutes}m
                          </div>
                        </DishPhoto>
                        <div className="p-3 space-y-2">
                          <div className="flex justify-between items-start gap-2">
                            <span className="font-bold text-xs leading-snug text-charcoal">{d.name}</span>
                            <span className="font-extrabold text-xs text-forest-900 shrink-0">₹{Number(d.price).toFixed(0)}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <DietDot vegType={d.veg_type} jain={d.jain_friendly} />
                            <SpiceBadge level={d.spice_level} />
                          </div>
                          <button
                            onClick={() => onAddDish(d.id)}
                            className="w-full py-1.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold transition"
                          >
                            + Add to bag
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Clean Receipt-Style Order Preview Card */}
                {m.role !== "user" && m.metadata?.preview && (
                  <div className="mt-4 rounded-2xl border-2 border-saffron-500/60 bg-saffron-50/70 p-4 space-y-2.5">
                    <div className="flex justify-between items-center gap-2">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-saffron-600">Ready for your yes</div>
                        <div className="font-serif font-bold text-base text-forest-950">{m.metadata.preview.restaurant.name}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-extrabold text-lg text-forest-900">₹{m.metadata.preview.pricing.total.toFixed(2)}</div>
                        <div className="text-[11px] text-slate-500">ETA {m.metadata.preview.estimated_eta_minutes} min</div>
                      </div>
                    </div>
                    <button
                      onClick={() => onOpenPreview(m.metadata.preview)}
                      className="w-full py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-white text-xs font-semibold transition"
                    >
                      Review bill &amp; confirm order →
                    </button>
                  </div>
                )}

                {m.role !== "user" && m.metadata?.injection_blocked && (
                  <div className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-forest-50 text-forest-800 text-[11px] font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5" /> Suspicious menu instructions ignored
                  </div>
                )}
              </div>
            </div>
          ))}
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
  );
}
