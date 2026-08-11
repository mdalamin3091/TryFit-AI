import { config } from './config'; // must be first — loads dotenv before any other module
import app from './app';
import { prisma } from './lib/prisma';
import logger from './utils/logger';
import { tryOnService } from './modules/try-on/try-on.service';

const server = app.listen(config.PORT, () => {
  logger.info(`Server running on port ${config.PORT} in ${config.NODE_ENV} mode`);
  void tryOnService.recoverInterruptedJobs();
  tryOnService.startSweeper();
});

async function shutdown(signal: string) {
  logger.info(`${signal} received. Shutting down gracefully...`);

  server.close(async () => {
    await prisma.$disconnect();
    logger.info('Server closed');
    process.exit(0);
  });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

process.on('unhandledRejection', (err) => {
  logger.error('Unhandled rejection:', err);
  process.exit(1);
});
