import { Product } from '../types';

/**
 * Calculates the gross investment cost of a product in DOP (before adjustments).
 */
export function getProductTotalCostDOP(p: Product): number {
    const rate = p.exchange_rate || 58;
    const usdCost = (p.buy_price || 0) + (p.shipping_cost || 0) + (p.origin_tax || 0);
    return (usdCost * rate) + (p.tax_cost || 0) + (p.local_shipping_cost || 0);
}

/**
 * Calculates the sum of all financial adjustments (credits + discounts) in DOP.
 */
export function getProductAllAdjustmentsDOP(p: Product): number {
    const adjustments = p.adjustments || (p as Product & { financial_adjustments?: Product['adjustments'] }).financial_adjustments || [];
    if (!adjustments.length) return 0;
    const rate = p.exchange_rate || 58;
    const adjUSD = adjustments.reduce((sum, adj) => sum + (adj.amount || 0), 0);
    return adjUSD * rate;
}

/**
 * Returns the break-even sale price in DOP so that realized profit equals 0:
 * sale_price - totalCostDOP + allAdjustmentsDOP = 0
 */
export function getProductBreakEvenPriceDOP(p: Product): number {
    const breakEven = getProductTotalCostDOP(p) - getProductAllAdjustmentsDOP(p);
    return Math.max(0, Math.round(breakEven));
}
