# RideMap — MVIT Student Transport

Student-only bus tracking web app for MVIT (Manakula Vinayagar Institute of Technology).
Built with React + Vite (mobile-first), Leaflet maps, and a small Express backend.

## Run

Requirements: Node 18 or newer (tested on Node 24).

```bash
npm install
npm run build
npm start
```

Open `http://127.0.0.1:8787` in a browser. Use a phone-size view.

Development mode (Vite hot reload on `http://127.0.0.1:5173`, API proxied to port 8787):

```bash
npm run dev
```

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8787` | Backend port (also serves the built `dist` folder) |
| `HOST` | `127.0.0.1` | Backend bind address |
| `RIDEMAP_UPSTREAM_WS` | `wss://map.ridemap365.in/bus/mvit` | Live data source (read-only) |
| `RIDEMAP_API_TARGET` | `http://127.0.0.1:8787` | API target for the Vite dev proxy |

## Data and storage

- Live bus positions, routes, stops, speed and seat capacity come from the public MVIT RideMap feed. The backend only listens to this feed. It never sends messages or commands to it.
- App data (profile, favourites, Geo-Fences, reminders, alerts, feedback) is stored in the browser (`localStorage`) and in `server/data/` on this backend.
- A bus is **Available** only when it has a valid position and a GPS report from the last 15 minutes. Other buses show as **Unavailable** with their last report time.
- The source does not publish timetables, ETA, passenger counts, event buses or official announcements. These screens show "not available" and explain why. The app does not guess these values.
- Bus photos from the source host are not reachable, so the app shows a bus icon instead.
- Offline cache keeps only static route data (no positions). Positions are never shown from cache.

## Deploy the server to Render (free)

1. Put this folder in a GitHub repository (the `android/` folder and `node_modules/` are not needed on the server, but keeping them is fine).
2. On [Render](https://render.com): **New → Blueprint**, pick the repository. Render reads `render.yaml`.
   Or **New → Web Service**: Build Command `npm ci && npm run build`, Start Command `npm start`.
3. Wait for the deploy. Your link looks like `https://ridemap-mvit.onrender.com`.
4. Check `https://<your-link>/api/health` returns `{"ok":true,...}`.

Notes: the free plan sleeps after 15 minutes without visitors. The first visit after sleep can take about 1 minute. Saved server data (feedback, state copies) is not kept across restarts on the free plan; the phone keeps its own copy in the app.

## Build the Android app (APK)

Requirements on the PC: Node, JDK 21, Android SDK (platform 37, build-tools 37.0.0, platform-tools), and `ANDROID_HOME` set to the SDK folder.

```bash
# Use your Render link as the server for the app
VITE_API_BASE=https://<your-link> npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```

The APK is at `android/app/build/outputs/apk/debug/app-debug.apk`.
Copy it to the phone, allow "Install unknown apps" for the file manager, and install it.

## SMS alerts (optional)

Geo-Fence and departure-reminder alerts are saved in Smart Announcements and also sent as an SMS to the mobile number in the student profile. The student must enter a mobile number in My Profile → Edit profile. SMS uses Twilio. Set these environment variables on the server (for example, in Render → Environment), or put them in a `.env` file in the project root or in `server/`:

| Variable | Meaning |
| --- | --- |
| `TWILIO_ACCOUNT_SID` | Your Twilio account SID |
| `TWILIO_AUTH_TOKEN` | Your Twilio auth token |
| `TWILIO_FROM` | Your Twilio phone number (sender) |

Without these values, the server answers `not_configured` and alerts stay in the app only. Check the server log for `SMS send failed` or `SMS send error` if Twilio rejects a message. The SMS is sent when the alert fires in the open app. A 10-digit Indian number gets the +91 prefix automatically.

## Limitations

- Geo-Fence alerts and departure reminders work only while the app is open in a browser tab. Browser notifications also need permission.
- Place search and map tiles use OpenStreetMap services (internet needed).
- Student data is for feature use on a device. There is no login by design.
