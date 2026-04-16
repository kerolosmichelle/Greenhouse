/**
 * ╔══════════════════════════════════════════════╗
 * ║     Express Backend — server.js              ║
 * ║  POST /api/readings  ·  GET /api/latest      ║
 * ║  GET  /api/readings  ·  Socket.io push       ║
 * ╚══════════════════════════════════════════════╝
 *
 * Install dependencies:
 *   npm install express mongoose cors dotenv socket.io
 *
 * Create a .env file with:
 *   MONGO_URI=mongodb://127.0.0.1:27017/plantpulse
 *   PORT=3000
 */

import express      from 'express';
import cors         from 'cors';
import mongoose     from 'mongoose';
import dotenv       from 'dotenv';
import { createServer } from 'http';
import { Server as SocketIO } from 'socket.io';

dotenv.config();

const app        = express();
const httpServer = createServer(app);

// ── Socket.io Setup ──────────────────────────────────────
const io = new SocketIO(httpServer, {
  cors: { origin: '*' },
});

io.on('connection', (socket) => {
  console.log(`🔌 Client connected: ${socket.id}`);
  socket.on('disconnect', () => console.log(`🔌 Client disconnected: ${socket.id}`));
});

// ── Middleware ───────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// ── MongoDB Connection ───────────────────────────────────
mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/plantpulse')
  .then(() => console.log('✅ MongoDB connected'))
  .catch(err => console.error('❌ MongoDB Error:', err));

// ── Mongoose Schema & Model ──────────────────────────────
/**
 * ReadingSchema — one document per sensor poll cycle.
 *
 * Fields:
 *   temperature   — Air temperature in °C (DHT22)
 *   humidity      — Relative humidity in % (DHT22)
 *   soilMoisture  — Soil moisture as percentage 0-100
 *   timestamp     — Auto-set to Date.now() on insert
 */
const readingSchema = new mongoose.Schema({
  temperature: {
    type: Number,
    required: true,
    min: -50,
    max: 100,
  },
  humidity: {
    type: Number,
    required: true,
    min: 0,
    max: 100,
  },
  soilMoisture: {
    type: Number,
    required: true,
    min: 0,
    max: 100,
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true,        // index for fast sort-by-time queries
  },
});

const Reading = mongoose.model('Reading', readingSchema);

// ─────────────────────────────────────────────
// ROUTES — READINGS
// ─────────────────────────────────────────────

/**
 * POST /api/readings
 *
 * Body (JSON):
 *   { "temperature": 25, "humidity": 60, "soilMoisture": 40 }
 *
 * Called by serial_bridge.js every time the Arduino sends data.
 * After saving, the new document is pushed to all connected
 * WebSocket clients via Socket.io so the dashboard updates instantly.
 */
app.post('/api/readings', async (req, res) => {
  try {
    const { temperature, humidity, soilMoisture } = req.body;

    // Basic validation
    if (temperature == null || humidity == null || soilMoisture == null) {
      return res.status(400).json({ error: 'Missing required fields: temperature, humidity, soilMoisture' });
    }

    const reading = new Reading({ temperature, humidity, soilMoisture });
    await reading.save();

    // ── Real-time push via Socket.io ───────────────────
    io.emit('newReading', reading.toObject());

    // ── Optional threshold alerts ─────────────────────
    if (temperature > 35) console.log('⚠️  ALERT: High temperature!', temperature);
    if (humidity < 20)    console.log('⚠️  ALERT: Low humidity!', humidity);
    if (soilMoisture < 20) console.log('⚠️  ALERT: Low soil moisture!', soilMoisture);

    res.status(201).json({ success: true, id: reading._id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/latest
 *
 * Returns the single most recent sensor reading.
 * The frontend polls this every 5 seconds as a fallback
 * (or Socket.io push is used when available).
 *
 * Response example:
 *   { "_id": "…", "temperature": 25, "humidity": 60,
 *     "soilMoisture": 40, "timestamp": "2025-04-16T…" }
 */
app.get('/api/latest', async (req, res) => {
  try {
    const reading = await Reading.findOne().sort({ timestamp: -1 });
    if (!reading) return res.status(404).json({ error: 'No readings found' });
    res.json(reading);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/readings?limit=20
 *
 * Returns the last N readings in chronological order (oldest → newest).
 * Used by the chart to show a time-series.
 */
app.get('/api/readings', async (req, res) => {
  try {
    const limit    = Math.min(parseInt(req.query.limit) || 20, 200);
    const readings = await Reading.find().sort({ timestamp: -1 }).limit(limit);
    res.json(readings.reverse());      // return in ascending time order
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────
// SERVER START
// ─────────────────────────────────────────────
const PORT = process.env.PORT || 3000;

httpServer.listen(PORT, () => {
  console.log(`🚀 Server running → http://localhost:${PORT}`);
  console.log(`   POST /api/readings  — receive sensor data`);
  console.log(`   GET  /api/latest    — fetch most recent reading`);
  console.log(`   GET  /api/readings  — fetch history`);
  console.log(`   WS   /socket.io     — real-time push`);
});
