import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AddressInfo, createServer, Server } from "node:net";
import { COMMAND_TIMEOUT_MS, CONNECT_TIMEOUT_MS, RedisClient } from "@/lib/redis";
import { PortfolioCurrency } from "@/lib/types";

describe("RedisClient fails open when Redis is unreachable", () => {
  // Nothing listens on port 1, so the client can never connect.
  vi.stubEnv("REDIS_URL", "redis://127.0.0.1:1");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  const client = new RedisClient();

  afterAll(() => {
    // Stop the background reconnect loop.
    (client as unknown as { redisClient: { destroy(): void } }).redisClient.destroy();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("treats a read as a cache miss after waiting for the first connection at most CONNECT_TIMEOUT_MS", async () => {
    const start = Date.now();
    await expect(client.getCachedMarketData("AAPL", new Date("2022-01-01"))).resolves.toBeNull();
    expect(Date.now() - start).toBeLessThan(CONNECT_TIMEOUT_MS + 500);
  });

  it("doesn't wait again on later calls", async () => {
    const start = Date.now();
    await expect(client.getCachedExchangeRates(PortfolioCurrency.USD, "EUR", "2022-01-01")).resolves.toBeNull();
    await expect(client.cacheMarketData("AAPL", new Date("2022-01-01"), {} as never)).resolves.toBeUndefined();
    expect(Date.now() - start).toBeLessThan(200);
  });
});

describe("RedisClient fails open when Redis stops answering", () => {
  let server: Server;
  let client: RedisClient;
  let silent = false;

  beforeAll(async () => {
    // Fake Redis: answers +OK to every command until `silent`, then never replies - like a connected socket whose
    // packets start getting dropped.
    server = createServer((socket) =>
      socket.on("data", (data) => {
        if (silent) return;
        const commandCount = data.toString().match(/\*\d+\r\n\$/g)?.length ?? 0;
        socket.write("+OK\r\n".repeat(commandCount));
      }),
    );
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    vi.stubEnv("REDIS_URL", `redis://127.0.0.1:${(server.address() as AddressInfo).port}`);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    client = new RedisClient();
  });

  afterAll(() => {
    (client as unknown as { redisClient: { destroy(): void } }).redisClient.destroy();
    server.close();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it(
    "times out a command on a ready connection instead of hanging",
    async () => {
      await client.cacheMarketData("AAPL", new Date("2022-01-01"), {} as never);
      expect((client as unknown as { redisClient: { isReady: boolean } }).redisClient.isReady).toBe(true);

      silent = true;
      const start = Date.now();
      await expect(client.getCachedMarketData("AAPL", new Date("2022-01-01"))).resolves.toBeNull();
      expect(Date.now() - start).toBeLessThan(COMMAND_TIMEOUT_MS + 500);
    },
    COMMAND_TIMEOUT_MS + 2000,
  );
});
