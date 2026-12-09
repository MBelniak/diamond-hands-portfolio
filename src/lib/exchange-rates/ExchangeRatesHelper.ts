import { ExchangeRates } from "../types";
import { PortfolioCurrency } from "../types";
import { getRateWindows, RateWindow } from "@/lib/exchange-rates/rateWindows";

export class ExchangeRatesHelper {
  /** Daily rates of the given currencies against the base currency, fetched one 365-day window at a time. */
  async getExchangeRates(
    currencies: Set<string>,
    baseCurrency: PortfolioCurrency,
    startDate: Date,
  ): Promise<ExchangeRates> {
    const quoteCurrencies = Array.from(
      new Set(
        Array.from(currencies)
          .map((currency) => (currency === "GBp" ? "GBP" : currency))
          .filter((currency) => currency !== baseCurrency),
      ),
    );

    const exchangeRates: ExchangeRates = {};
    if (quoteCurrencies.length === 0) {
      return exchangeRates;
    }

    for (const window of getRateWindows(startDate, new Date())) {
      mergeExchangeRates(exchangeRates, await this.fetchExchangeRates(quoteCurrencies, baseCurrency, window));
    }

    return exchangeRates;
  }

  private async fetchExchangeRates(
    currencies: string[],
    baseCurrency: PortfolioCurrency,
    window: RateWindow,
  ): Promise<ExchangeRates> {
    const searchParams = new URLSearchParams();
    searchParams.set("base", baseCurrency);
    searchParams.set("symbols", currencies.join(","));

    // Frankfurter (ECB reference rates, no API key): business days only, unknown currencies are silently left out
    const finalURL = `https://api.frankfurter.dev/v1/${window.start}..${window.end}?${searchParams.toString()}`;
    console.log("Fetching from " + finalURL);
    const response = await fetch(finalURL);

    if (!response.ok) {
      throw new Error(`Failed to fetch exchange rates (${response.status}): ${await response.text()}`);
    }

    const body = (await response.json()) as { rates: Record<string, Record<string, number>> };
    // Rates keyed as `${base}${quote}` (e.g. USDEUR = EUR per 1 USD), the format `convertToCurrency` reads
    return Object.fromEntries(
      Object.entries(body.rates).map(([date, rates]) => [
        date,
        Object.fromEntries(Object.entries(rates).map(([currency, rate]) => [`${baseCurrency}${currency}`, rate])),
      ]),
    );
  }
}

function mergeExchangeRates(target: ExchangeRates, source: ExchangeRates): void {
  for (const [date, rates] of Object.entries(source)) {
    target[date] = { ...target[date], ...rates };
  }
}
