/**
 * Format a numeric amount as a currency string.
 *
 * @param {number|string} amount Amount to format.
 * @param {string} [currency] ISO currency code, defaults to USD.
 * @param {string} [locale] BCP 47 locale tag, defaults to en-US.
 * @returns {string} The formatted price, or an empty string when the amount is not a finite number.
 */
function formatPrice(amount, currency = 'USD', locale = 'en-US') {
  const value = Number(amount);

  if (!Number.isFinite(value)) {
    return '';
  }

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currency
  }).format(value);
}

module.exports = formatPrice;
