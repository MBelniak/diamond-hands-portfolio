import { CachedExchangeRates, ISODateString, PortfolioCurrency, TickerMarketData } from "@/lib/types";
import { format } from "date-fns";
import { injectable } from "inversify";
import { setTimeout as sleep } from "node:timers/promises";
import { createClient, RedisClientType } from "redis";

/**
 * Optional cache: every method fails open. When Redis is unreachable or errors, reads return `null` (a cache miss)
 * and writes are skipped, so callers fall back to the source (Yahoo, Frankfurter) instead of hanging or failing.
 */
export abstract class AbstractCacheClient {
  abstract getCachedMarketData(ticker: string, startDate: Date): Promise<TickerMarketData | null>;
  abstract cacheMarketData(ticker: string, startDate: Date, tickerMarketData: TickerMarketData): Promise<void>;
  abstract getCachedExchangeRates(
    baseCurrency: PortfolioCurrency,
    quoteCurrency: string,
    windowStart: ISODateString,
  ): Promise<CachedExchangeRates | null>;
  /** Without `ttlSeconds` the entry never expires. */
  abstract cacheExchangeRates(
    baseCurrency: PortfolioCurrency,
    quoteCurrency: string,
    windowStart: ISODateString,
    exchangeRates: CachedExchangeRates,
    ttlSeconds?: number,
  ): Promise<void>;
}

export const CONNECT_TIMEOUT_MS = 2000;
// A bulk request reads ~300 KB per ticker, all queued on one connection (31 tickers: ~9 MB, ~0.8 s from the EU to
// us-east-1) - and each command's timer starts when it's queued, not when it's sent.
export const COMMAND_TIMEOUT_MS = 5000;

@injectable()
export class RedisClient implements AbstractCacheClient {
  private redisClient: RedisClientType;
  private initialConnection: Promise<unknown> | null = null;

  constructor() {
    if (!process.env.REDIS_URL) {
      throw new Error(
        "Please set the REDIS_URL environment variable in the .env file. Example: REDIS_URL=redis://localhost:6379",
      );
    }
    this.redisClient = createClient({ url: process.env.REDIS_URL, disableOfflineQueue: true });
    this.redisClient.on("error", (err) => console.error("Redis client error:", err));
  }

  async getCachedMarketData(ticker: string, startDate: Date): Promise<TickerMarketData | null> {
    return this.failOpen(null, async () => {
      const cached = await this.redisClient.get(this.getStockPricesRedisKey(ticker, startDate));
      return cached ? JSON.parse(cached) : null;
    });
  }

  async cacheMarketData(ticker: string, startDate: Date, tickerMarketData: TickerMarketData): Promise<void> {
    await this.failOpen(undefined, async () => {
      await this.redisClient.set(this.getStockPricesRedisKey(ticker, startDate), JSON.stringify(tickerMarketData), {
        expiration: { type: "EX", value: 60 * 60 },
      });
    });
  }

  async getCachedExchangeRates(
    baseCurrency: PortfolioCurrency,
    quoteCurrency: string,
    windowStart: ISODateString,
  ): Promise<CachedExchangeRates | null> {
    return this.failOpen(null, async () => {
      const cached = await this.redisClient.get(
        this.getExchangeRatesRedisKey(baseCurrency, quoteCurrency, windowStart),
      );
      return cached ? JSON.parse(cached) : null;
    });
  }

  async cacheExchangeRates(
    baseCurrency: PortfolioCurrency,
    quoteCurrency: string,
    windowStart: ISODateString,
    exchangeRates: CachedExchangeRates,
    ttlSeconds?: number,
  ): Promise<void> {
    await this.failOpen(undefined, async () => {
      await this.redisClient.set(
        this.getExchangeRatesRedisKey(baseCurrency, quoteCurrency, windowStart),
        JSON.stringify(exchangeRates),
        ttlSeconds ? { expiration: { type: "EX", value: ttlSeconds } } : undefined,
      );
    });
  }

  private async failOpen<T>(fallback: T, command: () => Promise<T>): Promise<T> {
    try {
      await this.ensureConnected();
      // A socket that stopped answering (e.g. packets dropped) would otherwise hang the command until the OS gives up.
      return await Promise.race([
        command(),
        sleep(COMMAND_TIMEOUT_MS).then(() => {
          throw new Error(`Redis command timed out after ${COMMAND_TIMEOUT_MS}ms`);
        }),
      ]);
    } catch (err) {
      console.warn("Redis command failed, continuing without the cache:", err);
      return fallback;
    }
  }

  /**
   * Waits for the first connection at most CONNECT_TIMEOUT_MS, once. `connect()` never settles while the server is
   * unreachable (the client keeps reconnecting in the background), so later calls don't wait - they just check
   * whether the client is ready.
   */
  private async ensureConnected(): Promise<void> {
    if (this.redisClient.isReady) return;
    this.initialConnection ??= Promise.race([this.redisClient.connect(), sleep(CONNECT_TIMEOUT_MS)]);
    await this.initialConnection;
    if (!this.redisClient.isReady) {
      throw new Error("Redis is not connected");
    }
  }

  private getStockPricesRedisKey(symbol: string, startDate: Date): string {
    return `priceCache-${symbol}-${format(startDate, "yyyy-MM-dd")}`;
  }

  private getExchangeRatesRedisKey(
    baseCurrency: PortfolioCurrency,
    quoteCurrency: string,
    windowStart: ISODateString,
  ): string {
    return `exchangeRates-${baseCurrency}${quoteCurrency}-${windowStart}`;
  }
}
