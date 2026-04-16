# 🌿 Smart Agriculture IoT Pipeline
### Arduino → Serial JSON → Node.js → MongoDB → Live Web Dashboard

---

## System Architecture

```
[Arduino]
  DHT22 + DS18B20 + Soil Sensor
       │
       │ Serial JSON @ 9600 baud
       ▼
[serial_bridge.js]           ← runs on the PC with USB cable
  Reads lines, parses JSON
       │
       │ HTTP POST /api/readings
       ▼
[server.js]  (Express + Socket.io)
  Validates & saves to MongoDB
  Emits "newReading" to all WS clients
       │
       ├─► MongoDB "readings" collection
       │
       └─► Socket.io push → Browser
                │
                ▼
       [public/index.html]
         Stat cards + Charts
         Auto-refresh every 5s (polling)
         + instant updates via Socket.io
```

---

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env — set MONGO_URI, PORT, SERIAL_PORT
```

### 3. Flash Arduino

Open `sketch_smart_agri.ino` in Arduino IDE:
- Install **ArduinoJson** library (Sketch → Library Manager → ArduinoJson)
- Upload to your board
- Open Serial Monitor — you should see one JSON line every 5 seconds:
  ```json
  {"temperature":24.5,"humidity":61.2,"soilMoisture":43}
  ```

### 4. Start the Express backend

```bash
npm start
# → http://localhost:3000
```

### 5. Start the serial bridge (separate terminal)

```bash
npm run bridge
# or: SERIAL_PORT=/dev/ttyUSB0 node serial_bridge.js
```

### 6. Open the dashboard

Visit **http://localhost:3000** — values update automatically.

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/readings` | Store a sensor reading |
| `GET`  | `/api/latest`   | Get the most recent reading |
| `GET`  | `/api/readings?limit=20` | Get last N readings |

### POST `/api/readings` body
```json
{ "temperature": 25, "humidity": 60, "soilMoisture": 40 }
```

### GET `/api/latest` response
```json
{
  "_id": "…",
  "temperature": 25,
  "humidity": 60,
  "soilMoisture": 40,
  "timestamp": "2025-04-16T12:00:00.000Z"
}
```

---

## Finding your Serial Port

| OS | Command |
|----|---------|
| Windows | Device Manager → Ports (COM & LPT) |
| Linux | `ls /dev/ttyUSB*` or `ls /dev/ttyACM*` |
| macOS | `ls /dev/cu.usbserial*` |

---

## MongoDB Schema

```js
{
  temperature:  Number,   // °C, required
  humidity:     Number,   // %, required
  soilMoisture: Number,   // 0–100%, required
  timestamp:    Date,     // auto-set to Date.now()
}
```

Collection name: **`readings`** (in database `plantpulse`)

---

## Frontend Features

- **Polling**: `setInterval(fetchLatest, 5000)` — updates `<span id="moisture">` and all cards every 5 s
- **Socket.io**: instant push on each new reading (no polling delay)
- **Chart.js**: rolling 20-point time-series for temp, humidity, soil moisture
- **Alert bar**: turns amber/red when thresholds are breached

---

## File Structure

```
smart-agri-system/
├── sketch_smart_agri.ino   ← Arduino (upload to board)
├── serial_bridge.js        ← Runs on PC, reads USB serial
├── server.js               ← Express + Mongoose + Socket.io
├── package.json
├── .env.example            ← copy to .env
└── public/
    └── index.html          ← Dashboard (HTML + Chart.js + Socket.io)
```
