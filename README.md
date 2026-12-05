# Greenhouse

A small monitoring system I built for a smart greenhouse idea: sensors on an Arduino send temperature, humidity and soil moisture to a Node server, the server stores the readings in MongoDB, and a small web page shows the latest numbers.

## How the parts fit

- `sketch_smart_agri.ino` — the Arduino sketch. Reads a DHT22, a DS18B20 and a soil sensor and prints them as JSON on the serial port.
- `serial_bridge.js` — opens the serial port, parses each JSON line and posts it to the server.
- `server.js` — Express server that keeps the readings in MongoDB and serves the dashboard.
- `public/` — the dashboard page.

## Running it

1. Flash the sketch to the board.
2. Start MongoDB, then:

```bash
npm install
node serial_bridge.js   # with the board plugged in
node server.js
```

3. Open the page in `public/`.

The sensor readings in the dashboard come from the board, so nothing shows until the serial bridge is running.
