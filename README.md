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

## Deploying with Vercel (Frontend) + Node/Socket.IO Backend

Because multiplayer rooms and real-time turns use stateful **Socket.IO** WebSockets and temporary server audio storage, deploy the **frontend on Vercel** (HTTPS included automatically for microphone access) and the **Socket.IO server** (`server/`) on a persistent Node host such as Render, Railway, or Fly.io.

### 1. Deploy the Backend (`server/`)
- Use [render.yaml](render.yaml) on Render (or deploy `server/` to Railway/Fly.io with `npm install` and `npm start`).
- Set `CORS_ORIGIN` on the backend to your Vercel frontend URL (e.g. `https://reverse-song-challenge.vercel.app`).
- Verify health check at `https://your-backend-url/api/health`.

### 2. Deploy the Frontend on Vercel
- Import this repository into Vercel (uses root [vercel.json](vercel.json) automatically).
- Add the Environment Variable in Vercel Project Settings:
  - `VITE_SERVER_URL` = `https://your-backend-url` (no trailing slash)
- Deploy (or run `npx vercel --prod`).

## Microphone & HTTPS Notes

- `http://localhost` and `http://127.0.0.1` are secure contexts in modern browsers, so microphone recording works directly in local testing.
- Production deployments require HTTPS (`https://...` on Vercel provides this automatically). For self-hosted Node HTTPS, pass `SSL_KEY_PATH` and `SSL_CERT_PATH` environment variables to `server/src/index.js`.
