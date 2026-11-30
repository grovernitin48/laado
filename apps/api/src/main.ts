import { createApplication } from './app';
import { ConfigurationError, loadConfig } from './config';

async function main() {
  const config = loadConfig();
  const app = await createApplication(config);
  await app.listen(config.PORT, '127.0.0.1');
}
main().catch((error: unknown) => {
  // Connection errors can contain credentials. Do not print their raw messages.
  const reason = error instanceof ConfigurationError ? error.message : error instanceof Error ? error.name : 'unknown error';
  process.stderr.write(`API startup failed (${reason}). Check configuration and dependency readiness.\n`);
  process.exitCode = 1;
});
