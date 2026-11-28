/**
 * Best-effort product preview for China marketplaces.
 * Alibaba/1688 often block meta scrapers → URL slug + screenshot fallbacks.
 */

const PLATFORM_RE = [
  { re: /alibaba\.com/i, name: "Alibaba" },
  { re: /1688\.com/i, name: "1688" },
  { re: /taobao\.com|tmall\.com/i, name: "Taobao" },
  { re: /yangkeduo\.com|pinduoduo\.com/i, name: "PDD" },
  { re: /jd\.com/i, name: "JD" },
  { re: /uzum\.uz/i, name: "Uzum" },
];

export function detectPlatform(url) {
  for (const p of PLATFORM_RE) {
    if (p.re.test(url)) return p.name;
  }
  return null;
}

export function titleFromUrl(url) {
  try {
    const u = new URL(url);
    const path = decodeURIComponent(u.pathname);

    // Alibaba: /product-detail/NAME_ID.html
    let m = path.match(/\/product-detail\/(.+?)(?:_\d+)?\.html?/i);
    if (m) return humanizeSlug(m[1]);

    // 1688: /offer/ID.html — no title in path
    m = path.match(/\/offer\/(\d+)/i);
    if (m) return `1688 · offer ${m[1]}`;

    // Taobao/JD query id
    const id = u.searchParams.get("id");
    if (id) {
      const host = detectPlatform(url) || u.hostname.replace(/^www\./, "");
      return `${host} · #${id}`;
    }

    // Generic last path segment
    const seg = path.split("/").filter(Boolean).pop() || "";
    const cleaned = seg.replace(/\.(html?|php|aspx)$/i, "").replace(/[_-]+\d+$/, "");
    if (cleaned.length > 3) return humanizeSlug(cleaned);
  } catch {
    /* ignore */
  }
  return null;
}

function humanizeSlug(slug) {
  return slug
    .replace(/[_+]+/g, "-")
    .split("-")
    .filter(Boolean)
    .map((w) => {
      if (/^\d+$/.test(w)) return w;
      if (w.length <= 2) return w.toUpperCase();
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    })
    .join(" ")
    .trim()
    .slice(0, 160);
}

function screenshotCandidates(url) {
  // Fallbacks when marketplace blocks og:image scrapers (esp. Alibaba)
  return [
    `https://s.wordpress.com/mshots/v1/${encodeURIComponent(url)}?w=400`,
    `https://image.thum.io/get/noanimate/width/400/crop/300/${url}`,
  ];
}

function pickImage(meta) {
  const img = meta?.image;
  if (!img) return "";
  if (typeof img === "string") return img;
  return img.url || img.src || "";
}

function pickPrice(meta) {
  const candidates = [meta?.price, meta?.offers?.price, meta?.offers?.[0]?.price].filter(Boolean);
  for (const raw of candidates) {
    const n = Number(String(raw).replace(/[^\d.]/g, ""));
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

async function tryMicrolink(url) {
  const api = `https://api.microlink.io/?url=${encodeURIComponent(url)}&palette=false`;
  const res = await fetch(api);
  const data = await res.json().catch(() => null);
  if (!data || data.status !== "success") {
    const err = new Error(data?.code || `microlink ${res.status}`);
    err.code = data?.code;
    throw err;
  }
  const meta = data.data || {};
  return {
    title: meta.title || meta.publisher || null,
    image: pickImage(meta) || meta.logo?.url || "",
    price: pickPrice(meta),
    source: "microlink",
  };
}

async function tryHtmlMeta(url) {
  const proxies = [
    (u) => `https://api.allorigins.win/raw?url=${encodeURIComponent(u)}`,
    (u) => `https://corsproxy.io/?${encodeURIComponent(u)}`,
  ];

  let html = "";
  for (const build of proxies) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 12000);
      const res = await fetch(build(url), { signal: ctrl.signal });
      clearTimeout(t);
      if (!res.ok) continue;
      html = await res.text();
      if (html.length > 200) break;
    } catch {
      /* next proxy */
    }
  }
  if (!html) throw new Error("html proxy failed");

  const title =
    metaContent(html, "og:title") ||
    metaContent(html, "twitter:title") ||
    (html.match(/<title[^>]*>([^<]+)/i) || [])[1]?.trim() ||
    null;

  let image =
    metaContent(html, "og:image") ||
    metaContent(html, "og:image:url") ||
    metaContent(html, "twitter:image") ||
    "";

  if (image.startsWith("//")) image = `https:${image}`;

  const priceRaw =
    metaContent(html, "og:price:amount") ||
    metaContent(html, "product:price:amount") ||
    metaContent(html, "twitter:data1");
  let price = null;
  if (priceRaw) {
    const n = Number(String(priceRaw).replace(/[^\d.]/g, ""));
    if (Number.isFinite(n) && n > 0) price = n;
  }

  return { title, image, price, source: "html" };
}

function metaContent(html, prop) {
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${escapeRe(prop)}["'][^>]+content=["']([^"']+)["']`,
      "i",
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escapeRe(prop)}["']`,
      "i",
    ),
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) return decodeHtml(m[1].trim());
  }
  return null;
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function decodeHtml(s) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

/**
 * @param {string} rawUrl
 * @returns {Promise<{ title: string, image: string, price: number|null, hint: string, platform: string|null }>}
 */
export async function fetchProductPreview(rawUrl) {
  const url = normalizeUrl(rawUrl);
  const platform = detectPlatform(url);
  const slugTitle = titleFromUrl(url);

  let title = slugTitle;
  let image = "";
  let price = null;
  let source = "url";

  // 1) microlink
  try {
    const m = await tryMicrolink(url);
    title = m.title || title;
    image = m.image || image;
    price = m.price ?? price;
    source = m.source;
  } catch {
    // 2) HTML via CORS proxy
    try {
      const h = await tryHtmlMeta(url);
      title = h.title || title;
      image = h.image || image;
      price = h.price ?? price;
      source = h.source;
    } catch {
      /* fall through */
    }
  }

  // 3) screenshot fallback (esp. Alibaba)
  if (!image) {
    image = screenshotCandidates(url)[0];
    if (source === "url") source = "screenshot";
  }

  if (!title) {
    title = platform ? `${platform} · товар` : "Товар по ссылке";
  }

  const blocked = /alibaba|1688/i.test(url) && source !== "microlink" && source !== "html";
  const hint = blocked
    ? `${platform || "Площадка"} блокирует метаданные · название из ссылки, картинка — превью страницы. Цену проверьте вручную.`
    : source === "microlink" || source === "html"
      ? "Превью подтянуто · проверьте закупку в параметрах"
      : "Частичное превью · проверьте поля вручную";

  return { title, image, price, hint, platform, source, url };
}

function normalizeUrl(raw) {
  let s = String(raw || "").trim();
  if (!s) throw new Error("empty url");
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  // strip tracking junk that sometimes confuses scrapers
  try {
    const u = new URL(s);
    for (const key of [...u.searchParams.keys()]) {
      if (/^(spm|scm|pvid|impid|bxsign|businessType|cardType)$/i.test(key)) {
        u.searchParams.delete(key);
      }
    }
    return u.toString();
  } catch {
    return s;
  }
}
