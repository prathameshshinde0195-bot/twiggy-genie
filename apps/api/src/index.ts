import { prisma } from '@twiggy/database';
import { createApp } from './app.js';
import { config } from './config.js';
import { orderSimulator } from './order-simulator.js';

const app = createApp();

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`Twiggy Genie API listening on http://localhost:${config.port}`);
  console.log(`MCP Streamable HTTP endpoint: http://localhost:${config.port}/mcp`);
  console.log(`Eval token endpoint: POST http://localhost:${config.port}/api/eval/token`);
  orderSimulator.start(config.orderStepIntervalMs);
});

const shutdown = async () => {
  orderSimulator.stop();
  server.close();
  await prisma.$disconnect().catch(() => {});
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
