import React from "react";

/** Authentic Indian FSSAI-style square dietary indicator + crisp label. */
export function DietDot({ vegType = "veg", jain = false, showLabel = true }) {
  const isJain = Boolean(jain);
  const isVeg = vegType === "veg";
  const isEgg = vegType === "egg";

  const border = isJain || isVeg ? "border-emerald-700" : isEgg ? "border-amber-600" : "border-chili-500";
  const fill = isJain || isVeg ? "bg-emerald-700" : isEgg ? "bg-amber-600" : "bg-chili-500";
  const textColor = isJain || isVeg ? "text-emerald-800" : isEgg ? "text-amber-700" : "text-chili-600";
  const label = isJain ? "Jain" : isVeg ? "Veg" : isEgg ? "Egg" : "Non-Veg";

  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${textColor}`}>
      <span className={`w-3.5 h-3.5 rounded-[3px] border-[1.5px] ${border} bg-white flex items-center justify-center shrink-0`}>
        <span className={`w-1.5 h-1.5 rounded-full ${fill}`} />
      </span>
      {showLabel && <span>{label}</span>}
    </span>
  );
}

export function VegBadge({ vegType, jain }) {
  return <DietDot vegType={vegType} jain={jain} showLabel />;
}

export function SpiceBadge({ level = 0 }) {
  const n = Math.max(0, Math.min(5, Number(level)));
  if (n === 0) return <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-linen text-slate-600">Mild</span>;
  if (n <= 2) return <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-saffron-50 text-saffron-600">Gentle {n}/5</span>;
  return <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-chili-100 text-chili-600">{"●".repeat(Math.min(3, n - 1))} Spicy {n}/5</span>;
}

export function SafeMarkdown({ text }) {
  const lines = String(text || "").split("\n");
  return (
    <div className="space-y-1.5 text-[14px] leading-relaxed break-words">
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-1" />;
        if (line.startsWith("### ")) {
          return (
            <h4 key={i} className="font-serif font-semibold text-[16px] text-forest-900 pt-1">
              {inlineFormat(line.slice(4))}
            </h4>
          );
        }
        if (line.startsWith("- ")) {
          return (
            <div key={i} className="flex gap-2 pl-0.5">
              <span className="text-saffron-500 font-bold">•</span>
              <span>{inlineFormat(line.slice(2))}</span>
            </div>
          );
        }
        return <p key={i}>{inlineFormat(line)}</p>;
      })}
    </div>
  );
}

function inlineFormat(s) {
  const parts = s.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return parts.map((p, idx) => {
    if (p.startsWith("`") && p.endsWith("`")) {
      return (
        <code key={idx} className="font-mono text-[11.5px] bg-linen text-forest-900 px-1.5 py-0.5 rounded">
          {p.slice(1, -1)}
        </code>
      );
    }
    if (p.startsWith("**") && p.endsWith("**")) {
      return <strong key={idx} className="font-semibold text-charcoal">{p.slice(2, -2)}</strong>;
    }
    if (p.startsWith("*") && p.endsWith("*")) {
      return <em key={idx} className="text-slate-600">{p.slice(1, -1)}</em>;
    }
    return <React.Fragment key={idx}>{p}</React.Fragment>;
  });
}
