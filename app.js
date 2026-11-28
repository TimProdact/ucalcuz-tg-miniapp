import { DEFAULT_PRESETS, calculate, formatUzs, formatPct } from "./calc.js";

const tg = window.Telegram?.WebApp;

function isLightHex(hex) {
  if (!hex || typeof hex !== "string") return true;
  const h = hex.replace("#", "");
  if (h.length !== 6) return true;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 160;
}

function initTelegram() {
  if (!tg) return;
  tg.ready();
  tg.expand();

  const tp = tg.themeParams || {};
  const root = document.documentElement;
  // Time2book base is light; only lightly mirror Telegram when client theme is light.
  if (tp.bg_color && isLightHex(tp.bg_color)) {
    root.style.setProperty("--bg", tp.bg_color);
  }
  if (tp.secondary_bg_color && isLightHex(tp.secondary_bg_color)) {
    root.style.setProperty("--bg-elevated", tp.secondary_bg_color);
  }
  if (tp.hint_color && isLightHex(tp.bg_color || "#fafafa")) {
    root.style.setProperty("--muted", tp.hint_color);
  }
  if (tp.section_separator_color && isLightHex(tp.bg_color || "#fafafa")) {
    root.style.setProperty("--line", tp.section_separator_color);
  }

  try {
    tg.setHeaderColor("#fafafa");
    tg.setBackgroundColor("#fafafa");
  } catch {
    /* older clients */
  }
}

const els = {
  qty: document.getElementById("qty"),
  sell: document.getElementById("sell"),
  purchaseUsd: document.getElementById("purchaseUsd"),
  weightKg: document.getElementById("weightKg"),
  shippingPerKgUsd: document.getElementById("shippingPerKgUsd"),
  usdToUzs: document.getElementById("usdToUzs"),
  commissionPct: document.getElementById("commissionPct"),
  mpLogisticsUzs: document.getElementById("mpLogisticsUzs"),
  packagingUzs: document.getElementById("packagingUzs"),
  returnsPct: document.getElementById("returnsPct"),
  taxPct: document.getElementById("taxPct"),
  defectPct: document.getElementById("defectPct"),
  batchProfit: document.getElementById("batchProfit"),
  unitProfit: document.getElementById("unitProfit"),
  margin: document.getElementById("margin"),
  revenueUnit: document.getElementById("revenueUnit"),
  unitLanded: document.getElementById("unitLanded"),
  commission: document.getElementById("commission"),
  logistics: document.getElementById("logistics"),
  packaging: document.getElementById("packaging"),
  returns: document.getElementById("returns"),
  tax: document.getElementById("tax"),
  unitCosts: document.getElementById("unitCosts"),
  meta: document.getElementById("meta"),
  presetToggle: document.getElementById("presetToggle"),
  presets: document.getElementById("presets"),
  productUrl: document.getElementById("productUrl"),
  fetchMeta: document.getElementById("fetchMeta"),
  ogPreview: document.getElementById("ogPreview"),
  ogImage: document.getElementById("ogImage"),
  ogTitle: document.getElementById("ogTitle"),
};

function fillPresets(p = DEFAULT_PRESETS) {
  els.purchaseUsd.value = p.purchaseUsd;
  els.weightKg.value = p.weightKg;
  els.shippingPerKgUsd.value = p.shippingPerKgUsd;
  els.usdToUzs.value = p.usdToUzs;
  els.commissionPct.value = p.commissionRate * 100;
  els.mpLogisticsUzs.value = p.mpLogisticsUzs;
  els.packagingUzs.value = p.packagingUzs;
  els.returnsPct.value = p.returnsRate * 100;
  els.taxPct.value = p.taxRate * 100;
  els.defectPct.value = p.defectRate * 100;
}

function readPresets() {
  return {
    purchaseUsd: num(els.purchaseUsd.value),
    weightKg: num(els.weightKg.value),
    shippingPerKgUsd: num(els.shippingPerKgUsd.value),
    usdToUzs: num(els.usdToUzs.value),
    commissionRate: num(els.commissionPct.value) / 100,
    mpLogisticsUzs: num(els.mpLogisticsUzs.value),
    packagingUzs: num(els.packagingUzs.value),
    returnsRate: num(els.returnsPct.value) / 100,
    taxRate: num(els.taxPct.value) / 100,
    defectRate: num(els.defectPct.value) / 100,
  };
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function setProfitClass(el, value) {
  el.classList.remove("positive", "negative");
  if (value > 0) el.classList.add("positive");
  else if (value < 0) el.classList.add("negative");
}

function render() {
  const result = calculate(els.qty.value, els.sell.value, readPresets());

  els.batchProfit.textContent = formatUzs(result.batchProfitUzs);
  els.unitProfit.textContent = formatUzs(result.unitProfitUzs);
  els.margin.textContent = formatPct(result.marginPct);
  setProfitClass(els.batchProfit, result.batchProfitUzs);
  setProfitClass(els.unitProfit, result.unitProfitUzs);
  setProfitClass(els.margin, result.marginPct);

  els.revenueUnit.textContent = formatUzs(result.sellPrice);
  els.unitLanded.textContent = formatUzs(result.unitLandedUzs);
  els.commission.textContent = formatUzs(result.commissionUzs);
  els.logistics.textContent = formatUzs(result.logisticsUzs);
  els.packaging.textContent = formatUzs(result.packagingUzs);
  els.returns.textContent = formatUzs(result.returnsUzs);
  els.tax.textContent = formatUzs(result.taxUzs);
  els.unitCosts.textContent = formatUzs(result.unitCostsUzs);

  const sellable = result.sellableUnits;
  els.meta.textContent =
    `Продаваемых ед.: ${sellable.toFixed(1)} из ${result.quantity}` +
    ` · выручка партии: ${formatUzs(result.revenueUzs)}` +
    ` · закупка партии: ${formatUzs(result.purchaseBatchUzs)}` +
    ` · доставка партии: ${formatUzs(result.shippingBatchUzs)}`;
}

function bindLive() {
  const inputs = [
    els.qty,
    els.sell,
    els.purchaseUsd,
    els.weightKg,
    els.shippingPerKgUsd,
    els.usdToUzs,
    els.commissionPct,
    els.mpLogisticsUzs,
    els.packagingUzs,
    els.returnsPct,
    els.taxPct,
    els.defectPct,
  ];
  for (const input of inputs) {
    input.addEventListener("input", render);
  }
}

els.presetToggle.addEventListener("click", () => {
  const open = els.presets.classList.toggle("open");
  els.presetToggle.setAttribute("aria-expanded", String(open));
});

/** Простой OG-превью через публичный микросервис (best-effort). */
els.fetchMeta.addEventListener("click", async () => {
  const url = (els.productUrl.value || "").trim();
  if (!url) return;

  els.fetchMeta.disabled = true;
  els.fetchMeta.textContent = "…";
  try {
    const api = `https://api.microlink.io/?url=${encodeURIComponent(url)}`;
    const res = await fetch(api);
    if (!res.ok) throw new Error("fetch failed");
    const data = await res.json();
    const meta = data?.data || {};
    const title = meta.title || meta.publisher || url;
    const image = meta.image?.url || meta.logo?.url || "";

    els.ogTitle.textContent = title;
    if (image) {
      els.ogImage.src = image;
      els.ogImage.style.display = "";
    } else {
      els.ogImage.removeAttribute("src");
      els.ogImage.style.display = "none";
    }
    els.ogPreview.classList.add("show");
  } catch {
    els.ogTitle.textContent = "Не удалось подтянуть превью";
    els.ogImage.style.display = "none";
    els.ogPreview.classList.add("show");
  } finally {
    els.fetchMeta.disabled = false;
    els.fetchMeta.textContent = "Подтянуть";
  }
});

initTelegram();
fillPresets();
bindLive();
render();
