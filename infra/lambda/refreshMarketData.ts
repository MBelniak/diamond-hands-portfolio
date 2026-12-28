import type { ScheduledHandler } from "aws-lambda";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getStockMarketData } from "@/lib/market-data/marketData";
import { toCompactTickerMarketData, toTickerOhlcData } from "@/lib/market-data/compactMarketData";
import { getDemoPortfolioData, getDemoTickers } from "@/lib/demo/getDemoData";
import { PortfolioCurrency } from "@/lib/types";

// Created once per execution environment and reused by warm invocations.
const s3 = new S3Client({});

const putJson = (bucket: string, key: string, body: unknown) =>
  s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: JSON.stringify(body),
      ContentType: "application/json",
      CacheControl: "public, max-age=3600",
    }),
  );

/**
 * Pregenerates market data files read by the front through CloudFront:
 * `market/{CCY}/{TICKER}.json` (close-only, for the portfolio analysis), `market/{CCY}/{TICKER}.ohlc.json` (asset chart)
 * and `market/demo/{CCY}.json` (demo portfolio events, whose prices depend on the same market data).
 */
export const handler: ScheduledHandler = async () => {
  const bucket = process.env.BUCKET_NAME;
  if (!bucket) {
    throw new Error("BUCKET_NAME is not set");
  }

  // shortcut: demo portfolio + benchmarks only, add users' tickers once portfolios live in DynamoDB (phase 5).
  const tickers = getDemoTickers();

  // shortcut: Yahoo is fetched once per currency (2x the requests), fetch once and convert per currency if it gets slow or rate-limited.
  for (const currency of Object.values(PortfolioCurrency)) {
    // Tickers are fetched from Yahoo in parallel inside getStockMarketData; missing ones are left out with a warning.
    const marketData = await getStockMarketData(tickers, currency);
    const { stockMarketData } = marketData;
    const fetched = Object.entries(stockMarketData);
    if (fetched.length === 0) {
      throw new Error(`No market data fetched for ${currency}`);
    }

    await Promise.all(
      fetched.flatMap(([ticker, data]) => [
        putJson(bucket, `market/${currency}/${ticker}.json`, toCompactTickerMarketData(ticker, currency, data)),
        putJson(bucket, `market/${currency}/${ticker}.ohlc.json`, toTickerOhlcData(ticker, currency, data)),
      ]),
    );
    console.log(`Wrote ${fetched.length}/${tickers.size} tickers for ${currency}`);

    await putJson(bucket, `market/demo/${currency}.json`, await getDemoPortfolioData(currency, marketData));
  }
};
