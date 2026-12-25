export const CUISINE_IMAGES = {
  "Biryani": "/images/cuisine-biryani.png",
  "South Indian": "/images/cuisine-south-indian.png",
  "North Indian": "/images/cuisine-north-indian.png",
  "Chinese": "/images/cuisine-chinese.png",
  "Desserts": "/images/cuisine-desserts.png",
  "Street Food": "/images/cuisine-street-food.png",
  "Healthy": "/images/cuisine-healthy.png",
  "Seafood": "/images/cuisine-seafood.png",
};

export function getDishImage(name = "", cuisine = "") {
  const n = String(name).toLowerCase();
  if (/biryani|pulao|rice|khichdi/.test(n)) return "/images/cuisine-biryani.png";
  if (/dosa|idli|vada|upma|sambar/.test(n)) return "/images/cuisine-south-indian.png";
  if (/noodle|manchurian|schezwan|hakka|chilli paneer|kung pao|fried rice/.test(n)) return "/images/cuisine-chinese.png";
  if (/prawn|crab|fish|seafood/.test(n)) return "/images/cuisine-seafood.png";
  if (/brownie|jamun|rasmalai|custard|chikki|sweet|dessert/.test(n)) return "/images/cuisine-desserts.png";
  if (/puri|bhel|pav|dabeli|chaat|vada pav/.test(n)) return "/images/cuisine-street-food.png";
  if (/salad|quinoa|sprouts|millet/.test(n)) return "/images/cuisine-healthy.png";
  if (/paneer|dal|paratha|chicken|mutton|rogan|chole|thali/.test(n)) return "/images/cuisine-north-indian.png";
  return CUISINE_IMAGES[cuisine] || "/images/cuisine-north-indian.png";
}

export function getCuisineImage(cuisine = "") {
  return CUISINE_IMAGES[cuisine] || "/images/hero-feast.png";
}
