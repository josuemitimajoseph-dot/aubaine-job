export type Currency = "USD" | "CDF";

/** Taux indicatif utilisé pour l'affichage ; le montant final est confirmé au paiement. */
export const USD_CDF_RATE = 2850;

const usdFormatter = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const cdfFormatter = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** Affiche un prix en dollars ou en francs congolais, arrondi à la centaine de CDF. */
export function formatMoney(usd: number, currency: Currency): string {
  if (currency === "CDF") {
    const cdf = Math.round((usd * USD_CDF_RATE) / 100) * 100;
    return `${cdfFormatter.format(cdf)} CDF`;
  }
  return `${usdFormatter.format(usd)} $`;
}

/** Libellé de prix avec « Gratuit » pour les offres communautaires. */
export function formatPlanPrice(usd: number, currency: Currency): string {
  return usd === 0 ? "Gratuit" : formatMoney(usd, currency);
}
