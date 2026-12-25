import React, { useState } from "react";

const CUISINE_MEDIA = {
  "Biryani": {
    url: "/images/cuisine-biryani.jpg",
    bg: "from-amber-800 via-orange-700 to-forest-900",
    emoji: "🍛",
  },
  "South Indian": {
    url: "/images/cuisine-south-indian.jpg",
    fallback: "/images/hero-feast.jpg",
    bg: "from-amber-600 via-yellow-700 to-forest-900",
    emoji: "🥞",
  },
  "North Indian": {
    url: "/images/cuisine-north-indian.jpg",
    bg: "from-orange-700 via-chili-600 to-amber-900",
    emoji: "🍲",
  },
  "Chinese": {
    url: "/images/cuisine-chinese.jpg",
    bg: "from-rose-800 via-amber-800 to-slate-900",
    emoji: "🍜",
  },
  "Desserts": {
    url: "/images/cuisine-desserts.jpg",
    fallback: "/images/hero-feast.jpg",
    bg: "from-amber-500 via-rose-600 to-amber-800",
    emoji: "🍮",
  },
  "Street Food": {
    url: "/images/cuisine-street-food.jpg",
    bg: "from-emerald-800 via-amber-700 to-chili-600",
    emoji: "🥟",
  },
  "Healthy": {
    url: "/images/cuisine-healthy.jpg",
    bg: "from-forest-800 via-emerald-700 to-lime-800",
    emoji: "🥗",
  },
  "Seafood": {
    url: "/images/cuisine-seafood.jpg",
    bg: "from-teal-800 via-chili-600 to-slate-900",
    emoji: "🦐",
  },
};

export function inferCuisineFromDish(name = "", fallback = "North Indian") {
  const n = String(name).toLowerCase();
  if (/biryani|pulao|khichdi|lemon rice|jeera rice/.test(n)) return "Biryani";
  if (/dosa|idli|vada|upma|sambar/.test(n)) return "South Indian";
  if (/noodle|manchurian|schezwan|hakka|chilli paneer|kung pao|fried rice/.test(n)) return "Chinese";
  if (/prawn|crab|fish/.test(n)) return "Seafood";
  if (/brownie|jamun|rasmalai|custard|chikki/.test(n)) return "Desserts";
  if (/puri|bhel|pav|dabeli|chaat/.test(n)) return "Street Food";
  if (/salad|quinoa|sprouts|millet/.test(n)) return "Healthy";
  return CUISINE_MEDIA[fallback] ? fallback : "North Indian";
}

export default function DishPhoto({ name = "", cuisine = "", srcOverride = "", className = "h-36 w-full", rounded = "rounded-2xl", children }) {
  const key = cuisine && CUISINE_MEDIA[cuisine] ? cuisine : inferCuisineFromDish(name, cuisine);
  const meta = CUISINE_MEDIA[key] || CUISINE_MEDIA["North Indian"];
  const [src, setSrc] = useState(srcOverride || meta.url);
  const [failed, setFailed] = useState(false);

  const handleErr = () => {
    if (meta.fallback && src !== meta.fallback) setSrc(meta.fallback);
    else setFailed(true);
  };

  return (
    <div className={`relative overflow-hidden bg-gradient-to-br ${meta.bg} ${rounded} ${className}`}>
      {!failed ? (
        <img
          src={src}
          alt={name || key}
          loading="lazy"
          onError={handleErr}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center text-white/95 select-none">
          <span className="text-4xl">{meta.emoji}</span>
        </div>
      )}
      {children}
    </div>
  );
}

export const CUISINE_LIST = Object.entries(CUISINE_MEDIA).map(([name, info]) => ({
  name,
  ...info,
}));
