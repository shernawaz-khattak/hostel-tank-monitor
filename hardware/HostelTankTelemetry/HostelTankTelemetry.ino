// Arduino-ESP32, classic ESP32 DevKitC. This sketch sends measurements only.
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <time.h>
#include "secrets.h"

constexpr int trigPin = 27, echoPin = 26, reservedDrivePin = 25, feedbackPin = 32;
constexpr uint32_t sampleIntervalMs = 2000;
uint32_t lastAttemptMs = 0;

void setup() {
  Serial.begin(115200);
  pinMode(reservedDrivePin, OUTPUT);
  digitalWrite(reservedDrivePin, LOW);
  pinMode(trigPin, OUTPUT);
  digitalWrite(trigPin, LOW);
  pinMode(echoPin, INPUT);
  pinMode(feedbackPin, INPUT_PULLUP);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  configTime(0, 0, NTP_SERVER);
}

void loop() {
  if (millis() - lastAttemptMs < sampleIntervalMs) { delay(10); return; }
  lastAttemptMs = millis();
  if (WiFi.status() != WL_CONNECTED) return;
  time_t now = time(nullptr);
  if (now < 1704067200) { Serial.println("Waiting for network time"); return; }

  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);
  unsigned long echoUs = pulseIn(echoPin, HIGH, 25000);
  if (!echoUs) { Serial.println("No valid echo"); return; }
  float distanceCm = echoUs * 0.0343f / 2.0f;
  struct tm utc;
  gmtime_r(&now, &utc);
  char timestamp[25];
  strftime(timestamp, sizeof(timestamp), "%Y-%m-%dT%H:%M:%SZ", &utc);
  const char* feedback = HAS_RUN_PROOF_CONTACT ? (digitalRead(feedbackPin) == LOW ? "true" : "false") : "null";
  char payload[256];
  snprintf(payload, sizeof(payload),
    "{\"deviceId\":\"%s\",\"timestamp\":\"%s\",\"distanceCm\":%.2f,\"pumpRunning\":%s}",
    DEVICE_ID, timestamp, distanceCm, feedback);

  WiFiClient plain;
  WiFiClientSecure tls;
  HTTPClient http;
  bool ready;
  if (String(TELEMETRY_URL).startsWith("https://")) {
    tls.setCACert(TLS_CA_PEM);
    ready = http.begin(tls, TELEMETRY_URL);
  } else {
    ready = http.begin(plain, TELEMETRY_URL);
  }
  if (!ready) return;
  http.setConnectTimeout(2500);
  http.setTimeout(2500);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);
  int status = http.POST(String(payload));
  Serial.printf("Distance %.1f cm, HTTP %d\n", distanceCm, status);
  http.end();
}
