// Money and number formatting. RGS money is integer millionths: 1,000,000 = 1.00 (docs/rgs_docs/RGS.md).

export const MICRO = 1_000_000;

const CURRENCY = {
  USD: { symbol: '$', decimals: 2 },
  CAD: { symbol: 'CA$', decimals: 2 },
  JPY: { symbol: '¥', decimals: 0 },
  EUR: { symbol: '€', decimals: 2 },
  RUB: { symbol: '₽', decimals: 2 },
  CNY: { symbol: 'CN¥', decimals: 2 },
  PHP: { symbol: '₱', decimals: 2 },
  INR: { symbol: '₹', decimals: 2 },
  IDR: { symbol: 'Rp', decimals: 0 },
  KRW: { symbol: '₩', decimals: 0 },
  BRL: { symbol: 'R$', decimals: 2 },
  MXN: { symbol: 'MX$', decimals: 2 },
  DKK: { symbol: 'KR', decimals: 2, after: true },
  PLN: { symbol: 'zł', decimals: 2, after: true },
  VND: { symbol: '₫', decimals: 0, after: true },
  TRY: { symbol: '₺', decimals: 2 },
  CLP: { symbol: 'CLP', decimals: 0, after: true },
  ARS: { symbol: 'ARS', decimals: 2, after: true },
  PEN: { symbol: 'S/', decimals: 2, after: true },
  XGC: { symbol: 'GC', decimals: 2 },
  XSC: { symbol: 'SC', decimals: 2 },
  XEC: { symbol: 'SC', decimals: 2 },
};

export function currencyMeta(code) {
  return CURRENCY[code] || { symbol: code, decimals: 2, after: true };
}

/** Format a money amount given in millionths. */
export function formatMoney(micro, currency) {
  const meta = currencyMeta(currency);
  const value = micro / MICRO;
  // an amount below the currency's normal precision (0.1x on a small bet) keeps its extra digits instead of rounding away
  const unit = 10 ** (6 - meta.decimals);
  const snapped = Math.round(micro / unit) * unit;
  const text = (snapped / MICRO).toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  });
  if (meta.after) return `${text} ${meta.symbol}`;
  if (meta.symbol === 'GC' || meta.symbol === 'SC') return `${text} ${meta.symbol}`;
  return `${meta.symbol}${text}`;
}

/** Win in millionths for a bet (millionths) and a book payout multiplier in hundredths (19830 = 198.3x). */
export function winAmount(betMicro, payoutHundredths) {
  return Math.round((betMicro * payoutHundredths) / 100);
}

/** "x12" style multiplier text. */
export function formatMult(mult) {
  return `x${mult}`;
}

/** Book amounts are hundredths of the base bet: 20 = 0.2x. */
export function formatX(hundredths) {
  const value = hundredths / 100;
  return `${value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}x`;
}
