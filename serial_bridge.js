/**
 * ╔══════════════════════════════════════════════╗
 * ║        Serial Bridge — serial_bridge.js      ║
 * ║   Arduino Serial → Node.js → POST /api/readings ║
 * ╚══════════════════════════════════════════════╝
 *
 * Run this script on the machine that has the Arduino plugged in:
 *   node serial_bridge.js
 *
 * Install dependencies first:
 *   npm install serialport axios
 */

const { SerialPort }   = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');
const axios            = require('axios');

// ── Config ────────────────────────────────────────────────
const SERIAL_PORT = process.env.SERIAL_PORT || 'COM3';   // Windows: 'COM3', Linux/Mac: '/dev/ttyUSB0'
const BAUD_RATE   = 9600;
const API_URL     = process.env.API_URL || 'http://localhost:3000/api/readings';

// ── Open Serial Port ──────────────────────────────────────
const port = new SerialPort({
  path: SERIAL_PORT,
  baudRate: BAUD_RATE,
});

// Use readline parser — fires 'data' on every \n-terminated line
const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

// ── Event Handlers ────────────────────────────────────────
port.on('open', () => {
  console.log(`✅ Serial port opened: ${SERIAL_PORT} @ ${BAUD_RATE} baud`);
  console.log(`📡 Forwarding readings to: ${API_URL}`);
});

port.on('error', (err) => {
  console.error('❌ Serial port error:', err.message);
  console.error('   Check that the correct port is set and the Arduino is connected.');
});

parser.on('data', async (line) => {
  const raw = line.trim();
  if (!raw) return;                      // skip blank lines
  if (!raw.startsWith('{')) return;      // skip non-JSON lines (e.g. boot messages)

  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    console.warn('⚠️  Non-JSON data received:', raw);
    return;
  }

  // Validate expected fields
  const { temperature, humidity, soilMoisture } = payload;
  if (temperature === undefined || humidity === undefined || soilMoisture === undefined) {
    console.warn('⚠️  Missing fields in payload:', payload);
    return;
  }

  console.log(`📊 Reading  → temp: ${temperature}°C | hum: ${humidity}% | soil: ${soilMoisture}%`);

  // POST to Express backend
  try {
    const res = await axios.post(API_URL, payload, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 5000,
    });
    console.log(`✔  Stored  → HTTP ${res.status}`);
  } catch (err) {
    const status = err.response?.status;
    console.error(`✖  POST failed → ${status || err.message}`);
  }
});

// ── Graceful Shutdown ─────────────────────────────────────
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down serial bridge…');
  port.close(() => process.exit(0));
});

/*
 * ─────────────────────────────────────────────────────────
 * USAGE
 * ─────────────────────────────────────────────────────────
 * 1. Install packages:
 *      npm install serialport axios
 *
 * 2. Find your Arduino's serial port:
 *      Windows  → Device Manager → Ports (COM & LPT)
 *      Linux    → ls /dev/ttyUSB* or /dev/ttyACM*
 *      macOS    → ls /dev/cu.usbserial*
 *
 * 3. Set environment variables (or edit defaults above):
 *      SERIAL_PORT=/dev/ttyUSB0 API_URL=http://localhost:3000/api/readings node serial_bridge.js
 *
 * 4. Make sure your Express backend is running first!
 * ─────────────────────────────────────────────────────────
 */
