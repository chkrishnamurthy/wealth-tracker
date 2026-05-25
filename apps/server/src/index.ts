import { createServer } from "node:http";
import { createYoga } from "graphql-yoga";
import { useServer } from "graphql-ws/use/ws";
import { WebSocketServer } from "ws";
import { prisma } from "./db/client.js";
import { schema } from "./graphql/schema.js";
import { buildContext } from "./graphql/context.js";
import { MarketDataService } from "./services/market/MarketDataService.js";
import { MockMarketDataProvider } from "./services/market/MockMarketDataProvider.js";
import { HoldingService } from "./services/portfolio/HoldingService.js";

const PORT = Number(process.env.PORT ?? 4000);
const DEV_USER_ID = "dev-user";

async function ensureDevUser() {
  await prisma.user.upsert({
    where: { id: DEV_USER_ID },
    create: {
      id: DEV_USER_ID,
      email: "dev@portfolio.local",
      name: "Dev User",
    },
    update: {},
  });
}

async function main() {
  await ensureDevUser();

  // Hydrate market data from the DB first so the provider boots with the
  // exact set of symbols (and their seeded prices) as the asset table.
  const bootstrapAssets = await prisma.asset.findMany({
    where: { isActive: true, quote: { isNot: null } },
    include: { quote: true },
  });
  const initialState = bootstrapAssets.flatMap((a) =>
    a.quote
      ? [{
          symbol: a.symbol,
          price: Number(a.quote.price),
          previousClose: Number(a.quote.previousClose),
          volume: Number(a.quote.volume),
        }]
      : [],
  );

  const provider = new MockMarketDataProvider(initialState);
  const market = new MarketDataService(prisma, provider);
  await market.hydrate();
  market.start();

  const holdings = new HoldingService(prisma);

  const yoga = createYoga({
    schema,
    context: () =>
      buildContext({
        prisma,
        market,
        holdings,
        devUserId: DEV_USER_ID,
      }),
    graphqlEndpoint: "/graphql",
    cors: {
      origin: ["http://localhost:3000"],
      credentials: true,
    },
    landingPage: false,
  });

  const httpServer = createServer(yoga);

  const wsServer = new WebSocketServer({
    server: httpServer,
    path: "/graphql",
  });

  useServer(
    {
      execute: (args: any) => args.rootValue.execute(args),
      subscribe: (args: any) => args.rootValue.subscribe(args),
      onSubscribe: async (ctx, _id, params) => {
        const {
          schema: yogaSchema,
          execute,
          subscribe,
          contextFactory,
          parse,
          validate,
        } = yoga.getEnveloped({
          ...ctx,
          req: ctx.extra.request,
          socket: ctx.extra.socket,
          params,
        });

        const args = {
          schema: yogaSchema,
          operationName: params.operationName,
          document: parse(params.query),
          variableValues: params.variables,
          contextValue: await contextFactory(),
          rootValue: { execute, subscribe },
        };

        const errors = validate(args.schema, args.document);
        if (errors.length) return errors;
        return args;
      },
    },
    wsServer,
  );

  httpServer.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`[server] GraphQL HTTP  ready at http://localhost:${PORT}/graphql`);
    // eslint-disable-next-line no-console
    console.log(`[server] GraphQL WS    ready at ws://localhost:${PORT}/graphql`);
  });

  const shutdown = async () => {
    market.stop();
    await prisma.$disconnect();
    httpServer.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
