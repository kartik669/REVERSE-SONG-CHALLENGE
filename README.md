# Reverse Song Challenge

Real-time two-player multiplayer music guessing game built with React, Vite, Tailwind CSS, Framer Motion, Node.js, Express, Socket.IO, MediaRecorder API, and Web Audio API.

## Quick Start

1. Install dependencies:
   ```bash
   npm --prefix server install
   npm --prefix client install
   ```
2. Run development mode (Vite on `http://localhost:5173` + Express/Socket.IO on `http://localhost:3001`):
   ```bash
   npm run dev
   ```
3. Or build and run production single-server mode (`http://localhost:3001`):
   ```bash
   npm run build
   npm start
   ```
4. Run automated unit, audio cleanup, and multiplayer integration tests:
   ```bash
   npm test
   ```

## Deploying on Vercel (Multi-Service Project)

[vercel.json](vercel.json) configures this repository as a multi-service Vercel project:
- **`client`** (`client/`, `vite` preset): Serves the React frontend over HTTPS on `/(.*)`.
- **`reverse-song-challenge-server`** (`server/`, `express` preset, entrypoint `src/index.js`): Handles `/api/(.*)` and `/socket.io/(.*)` on the same domain, using `/tmp` for temporary audio storage when `VERCEL` is set.

### Local Multi-Service Testing with Vercel CLI
```bash
vercel dev
```

### Deploy to Vercel
```bash
vercel --prod
```

> **Note on Socket.IO & Vercel Serverless/Fluid Compute**: Enable **Fluid Compute** in your Vercel project settings for WebSocket support on `reverse-song-challenge-server`. Keep in mind that serverless instances do not share in-memory room state across distinct instances; if you scale beyond a single Fluid Compute instance, pair Socket.IO with a Redis adapter or host `server/` separately (e.g., via [render.yaml](render.yaml)) and set `VITE_SERVER_URL` on `client` + `CORS_ORIGIN` on `server`.

## Microphone & HTTPS Notes

- `http://localhost` and `http://127.0.0.1` are secure contexts in modern browsers, so microphone recording works directly in local testing.
- Production deployments require HTTPS (`https://...` on Vercel provides this automatically). For self-hosted Node HTTPS, pass `SSL_KEY_PATH` and `SSL_CERT_PATH` environment variables to `server/src/index.js`.
