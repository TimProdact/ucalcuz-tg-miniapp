/**
 * Unit-economics calc — зеркало CalcEngine.kt (Android Landed Calc).
 */

export const DEFAULT_PRESETS = {
  purchaseUsd: 0.37,
  weightKg: 0.15,
  shippingPerKgUsd: 6.1,
  usdToUzs: 12750,
  commissionRate: 0.15,
  mpLogisticsUzs: 5250,
  packagingUzs: 1000,
  returnsRate: 0.05,
  taxRate: 0,
  defectRate: 0.02,
};

/**
 * @param {number} qty
 * @param {number} sellPrice
 * @param {typeof DEFAULT_PRESETS} p
 */
export function calculate(qty, sellPrice, p = DEFAULT_PRESETS) {
  const q = Math.max(0, Math.floor(Number(qty) || 0));
  const sell = Math.max(0, Number(sellPrice) || 0);
  const defect = clamp(p.defectRate, 0, 0.95);
  const sellable = q * (1 - defect);

  const purchaseBatchUsd = q * p.purchaseUsd;
  const shippingBatchUsd = q * p.weightKg * p.shippingPerKgUsd;
  const purchaseBatchUzs = purchaseBatchUsd * p.usdToUzs;
  const shippingBatchUzs = shippingBatchUsd * p.usdToUzs;
  const unitLanded = sellable > 0 ? (purchaseBatchUzs + shippingBatchUzs) / sellable : 0;

  const commission = sell * p.commissionRate;
  const returns = sell * p.returnsRate;
  const tax = sell * p.taxRate;
  const unitCosts =
    unitLanded + commission + p.mpLogisticsUzs + p.packagingUzs + returns + tax;
  const unitProfit = sell - unitCosts;
  const revenue = sell * sellable;
  const batchProfit = unitProfit * sellable;
  const marginPct = sell > 0 ? (unitProfit / sell) * 100 : 0;

  return {
    quantity: q,
    sellPrice: sell,
    sellableUnits: sellable,
    purchaseBatchUzs,
    shippingBatchUzs,
    unitLandedUzs: unitLanded,
    commissionUzs: commission,
    logisticsUzs: p.mpLogisticsUzs,
    packagingUzs: p.packagingUzs,
    returnsUzs: returns,
    taxUzs: tax,
    unitCostsUzs: unitCosts,
    unitProfitUzs: unitProfit,
    batchProfitUzs: batchProfit,
    marginPct,
    revenueUzs: revenue,
  };
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, Number(v) || 0));
}

export function formatUzs(value) {
  const n = Number(value) || 0;
  const abs = Math.abs(n);
  const formatted = Math.round(abs)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return n < 0 ? `−${formatted} сум` : `${formatted} сум`;
}

export function formatPct(value) {
  return `${(Number(value) || 0).toFixed(1)}%`;
}
