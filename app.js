import { DEFAULT_PRESETS, calculate, formatUzs, formatPct } from "./calc.js?v=20261129e";
import { fetchProductPreview } from "./preview.js?v=20261129e";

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
  tabLink: document.getElementById("tabLink"),
  tabManual: document.getElementById("tabManual"),
  panelLink: document.getElementById("panelLink"),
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
  kpiMain: document.getElementById("kpiMain"),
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
  presetsBody: document.getElementById("presetsBody"),
  presetSummary: document.getElementById("presetSummary"),
  productUrl: document.getElementById("productUrl"),
  fetchMeta: document.getElementById("fetchMeta"),
  ogPreview: document.getElementById("ogPreview"),
  ogImage: document.getElementById("ogImage"),
  ogTitle: document.getElementById("ogTitle"),
  ogHint: document.getElementById("ogHint"),
  copyCalc: document.getElementById("copyCalc"),
  qtyChips: document.getElementById("qtyChips"),
  shipChips: document.getElementById("shipChips"),
  commissionChips: document.getElementById("commissionChips"),
};

let lastResult = null;

function num(v) {
  if (typeof v === "string") {
    v = v.replace(/\s/g, "").replace(",", ".");
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function formatGrouped(n) {
  const abs = Math.round(Math.abs(Number(n) || 0));
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return n < 0 ? `−${formatted}` : formatted;
}

function parseGrouped(str) {
  return num(String(str || "").replace(/[^\d.,\-]/g, ""));
}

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
  syncShipChips();
  syncCommissionChips();
  updatePresetSummary();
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

function marginTone(marginPct) {
  if (marginPct < 0) return "tone-danger";
  if (marginPct < 15) return "tone-warn";
  return "tone-ok";
}

function applyTone(el, tone) {
  el.classList.remove("tone-ok", "tone-warn", "tone-danger");
  el.classList.add(tone);
}

function updatePresetSummary() {
  const p = readPresets();
  const purchase = Number(p.purchaseUsd.toFixed(2));
  els.presetSummary.textContent =
    `Закупка $${purchase} · ${p.weightKg} кг · Комиссия ${(p.commissionRate * 100).toFixed(0)}% · ` +
    `Доставка $${p.shippingPerKgUsd}/кг`;
}

function render() {
  const qty = parseGrouped(els.qty.value);
  const sell = parseGrouped(els.sell.value);
  const result = calculate(qty, sell, readPresets());
  lastResult = result;

  const tone = marginTone(result.marginPct);

  els.batchProfit.textContent = formatUzs(result.batchProfitUzs);
  els.unitProfit.textContent = formatUzs(result.unitProfitUzs);
  els.margin.textContent = formatPct(result.marginPct);

  applyTone(els.kpiMain, tone);
  applyTone(els.batchProfit, tone);
  applyTone(els.unitProfit, tone);
  applyTone(els.margin, tone);

  els.revenueUnit.textContent = formatUzs(result.sellPrice);
  els.unitLanded.textContent = formatUzs(result.unitLandedUzs);
  els.commission.textContent = formatUzs(result.commissionUzs);
  els.logistics.textContent = formatUzs(result.logisticsUzs);
  els.packaging.textContent = formatUzs(result.packagingUzs);
  els.returns.textContent = formatUzs(result.returnsUzs);
  els.tax.textContent = formatUzs(result.taxUzs);
  els.unitCosts.textContent = formatUzs(result.unitCostsUzs);

  els.meta.textContent =
    `Продаваемых ед.: ${result.sellableUnits.toFixed(1)} из ${result.quantity}` +
    ` · выручка партии: ${formatUzs(result.revenueUzs)}` +
    ` · закупка партии: ${formatUzs(result.purchaseBatchUzs)}` +
    ` · доставка партии: ${formatUzs(result.shippingBatchUzs)}`;

  updatePresetSummary();
  syncQtyChips();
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
    input.addEventListener("input", () => {
      if (input === els.shippingPerKgUsd) syncShipChips();
      if (input === els.commissionPct) syncCommissionChips();
      render();
    });
  }

  els.sell.addEventListener("blur", () => {
    const n = parseGrouped(els.sell.value);
    els.sell.value = formatGrouped(n);
  });

  els.qty.addEventListener("blur", () => {
    const n = Math.max(0, Math.floor(parseGrouped(els.qty.value)));
    els.qty.value = String(n);
    syncQtyChips();
  });
}

function setActiveChip(container, predicate) {
  if (!container) return;
  for (const chip of container.querySelectorAll(".chip")) {
    chip.classList.toggle("active", predicate(chip));
  }
}

function syncQtyChips() {
  const q = Math.floor(parseGrouped(els.qty.value));
  setActiveChip(els.qtyChips, (chip) => Number(chip.dataset.qty) === q);
}

function syncShipChips() {
  const v = num(els.shippingPerKgUsd.value);
  setActiveChip(els.shipChips, (chip) => Math.abs(Number(chip.dataset.ship) - v) < 0.05);
}

function syncCommissionChips() {
  const v = num(els.commissionPct.value);
  setActiveChip(els.commissionChips, (chip) => Math.abs(Number(chip.dataset.commission) - v) < 0.05);
}

function setPresetsOpen(open) {
  if (!els.presetsBody || !els.presetToggle) return;
  els.presetsBody.classList.toggle("open", open);
  if (open) {
    els.presetsBody.removeAttribute("hidden");
    els.presetsBody.style.display = "block";
  } else {
    els.presetsBody.setAttribute("hidden", "");
    els.presetsBody.style.display = "none";
  }
  els.presetToggle.setAttribute("aria-expanded", String(open));
}

function openPresets() {
  setPresetsOpen(true);
}

function togglePresets() {
  const open = els.presetToggle.getAttribute("aria-expanded") !== "true";
  setPresetsOpen(open);
}

function jumpToField(id) {
  if (!id) return;
  openPresets();
  const input = document.getElementById(id);
  if (!input) return;
  const field = input.closest(".field");
  requestAnimationFrame(() => {
    field?.scrollIntoView({ behavior: "smooth", block: "center" });
    input.focus({ preventScroll: true });
    field?.classList.add("flash");
    setTimeout(() => field?.classList.remove("flash"), 1200);
  });
}

function showToast(text) {
  let toast = document.querySelector(".toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "toast";
    document.body.appendChild(toast);
  }
  toast.textContent = text;
  toast.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.remove("show"), 1800);
}

function buildCopyText(result) {
  const p = readPresets();
  return [
    "Unit Economics · Uzum",
    `Кол-во: ${result.quantity} шт`,
    `Цена продажи: ${formatUzs(result.sellPrice)}`,
    `Прибыль партии: ${formatUzs(result.batchProfitUzs)}`,
    `Прибыль / ед.: ${formatUzs(result.unitProfitUzs)}`,
    `Маржа: ${formatPct(result.marginPct)}`,
    "",
    "Разбивка / ед.:",
    `· Себестоимость с доставкой: ${formatUzs(result.unitLandedUzs)}`,
    `· Комиссия: ${formatUzs(result.commissionUzs)}`,
    `· Логистика МП: ${formatUzs(result.logisticsUzs)}`,
    `· Упаковка: ${formatUzs(result.packagingUzs)}`,
    `· Возвраты: ${formatUzs(result.returnsUzs)}`,
    `· Налог: ${formatUzs(result.taxUzs)}`,
    `· Всего затрат: ${formatUzs(result.unitCostsUzs)}`,
    "",
    `Параметры: закупка $${p.purchaseUsd} · ${p.weightKg} кг · доставка $${p.shippingPerKgUsd}/кг · комиссия ${(p.commissionRate * 100).toFixed(0)}% · курс ${p.usdToUzs}`,
  ].join("\n");
}

async function copyCalc() {
  if (!lastResult) return;
  const text = buildCopyText(lastResult);
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    if (tg?.HapticFeedback) {
      try {
        tg.HapticFeedback.notificationOccurred("success");
      } catch {
        /* ignore */
      }
    }
    showToast("Скопировано");
  } catch {
    if (tg?.sendData) {
      tg.sendData(JSON.stringify({ type: "calc", text }));
      showToast("Отправлено в бот");
    } else {
      showToast("Не удалось скопировать");
    }
  }
}

function showPreview({ title, image, hint, url }) {
  els.ogTitle.textContent = title || "Товар";
  if (els.ogHint) els.ogHint.textContent = hint || "";
  if (image) {
    const fallbacks = [];
    if (url) {
      fallbacks.push(
        `https://image.thum.io/get/noanimate/width/400/crop/300/${url}`,
        `https://s.wordpress.com/mshots/v1/${encodeURIComponent(url)}?w=400`,
      );
    }
    let attempt = 0;
    const tryImage = (src) => {
      els.ogImage.style.display = "";
      els.ogImage.onerror = () => {
        attempt += 1;
        const next = fallbacks.find((u) => u !== src && attempt <= fallbacks.length);
        if (next && attempt <= 2) tryImage(next);
        else els.ogImage.style.display = "none";
      };
      els.ogImage.src = src;
    };
    tryImage(image);
  } else {
    els.ogImage.removeAttribute("src");
    els.ogImage.style.display = "none";
  }
  els.ogPreview.classList.add("show");
}

function setTab(tab) {
  const isLink = tab === "link";
  els.tabLink.classList.toggle("active", isLink);
  els.tabManual.classList.toggle("active", !isLink);
  els.panelLink.style.display = isLink ? "" : "none";
}

/* bindings */
els.presetToggle?.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();
  togglePresets();
});

// Start collapsed (Telegram WebView sometimes ignores CSS-only hide)
setPresetsOpen(false);

els.tabLink.addEventListener("click", () => setTab("link"));
els.tabManual.addEventListener("click", () => setTab("manual"));

els.qtyChips?.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  els.qty.value = chip.dataset.qty;
  syncQtyChips();
  render();
});

els.shipChips?.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  els.shippingPerKgUsd.value = chip.dataset.ship;
  syncShipChips();
  openPresets();
  render();
});

els.commissionChips?.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  els.commissionPct.value = chip.dataset.commission;
  syncCommissionChips();
  openPresets();
  render();
});

document.querySelectorAll(".row[data-jump]").forEach((row) => {
  row.addEventListener("click", () => {
    const id = row.getAttribute("data-jump");
    if (id) jumpToField(id);
  });
});

els.copyCalc?.addEventListener("click", copyCalc);

els.fetchMeta.addEventListener("click", async () => {
  const url = (els.productUrl.value || "").trim();
  if (!url) {
    showToast("Вставьте ссылку");
    return;
  }

  els.fetchMeta.disabled = true;
  els.fetchMeta.textContent = "…";
  try {
    const preview = await fetchProductPreview(url);
    showPreview(preview);

    if (preview.price != null) {
      els.purchaseUsd.value = Number(preview.price.toFixed(2));
      openPresets();
      jumpToField("purchaseUsd");
    }

    render();
    showToast(preview.platform ? `${preview.platform}: превью готово` : "Превью готово");
  } catch {
    showPreview({
      title: "Не удалось подтянуть превью",
      image: "",
      hint: "Заполните поля вручную",
    });
    showToast("Превью недоступно");
  } finally {
    els.fetchMeta.disabled = false;
    els.fetchMeta.textContent = "Подтянуть";
  }
});

initTelegram();
fillPresets();
els.sell.value = formatGrouped(45000);
els.qty.value = "100";
setTab("link");
bindLive();
render();
