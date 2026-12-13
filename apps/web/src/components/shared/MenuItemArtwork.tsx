import { useId } from "react";
import Image from "next/image";
import { Coffee } from "lucide-react";

const FOOD_ASSETS: Record<string, string> = {
  "banana-crisp-delight": "212054",
  "chicken-wings": "212139",
  "rolled-choco-french-toast": "212148",
  gohyong: "212155",
  gyoza: "212201",
  "mix-dimsum": "212209",
  "mozzarella-stick": "212216",
  "french-fries": "212222",
  "snack-platter": "212229",
  "beef-miso-ramen": "212240",
  "chicken-shio-ramen": "212247",
  "chicken-katsu-miso-ramen": "212258",
  "mushroom-shio-ramen": "212306",
  "sweet-n-spicy": "212456",
  "chicken-teriyaki": "212523",
  "original-gyudon": "212552",
  "spaghetti-creamy-beef": "212611",
  "nasi-bakar-tuna": "212627",
  "ayam-suwir-sambal-matah": "212642",
  "ayam-mentega": "212652",
  "oriental-fried-rice": "212702",
  "beef-curry-fried-rice": "212910",
  "chicken-curry-rice": "212916",
  "mushroom-soup": "212925",
  "kaktus-summer-salad-tuna": "212931",
  "kaktus-summer-salad-chicken": "212931",
};

const DRINK_STYLES: Record<
  string,
  { color: string; accent: string; garnish: string }
> = {
  "kopi-susu-kaktus": {
    color: "#a96d42",
    accent: "#ead4b5",
    garnish: "coffee",
  },
  opuntia: { color: "#74452f", accent: "#d6b487", garnish: "coffee" },
  spezia: { color: "#87502e", accent: "#e3c078", garnish: "spice" },
  "caramel-macchiato": {
    color: "#a96532",
    accent: "#f1d4a6",
    garnish: "caramel",
  },
  "creamy-caramel-macchiato": {
    color: "#bc7746",
    accent: "#f4dfbf",
    garnish: "caramel",
  },
  "banana-caramel-latte": {
    color: "#b77d3f",
    accent: "#f0d69a",
    garnish: "banana",
  },
  "toffee-nut-macchiato": {
    color: "#8a5836",
    accent: "#e1c397",
    garnish: "nut",
  },
  "peppermint-mocha": { color: "#56362c", accent: "#d2e3c5", garnish: "mint" },
  "vanilla-latte": { color: "#b58a65", accent: "#f4e2c5", garnish: "vanilla" },
  "caramel-latte": { color: "#a66c43", accent: "#e8c493", garnish: "caramel" },
  "salted-caramel-latte": {
    color: "#9f693e",
    accent: "#e8d5b4",
    garnish: "salt",
  },
  "french-latte": { color: "#9a6548", accent: "#eddbbf", garnish: "coffee" },
  "pandan-latte": { color: "#648342", accent: "#d8dfac", garnish: "pandan" },
  "hazelnut-latte": { color: "#865437", accent: "#dcc29d", garnish: "nut" },
  "butterscotch-latte": {
    color: "#b27b41",
    accent: "#f2d6a1",
    garnish: "caramel",
  },
  "pistachio-latte": { color: "#82945a", accent: "#dfe2bd", garnish: "nut" },
  espresso: { color: "#38251e", accent: "#ba8756", garnish: "coffee" },
  black: { color: "#281d19", accent: "#a06b42", garnish: "coffee" },
  white: { color: "#b9916d", accent: "#f5e4cc", garnish: "milk" },
  mocha: { color: "#59372b", accent: "#d3ad86", garnish: "chocolate" },
  "kaktus-creamy-latte": {
    color: "#9b6846",
    accent: "#eee0c8",
    garnish: "coffee",
  },
  "charcoal-latte": {
    color: "#34383a",
    accent: "#b6c2bd",
    garnish: "charcoal",
  },
  "matcha-latte": { color: "#718744", accent: "#e1e7c3", garnish: "matcha" },
  "red-velvet-latte": { color: "#b9424d", accent: "#f1d8cd", garnish: "berry" },
  "chocolate-dark": {
    color: "#43271e",
    accent: "#bb8b6a",
    garnish: "chocolate",
  },
  "chocolate-berry": { color: "#874553", accent: "#ebc4cf", garnish: "berry" },
  "chocolate-banana": {
    color: "#70442d",
    accent: "#e2c377",
    garnish: "banana",
  },
  "chocolate-hazelnut": { color: "#5f392a", accent: "#d0a879", garnish: "nut" },
  "chocolate-mint": { color: "#49392e", accent: "#b9d8b4", garnish: "mint" },
  "chocolate-pistacio": { color: "#615536", accent: "#d2d2a2", garnish: "nut" },
  "yakult-matcha-bliss": {
    color: "#8ca957",
    accent: "#e7e8c6",
    garnish: "matcha",
  },
  "sahara-breezy": { color: "#2c9fb7", accent: "#b8e9e4", garnish: "citrus" },
  "oasis-coco": { color: "#e5d6bd", accent: "#fff4dc", garnish: "coconut" },
  "lychee-tea": { color: "#e98681", accent: "#f7d3c6", garnish: "lychee" },
  "berry-frizz": { color: "#bd405d", accent: "#f5c0ce", garnish: "berry" },
  "peach-mojito": { color: "#e4a24e", accent: "#f7db9a", garnish: "mint" },
  "black-flavored-coffee": {
    color: "#3b2922",
    accent: "#bb8154",
    garnish: "coffee",
  },
  "earl-grey": { color: "#bd9b71", accent: "#f2dfbe", garnish: "tea" },
  camomile: { color: "#d5ad53", accent: "#f5e9bd", garnish: "flower" },
  "english-breakfast": { color: "#a66f45", accent: "#e8c79c", garnish: "tea" },
  "thai-tea": { color: "#df7d2c", accent: "#f5d39c", garnish: "tea" },
  "lemon-tea": { color: "#d8a52e", accent: "#f4e6a8", garnish: "citrus" },
  "kaktus-milk-tea": { color: "#bb8a61", accent: "#f3dfc1", garnish: "pearls" },
  "chamomile-honey-tea": {
    color: "#d5ad55",
    accent: "#f5e8b7",
    garnish: "flower",
  },
};

function productSlug(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s*\((reguler|large|tuna|chicken)\)/g, "-$1")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function DrinkIllustration({
  name,
  style,
}: {
  name: string;
  style: { color: string; accent: string; garnish: string };
}) {
  const id = productSlug(name);
  const uid = useId().replace(/:/g, "");
  const defId = `${id}-${uid}`;
  const milkBase = [
    "kopi-susu-kaktus",
    "opuntia",
    "caramel-macchiato",
    "creamy-caramel-macchiato",
    "banana-caramel-latte",
    "toffee-nut-macchiato",
    "vanilla-latte",
    "caramel-latte",
    "salted-caramel-latte",
    "french-latte",
    "pandan-latte",
    "hazelnut-latte",
    "butterscotch-latte",
    "pistachio-latte",
    "white",
    "kaktus-creamy-latte",
    "matcha-latte",
    "red-velvet-latte",
  ].includes(id.replace(/-(reguler|large)$/, ""));
  const iced = !["espresso"].includes(id);
  return (
    <svg
      viewBox="0 0 160 160"
      role="img"
      aria-label={`Ilustrasi sementara ${name}`}
      className="h-full w-full"
    >
      <defs>
        <linearGradient id={`bg-${defId}`} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#16291d" />
          <stop offset=".55" stopColor="#111a14" />
          <stop offset="1" stopColor="#0d0d0d" />
        </linearGradient>
        <linearGradient id={`liquid-${defId}`} x1="0" x2="1" y1="0" y2=".25">
          <stop stopColor={style.accent} />
          <stop offset=".25" stopColor={style.color} />
          <stop offset=".78" stopColor={style.color} />
          <stop offset="1" stopColor={style.accent} />
        </linearGradient>
        <linearGradient id={`glass-${defId}`} x1="0" x2="1" y1="0" y2="0">
          <stop stopColor="#fff" stopOpacity=".76" />
          <stop offset=".12" stopColor="#fff" stopOpacity=".08" />
          <stop offset=".78" stopColor="#fff" stopOpacity=".04" />
          <stop offset="1" stopColor="#fff" stopOpacity=".72" />
        </linearGradient>
        <clipPath id={`cup-${defId}`}>
          <path d="M43 36h74l-10 96q-1 8-10 8H63q-9 0-10-8z" />
        </clipPath>
        <filter
          id={`shadow-${defId}`}
          x="-50%"
          y="-50%"
          width="200%"
          height="200%"
        >
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      <rect width="160" height="160" rx="18" fill={`url(#bg-${defId})`} />
      <path
        d="M0 48q20-25 42 0t42 0 42 0 34-7v-41H0z"
        fill="#79db8d"
        opacity=".08"
      />
      <path
        d="M0 128q20-19 42 0t42 0 42 0 34-7v39H0z"
        fill="#79db8d"
        opacity=".06"
      />
      <ellipse
        cx="80"
        cy="145"
        rx="42"
        ry="6"
        fill="#000000"
        opacity=".45"
        filter={`url(#shadow-${defId})`}
      />
      <g clipPath={`url(#cup-${defId})`}>
        <rect
          x="42"
          y="35"
          width="76"
          height="104"
          fill={`url(#liquid-${defId})`}
        />
        {milkBase && (
          <>
            <path
              d="M43 98q19-9 38 0t38 0v42H43z"
              fill="#f1e5cf"
              opacity=".96"
            />
            <path
              d="M43 91q18 9 37 0t39 0v11q-20 8-39 0t-37 0z"
              fill="#ead3b1"
              opacity=".8"
            />
          </>
        )}
        {iced && (
          <g
            fill="#f9ffff"
            fillOpacity=".65"
            stroke="#fff"
            strokeOpacity=".78"
            strokeWidth="1.2"
          >
            <path d="m51 41 13-4 6 11-12 6z" />
            <path d="m75 39 13-4 7 12-13 5z" />
            <path d="m97 43 13-4 6 11-13 5z" />
            <path d="m60 62 10-3 5 10-10 4z" />
            <path d="m91 61 11-4 6 11-11 4z" />
          </g>
        )}
        {style.garnish === "pearls" && (
          <g fill="#39291f">
            <circle cx="59" cy="127" r="4" />
            <circle cx="71" cy="132" r="4" />
            <circle cx="83" cy="126" r="4" />
            <circle cx="96" cy="132" r="4" />
            <circle cx="108" cy="126" r="4" />
          </g>
        )}
        {style.garnish === "charcoal" && (
          <g fill="#25282a" opacity=".8">
            <circle cx="62" cy="83" r="2" />
            <circle cx="73" cy="73" r="2" />
            <circle cx="96" cy="88" r="2" />
            <circle cx="106" cy="78" r="2" />
          </g>
        )}
      </g>
      <path
        d="M43 36h74l-10 96q-1 8-10 8H63q-9 0-10-8z"
        fill={`url(#glass-${defId})`}
        stroke="#fff"
        strokeOpacity=".92"
        strokeWidth="2.4"
      />
      <ellipse
        cx="80"
        cy="36"
        rx="37"
        ry="7"
        fill="#f9f8ef"
        fillOpacity=".72"
        stroke="#fff"
        strokeWidth="2"
      />
      <ellipse
        cx="80"
        cy="37"
        rx="31"
        ry="4"
        fill={style.color}
        fillOpacity=".76"
      />
      {iced && (
        <g fill="#fff" fillOpacity=".76" stroke="#fff" strokeWidth=".8">
          <path d="m53 33 9-6 8 7-9 5z" />
          <path d="m74 32 9-7 8 8-9 5z" />
          <path d="m94 32 9-6 8 7-9 5z" />
        </g>
      )}
      <path
        d="M105 34 118 14"
        stroke="#63795c"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {(style.garnish === "mint" ||
        style.garnish === "matcha" ||
        style.garnish === "pandan" ||
        style.garnish === "lychee") && (
        <g fill="#4c7847">
          <ellipse
            cx="117"
            cy="24"
            rx="4"
            ry="9"
            transform="rotate(32 117 24)"
          />
          <ellipse
            cx="125"
            cy="20"
            rx="3.5"
            ry="8"
            transform="rotate(64 125 20)"
          />
        </g>
      )}
      {(style.garnish === "citrus" ||
        style.garnish === "berry" ||
        style.garnish === "banana" ||
        style.garnish === "flower") && (
        <g>
          <circle
            cx="118"
            cy="27"
            r="8"
            fill={style.accent}
            stroke="#fff"
            strokeWidth="1.5"
          />
          <circle cx="118" cy="27" r="1.5" fill="#fff" opacity=".8" />
        </g>
      )}
      <g
        fill="none"
        stroke="#fff"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.6"
        opacity=".96"
      >
        <path d="M80 77v25m0-25q-11-14-16-3v10q0 5 7 5h9m0-12q11-14 16-3v10q0 5-7 5h-9m-9 16q0 9 9 9t9-9m-19 13h20" />
      </g>
      <text
        x="80"
        y="122"
        fill="#fff"
        fontSize="8"
        fontFamily="Arial,sans-serif"
        fontWeight="700"
        textAnchor="middle"
        letterSpacing="1"
      >
        KAKTUS
      </text>
      <path
        d="M50 48v69"
        stroke="#fff"
        strokeOpacity=".45"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M110 50v60"
        stroke="#fff"
        strokeOpacity=".3"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function normalizeImageSrc(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (
    !trimmed.startsWith("/") &&
    !trimmed.startsWith("http://") &&
    !trimmed.startsWith("https://")
  ) {
    return null;
  }
  try {
    return encodeURI(decodeURI(trimmed));
  } catch {
    return encodeURI(trimmed);
  }
}

export function MenuItemArtwork({
  id,
  name,
  category,
  imageUrl,
  sizes = "96px",
}: {
  id?: string;
  name: string;
  category: string;
  imageUrl?: string | null;
  sizes?: string;
}) {
  const slug = productSlug(name);
  const poster = FOOD_ASSETS[slug];
  const src =
    normalizeImageSrc(imageUrl) ??
    (poster
      ? encodeURI(`/images/menu/makan/Screenshot 2026-12-03 ${poster}.png`)
      : null);
  const drinkSlug = slug.replace(/-(reguler|large)$/, "");
  const drinkStyle =
    DRINK_STYLES[drinkSlug] ??
    (category === "SIGNATURE"
      ? DRINK_STYLES["kaktus-creamy-latte"]
      : undefined);

  if (src) {
    return (
      <Image src={src} alt={name} fill sizes={sizes} className="object-cover" />
    );
  }

  if (drinkStyle)
    return (
      <DrinkIllustration key={id ?? slug} name={name} style={drinkStyle} />
    );
  return <Coffee className="h-5 w-5 text-kaktus-green" aria-hidden="true" />;
}
