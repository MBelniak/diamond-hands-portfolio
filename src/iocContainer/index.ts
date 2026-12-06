import { Container } from "inversify";
import { AbstractDatabaseClient, DatabaseClient } from "@/database";
import { AbstractCacheClient, RedisClient } from "@/lib/redis";

const iocContainer = new Container();

// server side
if (typeof window === "undefined") {
  iocContainer.bind<AbstractDatabaseClient>(AbstractDatabaseClient).to(DatabaseClient);
  iocContainer.bind<AbstractCacheClient>(AbstractCacheClient).to(RedisClient).inSingletonScope();
}

export default iocContainer;
