import fs from 'node:fs';
import { createServerApp } from './app.js';

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';

let sslOptions = null;
if (process.env.SSL_KEY_PATH && process.env.SSL_CERT_PATH) {
  sslOptions = {
    key: fs.readFileSync(process.env.SSL_KEY_PATH),
    cert: fs.readFileSync(process.env.SSL_CERT_PATH),
  };
}

const { app, httpServer, shutdown } = await createServerApp({ sslOptions });

if (!process.env.VERCEL) {
  httpServer.listen(PORT, HOST, () => {
    const protocol = sslOptions ? 'https' : 'http';
    console.log(`Reverse Song Challenge server running at ${protocol}://localhost:${PORT}`);
  });

  const handleExit = async () => {
    await shutdown();
    process.exit(0);
  };

  process.on('SIGINT', handleExit);
  process.on('SIGTERM', handleExit);
}

export { app, httpServer };
export default httpServer;
