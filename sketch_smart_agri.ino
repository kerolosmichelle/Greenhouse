/*
 * ╔══════════════════════════════════════════════╗
 * ║   Smart Agriculture — Arduino JSON Bridge    ║
 * ║   Sensors: DHT22 · DS18B20 · Soil Moisture  ║
 * ╚══════════════════════════════════════════════╝
 *
 * Outputs JSON every 5 seconds over Serial at 9600 baud:
 *   { "temperature": 24.5, "humidity": 61.2, "soilMoisture": 43 }
 *
 * The Node.js serial bridge reads this line, parses it,
 * and POST-s it to /api/readings on your Express backend.
 */

#include <Arduino.h>
#include <DHT.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <ArduinoJson.h>   // Install via Library Manager: ArduinoJson by Benoit Blanchon

// ── Pin Definitions ──────────────────────────────────────
#define DHTPIN         2     // DHT22 data pin
#define DHTTYPE        DHT22
#define ONE_WIRE_BUS   3     // DS18B20 data pin
#define SOIL_PIN       A1    // Capacitive soil moisture sensor

// ── Relay / Actuator Pins ────────────────────────────────
const int relay6IN[6] = {7, 8, 9, 10, 11, 12};   // 6-channel relay (index 0-5)
const int L298IN[4]   = {22, 24, 26, 28};         // L298 motor driver (index 0-3)

// ── Sensor Objects ───────────────────────────────────────
DHT            dht(DHTPIN, DHTTYPE);
OneWire        oneWire(ONE_WIRE_BUS);
DallasTemperature ds18b20(&oneWire);

// ── Structs ──────────────────────────────────────────────
struct DHTReadings {
  float humidity;
  float temp;
  bool  valid;
};

// ── Helpers ──────────────────────────────────────────────
DHTReadings getDHT22() {
  float h = dht.readHumidity();
  float t = dht.readTemperature();
  if (isnan(h) || isnan(t)) return {0, 0, false};
  return {h, t, true};
}

float getDS18B20() {
  ds18b20.requestTemperatures();
  return ds18b20.getTempCByIndex(0);
}

int getSoilMoisture() {
  int raw = analogRead(SOIL_PIN);
  // Map: 1023 = dry (0%), 0 = wet (100%)
  return map(raw, 1023, 0, 0, 100);
}

// ── Setup ────────────────────────────────────────────────
void setup() {
  Serial.begin(9600);

  dht.begin();
  ds18b20.begin();

  for (int i = 0; i < 6; i++) pinMode(relay6IN[i], OUTPUT);
  for (int i = 0; i < 4; i++) pinMode(L298IN[i],   OUTPUT);

  // Brief startup delay
  delay(2000);
}

// ── Loop ─────────────────────────────────────────────────
void loop() {
  DHTReadings dhtData     = getDHT22();
  float       soilTemp    = getDS18B20();
  int         moisture    = getSoilMoisture();

  // ── Build JSON with ArduinoJson ────────────────────────
  // Use air temp from DHT22 as primary "temperature" value.
  // Include soilTemp as extra field if DS18B20 is wired.
  StaticJsonDocument<128> doc;

  doc["temperature"]   = dhtData.valid ? round(dhtData.temp * 10.0) / 10.0 : 0;
  doc["humidity"]      = dhtData.valid ? round(dhtData.humidity * 10.0) / 10.0 : 0;
  doc["soilMoisture"]  = moisture;

  // Optional: soil temperature from DS18B20
  // doc["soilTemp"]   = round(soilTemp * 10.0) / 10.0;

  // ── Print single JSON line to Serial ──────────────────
  // serializeJson writes the object WITHOUT a trailing newline,
  // then we add one so the Node.js readline parser picks it up.
  serializeJson(doc, Serial);
  Serial.println();   // <-- critical: readline() depends on \n

  // ── Actuator Logic (example: pump relay on low moisture) ──
  if (moisture < 30) {
    digitalWrite(relay6IN[0], LOW);   // Relay ON  (active-low)
  } else {
    digitalWrite(relay6IN[0], HIGH);  // Relay OFF
  }

  // ── Wait before next reading ──────────────────────────
  delay(5000);
}

/*
 * ─────────────────────────────────────────────────────────
 * NOTES
 * ─────────────────────────────────────────────────────────
 * 1. Install "ArduinoJson" library (v6/v7) via Arduino IDE
 *    Sketch → Include Library → Manage Libraries → ArduinoJson
 *
 * 2. The output on Serial Monitor should look exactly like:
 *      {"temperature":24.5,"humidity":61.2,"soilMoisture":43}
 *
 * 3. The Node.js serial bridge (serial_bridge.js) reads this
 *    line and POSTs it to your Express API automatically.
 * ─────────────────────────────────────────────────────────
 */
