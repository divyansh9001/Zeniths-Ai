/*
 * ZENITHS AI — Main ESP32 Audio Node & Web Configuration Portal
 *
 * Hardware: Original ESP32 (ESP32-WROOM-32 DevKit) — REQUIRED for Classic BT A2DP!
 *           (ESP32-S2, ESP32-S3, and ESP32-C3 do NOT support Classic Bluetooth A2DP.)
 *
 * Features:
 *   - Connects to a Bluetooth Speaker over Classic BT A2DP using the speaker name
 *     configured in the web portal (stored persistently in NVS / Preferences).
 *   - Creates a fallback Wi-Fi SoftAP ("ZENITHS-AI-SETUP" at http://192.168.4.1)
 *     if Wi-Fi credentials are empty or connection fails.
 *   - Hosts a web configuration portal at http://<device-ip>/ (and in AP mode) to
 *     configure Wi-Fi, BT speaker name, volume, alert tones, durations, server URL,
 *     and custom alert messages.
 *   - Exposes HTTP API endpoints for the ZENITHS AI Python Detection Server:
 *       POST /api/alert    (state=DROWSY|DISTRACTED|NORMAL&reason=...&message=...)
 *                          or JSON body: {"state":"DROWSY","reason":"..."}
 *       GET  /api/status
 *       GET  /api/config
 *       POST /api/config
 *       POST /api/test
 *       POST /api/silence
 *       POST /api/reboot
 *
 * Required Library (Arduino Library Manager / GitHub):
 *   - ESP32-A2DP by Phil Schatzmann (https://github.com/pschatzmann/ESP32-A2DP)
 *
 * Arduino IDE Board Settings:
 *   - Board: ESP32 Dev Module
 *   - Partition Scheme: Huge APP (3MB No OTA/1MB SPIFFS)
 */

#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>
#include <Preferences.h>
#include <math.h>
#include "BluetoothA2DPSource.h"

// ---------------------------------------------------------------------------
// Configuration & Runtime State
// ---------------------------------------------------------------------------
struct NodeConfig {
  String wifiSsid;
  String wifiPass;
  String btSpeakerName;
  String serverUrl;
  String camStreamUrl;
  String drowsyMsg;
  String distractedMsg;
  int volume;             // 0 - 100
  int alertDurationSec;   // informational / shared var (1 - 10)
  int drowsyFreqHz;       // e.g., 1046 Hz
  int distractedFreqHz;   // e.g., 880 Hz
  int repeatMs;           // pulse period ms (300 - 3000)
  bool btEnabled;
  bool apFallbackEnabled;
};

static const char* NVS_NAMESPACE = "zeniths_cfg";
static const char* AP_SSID       = "ZENITHS-AI-SETUP";
static const char* AP_PASS       = "zeniths123";

Preferences prefs;
WebServer server(80);
BluetoothA2DPSource a2dpSource;
NodeConfig cfg;

// Alert state
enum AlertMode { MODE_IDLE = 0, MODE_DROWSY = 1, MODE_DISTRACTED = 2, MODE_TEST = 3 };
volatile AlertMode currentMode = MODE_IDLE;
volatile uint32_t alertStartedMs = 0;
volatile uint32_t testUntilMs = 0;
String lastReason = "NONE";
String lastMessage = "Nominal vigilance";
bool apModeActive = false;

// Audio synthesis phase state (called from BT A2DP audio task)
static float audioPhase1 = 0.0f;
static float audioPhase2 = 0.0f;
static uint32_t audioSampleCount = 0;
static const float SAMPLE_RATE = 44100.0f;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
String htmlEscape(const String& s) {
  String out;
  out.reserve(s.length());
  for (size_t i = 0; i < s.length(); i++) {
    char c = s[i];
    if (c == '&') out += "&amp;";
    else if (c == '<') out += "&lt;";
    else if (c == '>') out += "&gt;";
    else if (c == '"') out += "&quot;";
    else out += c;
  }
  return out;
}

String jsonEscape(const String& s) {
  String out;
  out.reserve(s.length());
  for (size_t i = 0; i < s.length(); i++) {
    char c = s[i];
    if (c == '\\') out += "\\\\";
    else if (c == '"') out += "\\\"";
    else if (c == '\n') out += "\\n";
    else if (c == '\r') out += "\\r";
    else out += c;
  }
  return out;
}

// Lightweight JSON string extractor for simple flat payloads from the server
String extractJsonField(const String& body, const String& key) {
  String pattern = "\"" + key + "\"";
  int idx = body.indexOf(pattern);
  if (idx < 0) return "";
  int colon = body.indexOf(':', idx + pattern.length());
  if (colon < 0) return "";
  int start = colon + 1;
  while (start < (int)body.length() && (body[start] == ' ' || body[start] == '\t' || body[start] == '\n' || body[start] == '\r')) {
    start++;
  }
  if (start >= (int)body.length()) return "";
  if (body[start] == '"') {
    int end = body.indexOf('"', start + 1);
    if (end < 0) return "";
    return body.substring(start + 1, end);
  }
  int end = start;
  while (end < (int)body.length() && body[end] != ',' && body[end] != '}' && body[end] != ' ' && body[end] != '\n' && body[end] != '\r') {
    end++;
  }
  return body.substring(start, end);
}

const char* modeToString(AlertMode m) {
  switch (m) {
    case MODE_DROWSY:     return "DROWSY";
    case MODE_DISTRACTED: return "DISTRACTED";
    case MODE_TEST:       return "TEST";
    default:              return "NORMAL";
  }
}

// ---------------------------------------------------------------------------
// NVS Storage
// ---------------------------------------------------------------------------
void loadConfig() {
  prefs.begin(NVS_NAMESPACE, true);
  cfg.wifiSsid         = prefs.getString("wifi_ssid", "");
  cfg.wifiPass         = prefs.getString("wifi_pass", "");
  cfg.btSpeakerName    = prefs.getString("bt_name", "ZENITHS-SPEAKER");
  cfg.serverUrl        = prefs.getString("srv_url", "http://192.168.1.100:5000");
  cfg.camStreamUrl     = prefs.getString("cam_url", "http://192.168.1.50/stream");
  cfg.drowsyMsg        = prefs.getString("msg_drowsy", "Wake up! Eyes closed detected.");
  cfg.distractedMsg    = prefs.getString("msg_dist", "Stay alert! Eyes on the road.");
  cfg.volume           = prefs.getInt("volume", 85);
  cfg.alertDurationSec = prefs.getInt("alert_dur", 3);
  cfg.drowsyFreqHz     = prefs.getInt("f_drowsy", 1046);
  cfg.distractedFreqHz = prefs.getInt("f_dist", 880);
  cfg.repeatMs         = prefs.getInt("repeat_ms", 600);
  cfg.btEnabled        = prefs.getBool("bt_en", true);
  cfg.apFallbackEnabled = prefs.getBool("ap_fb", true);
  prefs.end();
}

void saveConfig() {
  prefs.begin(NVS_NAMESPACE, false);
  prefs.putString("wifi_ssid", cfg.wifiSsid);
  prefs.putString("wifi_pass", cfg.wifiPass);
  prefs.putString("bt_name", cfg.btSpeakerName);
  prefs.putString("srv_url", cfg.serverUrl);
  prefs.putString("cam_url", cfg.camStreamUrl);
  prefs.putString("msg_drowsy", cfg.drowsyMsg);
  prefs.putString("msg_dist", cfg.distractedMsg);
  prefs.putInt("volume", constrain(cfg.volume, 0, 100));
  prefs.putInt("alert_dur", constrain(cfg.alertDurationSec, 1, 10));
  prefs.putInt("f_drowsy", constrain(cfg.drowsyFreqHz, 300, 3000));
  prefs.putInt("f_dist", constrain(cfg.distractedFreqHz, 300, 3000));
  prefs.putInt("repeat_ms", constrain(cfg.repeatMs, 300, 3000));
  prefs.putBool("bt_en", cfg.btEnabled);
  prefs.putBool("ap_fb", cfg.apFallbackEnabled);
  prefs.end();
}

// ---------------------------------------------------------------------------
// Classic Bluetooth A2DP Audio Synthesis Callback
// ---------------------------------------------------------------------------
int32_t getAudioData(Frame* frame, int32_t frameCount) {
  AlertMode mode = currentMode;
  if (mode == MODE_TEST && millis() > testUntilMs) {
    currentMode = MODE_IDLE;
    mode = MODE_IDLE;
  }

  if (mode == MODE_IDLE || cfg.volume <= 0) {
    for (int32_t i = 0; i < frameCount; i++) {
      frame[i].channel1 = 0;
      frame[i].channel2 = 0;
    }
    return frameCount;
  }

  float baseFreq = (mode == MODE_DROWSY) ? (float)cfg.drowsyFreqHz
                 : (mode == MODE_DISTRACTED) ? (float)cfg.distractedFreqHz
                 : 720.0f;
  float overtoneFreq = baseFreq * 1.333f;
  float amp = (cfg.volume / 100.0f) * 18000.0f;

  uint32_t periodSamples = (uint32_t)((constrain(cfg.repeatMs, 300, 3000) / 1000.0f) * SAMPLE_RATE);
  if (periodSamples < 4410) periodSamples = 4410;

  for (int32_t i = 0; i < frameCount; i++) {
    uint32_t pos = audioSampleCount % periodSamples;
    bool toneOn = false;

    if (mode == MODE_DROWSY) {
      // Urgent rapid double-beep
      toneOn = (pos < periodSamples * 0.28f) ||
               (pos > periodSamples * 0.36f && pos < periodSamples * 0.64f);
    } else if (mode == MODE_DISTRACTED) {
      // Single clear mid-length warning pulse
      toneOn = (pos < periodSamples * 0.45f);
    } else {
      // Gentle test chime
      toneOn = (pos < periodSamples * 0.60f);
    }

    int16_t sample = 0;
    if (toneOn) {
      float s1 = sinf(audioPhase1);
      float s2 = sinf(audioPhase2);
      sample = (int16_t)(amp * (0.65f * s1 + 0.35f * s2));
      audioPhase1 += 2.0f * PI * baseFreq / SAMPLE_RATE;
      audioPhase2 += 2.0f * PI * overtoneFreq / SAMPLE_RATE;
      if (audioPhase1 >= 2.0f * PI) audioPhase1 -= 2.0f * PI;
      if (audioPhase2 >= 2.0f * PI) audioPhase2 -= 2.0f * PI;
    }

    frame[i].channel1 = sample;
    frame[i].channel2 = sample;
    audioSampleCount++;
  }
  return frameCount;
}

void startBluetoothA2DP() {
  if (!cfg.btEnabled || cfg.btSpeakerName.length() == 0) {
    Serial.println("[BT] Disabled or speaker name empty.");
    return;
  }
  Serial.print("[BT] Starting A2DP Source, connecting to speaker: ");
  Serial.println(cfg.btSpeakerName);
  a2dpSource.set_auto_reconnect(true);
  a2dpSource.start(cfg.btSpeakerName.c_str(), getAudioData);
}

// ---------------------------------------------------------------------------
// Wi-Fi Setup with SoftAP Fallback
// ---------------------------------------------------------------------------
void startWiFi() {
  WiFi.mode(WIFI_STA);
  if (cfg.wifiSsid.length() > 0) {
    Serial.printf("[WiFi] Connecting to %s ...\n", cfg.wifiSsid.c_str());
    WiFi.begin(cfg.wifiSsid.c_str(), cfg.wifiPass.c_str());
    unsigned long start = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - start < 15000) {
      delay(300);
      Serial.print(".");
    }
    Serial.println();
  }

  if (WiFi.status() == WL_CONNECTED) {
    apModeActive = false;
    Serial.print("[WiFi] Connected! Portal IP: http://");
    Serial.println(WiFi.localIP());
  } else if (cfg.apFallbackEnabled) {
    apModeActive = true;
    WiFi.mode(WIFI_AP_STA);
    WiFi.softAP(AP_SSID, AP_PASS);
    Serial.printf("[WiFi] Fallback AP started: SSID=%s PASS=%s\n", AP_SSID, AP_PASS);
    Serial.print("[WiFi] Open portal at: http://");
    Serial.println(WiFi.softAPIP());
  }
}

// ---------------------------------------------------------------------------
// Web Portal HTML
// ---------------------------------------------------------------------------
String buildPortalHtml() {
  String ipStr = apModeActive ? WiFi.softAPIP().toString() : WiFi.localIP().toString();
  bool btConn = a2dpSource.is_connected();

  String h;
  h.reserve(6500);
  h += F("<!DOCTYPE html><html lang='en'><head><meta charset='UTF-8'>");
  h += F("<meta name='viewport' content='width=device-width,initial-scale=1'>");
  h += F("<title>ZENITHS AI — ESP32 Portal</title>");
  h += F("<style>");
  h += F("body{font-family:Inter,Segoe UI,Arial,sans-serif;background:#F7F8F5;color:#193A3A;margin:0;padding:20px;}");
  h += F(".wrap{max-width:720px;margin:0 auto;}");
  h += F(".card{background:#fff;border:1px solid #D7DFDA;border-radius:12px;padding:20px;margin-bottom:16px;}");
  h += F("h1{margin:0 0 6px;font-size:22px;}h2{margin:0 0 12px;font-size:16px;border-bottom:1px solid #E5EBE7;padding-bottom:6px;}");
  h += F(".sub{color:#5A6E69;font-size:13px;margin:0 0 14px;}");
  h += F(".row{display:grid;grid-template-columns:1fr 1fr;gap:12px;}");
  h += F("@media(max-width:600px){.row{grid-template-columns:1fr;}}");
  h += F("label{display:block;font-size:12px;font-weight:600;margin:10px 0 4px;color:#35524D;}");
  h += F("input[type=text],input[type=password],input[type=number]{width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid #C5D0C9;border-radius:8px;font-size:13.5px;}");
  h += F(".chk{display:flex;align-items:center;gap:8px;margin-top:12px;font-size:13px;}");
  h += F(".btns{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px;}");
  h += F("button{border:none;border-radius:8px;padding:10px 16px;font-size:13.5px;font-weight:600;cursor:pointer;}");
  h += F(".pri{background:#193A3A;color:#fff;}.sec{background:#E9EFEA;color:#193A3A;}.warn{background:#C0392B;color:#fff;}");
  h += F(".pill{display:inline-block;padding:3px 10px;border-radius:999px;font-size:11.5px;font-weight:700;margin-right:6px;}");
  h += F(".ok{background:#EDF7ED;color:#1B5E20;}.bad{background:#FDECEA;color:#A93226;}.info{background:#EEF2FF;color:#3730A3;}");
  h += F(".stat{font-size:13px;line-height:1.8;}");
  h += F("</style></head><body><div class='wrap'>");

  h += F("<div class='card'><h1>ZENITHS AI — ESP32 Audio Node</h1>");
  h += "<p class='sub'>Configure Wi-Fi, Bluetooth Speaker A2DP target, alert tones, and server variables. Portal IP: <b>" + ipStr + "</b></p>";
  h += "<div class='stat'>";
  h += String("<span class='pill ") + (WiFi.status() == WL_CONNECTED ? "ok'>Wi-Fi Connected" : "info'>AP Setup Mode") + "</span>";
  h += String("<span class='pill ") + (btConn ? "ok'>BT Speaker Connected" : "bad'>BT Speaker Disconnected") + "</span>";
  h += "<span class='pill info'>State: " + String(modeToString(currentMode)) + "</span><br>";
  h += "Target BT Speaker: <b>" + htmlEscape(cfg.btSpeakerName) + "</b> &bull; Last Reason: <b>" + htmlEscape(lastReason) + "</b>";
  h += "</div><div class='btns'>";
  h += F("<button class='sec' type='button' onclick=\"fetch('/api/test',{method:'POST'}).then(()=>location.reload())\">Test Alert (2s)</button>");
  h += F("<button class='warn' type='button' onclick=\"fetch('/api/silence',{method:'POST'}).then(()=>location.reload())\">Silence</button>");
  h += F("<button class='sec' type='button' onclick=\"if(confirm('Reboot ESP32?'))fetch('/api/reboot',{method:'POST'})\">Reboot</button>");
  h += F("</div></div>");

  h += F("<form class='card' method='POST' action='/api/config'><h2>1. Network &amp; Bluetooth Speaker</h2><div class='row'>");
  h += "<div><label>Wi-Fi SSID</label><input type='text' name='wifi_ssid' value='" + htmlEscape(cfg.wifiSsid) + "'></div>";
  h += "<div><label>Wi-Fi Password</label><input type='password' name='wifi_pass' placeholder='Leave blank to keep current'></div>";
  h += "</div><label>Bluetooth Speaker Name (exact pairing name)</label>";
  h += "<input type='text' name='bt_name' value='" + htmlEscape(cfg.btSpeakerName) + "' placeholder='e.g. JBL GO 3'>";
  h += "<label class='chk'><input type='checkbox' name='bt_en' value='1'" + String(cfg.btEnabled ? " checked" : "") + "> Enable Classic Bluetooth A2DP Speaker Output</label>";
  h += "<label class='chk'><input type='checkbox' name='ap_fb' value='1'" + String(cfg.apFallbackEnabled ? " checked" : "") + "> Enable fallback SoftAP (ZENITHS-AI-SETUP) when Wi-Fi fails</label>";

  h += F("<h2 style='margin-top:20px'>2. Server &amp; ESP32-CAM Variables</h2><div class='row'>");
  h += "<div><label>Detection Server URL</label><input type='text' name='srv_url' value='" + htmlEscape(cfg.serverUrl) + "'></div>";
  h += "<div><label>ESP32-CAM Stream URL</label><input type='text' name='cam_url' value='" + htmlEscape(cfg.camStreamUrl) + "'></div></div>";

  h += F("<h2 style='margin-top:20px'>3. Alert Audio &amp; Messages</h2><div class='row'>");
  h += "<div><label>Volume (0–100%)</label><input type='number' name='volume' min='0' max='100' value='" + String(cfg.volume) + "'></div>";
  h += "<div><label>Alert Debounce Duration (s)</label><input type='number' name='alert_dur' min='1' max='10' value='" + String(cfg.alertDurationSec) + "'></div>";
  h += "<div><label>Drowsy Tone Freq (Hz)</label><input type='number' name='f_drowsy' min='300' max='3000' value='" + String(cfg.drowsyFreqHz) + "'></div>";
  h += "<div><label>Distracted Tone Freq (Hz)</label><input type='number' name='f_dist' min='300' max='3000' value='" + String(cfg.distractedFreqHz) + "'></div>";
  h += "<div><label>Pulse Repeat Period (ms)</label><input type='number' name='repeat_ms' min='300' max='3000' value='" + String(cfg.repeatMs) + "'></div></div>";
  h += "<label>Drowsy Alert Message</label><input type='text' name='msg_drowsy' value='" + htmlEscape(cfg.drowsyMsg) + "'>";
  h += "<label>Distracted Alert Message</label><input type='text' name='msg_dist' value='" + htmlEscape(cfg.distractedMsg) + "'>";

  h += F("<div class='btns'><button class='pri' type='submit'>Save &amp; Apply</button>");
  h += F("<button class='sec' type='submit' name='reboot' value='1'>Save &amp; Reboot</button></div></form>");
  h += F("<p class='sub' style='text-align:center'>ZENITHS AI &bull; On-Device ESP32 Configuration Portal</p>");
  h += F("</div></body></html>");
  return h;
}

// ---------------------------------------------------------------------------
// HTTP Route Handlers
// ---------------------------------------------------------------------------
void handleRoot() {
  server.send(200, "text/html", buildPortalHtml());
}

void handleGetStatus() {
  String json = "{";
  json += "\"state\":\"" + String(modeToString(currentMode)) + "\",";
  json += "\"reason\":\"" + jsonEscape(lastReason) + "\",";
  json += "\"message\":\"" + jsonEscape(lastMessage) + "\",";
  json += "\"wifi_connected\":" + String(WiFi.status() == WL_CONNECTED ? "true" : "false") + ",";
  json += "\"ap_mode\":" + String(apModeActive ? "true" : "false") + ",";
  json += "\"ip\":\"" + (apModeActive ? WiFi.softAPIP().toString() : WiFi.localIP().toString()) + "\",";
  json += "\"bt_speaker\":\"" + jsonEscape(cfg.btSpeakerName) + "\",";
  json += "\"bt_connected\":" + String(a2dpSource.is_connected() ? "true" : "false") + ",";
  json += "\"volume\":" + String(cfg.volume) + ",";
  json += "\"uptime_s\":" + String(millis() / 1000);
  json += "}";
  server.send(200, "application/json", json);
}

void handleGetConfig() {
  String json = "{";
  json += "\"wifi_ssid\":\"" + jsonEscape(cfg.wifiSsid) + "\",";
  json += "\"bt_name\":\"" + jsonEscape(cfg.btSpeakerName) + "\",";
  json += "\"bt_en\":" + String(cfg.btEnabled ? "true" : "false") + ",";
  json += "\"ap_fb\":" + String(cfg.apFallbackEnabled ? "true" : "false") + ",";
  json += "\"srv_url\":\"" + jsonEscape(cfg.serverUrl) + "\",";
  json += "\"cam_url\":\"" + jsonEscape(cfg.camStreamUrl) + "\",";
  json += "\"volume\":" + String(cfg.volume) + ",";
  json += "\"alert_dur\":" + String(cfg.alertDurationSec) + ",";
  json += "\"f_drowsy\":" + String(cfg.drowsyFreqHz) + ",";
  json += "\"f_dist\":" + String(cfg.distractedFreqHz) + ",";
  json += "\"repeat_ms\":" + String(cfg.repeatMs) + ",";
  json += "\"msg_drowsy\":\"" + jsonEscape(cfg.drowsyMsg) + "\",";
  json += "\"msg_dist\":\"" + jsonEscape(cfg.distractedMsg) + "\"";
  json += "}";
  server.send(200, "application/json", json);
}

void handlePostConfig() {
  if (server.hasArg("wifi_ssid"))  cfg.wifiSsid = server.arg("wifi_ssid");
  if (server.hasArg("wifi_pass") && server.arg("wifi_pass").length() > 0) {
    cfg.wifiPass = server.arg("wifi_pass");
  }
  if (server.hasArg("bt_name"))    cfg.btSpeakerName = server.arg("bt_name");
  if (server.hasArg("srv_url"))    cfg.serverUrl = server.arg("srv_url");
  if (server.hasArg("cam_url"))    cfg.camStreamUrl = server.arg("cam_url");
  if (server.hasArg("msg_drowsy")) cfg.drowsyMsg = server.arg("msg_drowsy");
  if (server.hasArg("msg_dist"))   cfg.distractedMsg = server.arg("msg_dist");
  if (server.hasArg("volume"))     cfg.volume = server.arg("volume").toInt();
  if (server.hasArg("alert_dur"))  cfg.alertDurationSec = server.arg("alert_dur").toInt();
  if (server.hasArg("f_drowsy"))   cfg.drowsyFreqHz = server.arg("f_drowsy").toInt();
  if (server.hasArg("f_dist"))     cfg.distractedFreqHz = server.arg("f_dist").toInt();
  if (server.hasArg("repeat_ms"))  cfg.repeatMs = server.arg("repeat_ms").toInt();

  cfg.btEnabled = server.hasArg("bt_en");
  cfg.apFallbackEnabled = server.hasArg("ap_fb");

  saveConfig();

  bool doReboot = server.hasArg("reboot");
  if (doReboot) {
    server.send(200, "text/html",
      "<html><body style='font-family:sans-serif;padding:30px'><h3>Saved! Rebooting ESP32...</h3>"
      "<p>Reconnect to the portal in ~10 seconds.</p></body></html>");
    delay(600);
    ESP.restart();
  } else {
    server.sendHeader("Location", "/");
    server.send(303);
  }
}

void handlePostAlert() {
  String state = server.arg("state");
  String reason = server.arg("reason");
  String msg = server.arg("message");

  // Also support JSON body from Python detection server
  if (state.length() == 0 && server.hasArg("plain")) {
    String body = server.arg("plain");
    state = extractJsonField(body, "state");
    reason = extractJsonField(body, "reason");
    msg = extractJsonField(body, "message");
  }

  state.toUpperCase();
  if (state == "DROWSY" || state == "EYES_CLOSED") {
    currentMode = MODE_DROWSY;
    alertStartedMs = millis();
    lastReason = reason.length() ? reason : "EYES_CLOSED";
    lastMessage = msg.length() ? msg : cfg.drowsyMsg;
  } else if (state == "DISTRACTED" || state == "LOOK_LEFT" || state == "LOOK_RIGHT") {
    currentMode = MODE_DISTRACTED;
    alertStartedMs = millis();
    lastReason = reason.length() ? reason : state;
    lastMessage = msg.length() ? msg : cfg.distractedMsg;
  } else {
    currentMode = MODE_IDLE;
    lastReason = "NONE";
    lastMessage = "Nominal vigilance";
  }

  Serial.printf("[ALERT] state=%s reason=%s msg=%s\n",
                modeToString(currentMode), lastReason.c_str(), lastMessage.c_str());
  server.send(200, "application/json",
              String("{\"ok\":true,\"state\":\"") + modeToString(currentMode) + "\"}");
}

void handleTestAlert() {
  currentMode = MODE_TEST;
  testUntilMs = millis() + 2000;
  lastReason = "MANUAL_TEST";
  lastMessage = "Test alert triggered from web portal";
  server.send(200, "application/json", "{\"ok\":true,\"state\":\"TEST\"}");
}

void handleSilence() {
  currentMode = MODE_IDLE;
  lastReason = "SILENCED";
  lastMessage = "Silenced from web portal";
  server.send(200, "application/json", "{\"ok\":true,\"state\":\"NORMAL\"}");
}

void handleReboot() {
  server.send(200, "application/json", "{\"ok\":true,\"rebooting\":true}");
  delay(500);
  ESP.restart();
}

// ---------------------------------------------------------------------------
// Arduino Setup & Loop
// ---------------------------------------------------------------------------
void setup() {
  Serial.begin(115200);
  delay(300);
  Serial.println("\n=== ZENITHS AI — ESP32 Audio Node ===");

  loadConfig();
  startWiFi();
  startBluetoothA2DP();

  server.on("/", HTTP_GET, handleRoot);
  server.on("/api/status", HTTP_GET, handleGetStatus);
  server.on("/api/config", HTTP_GET, handleGetConfig);
  server.on("/api/config", HTTP_POST, handlePostConfig);
  server.on("/api/alert", HTTP_POST, handlePostAlert);
  server.on("/api/test", HTTP_POST, handleTestAlert);
  server.on("/api/silence", HTTP_POST, handleSilence);
  server.on("/api/reboot", HTTP_POST, handleReboot);
  server.begin();

  Serial.println("[HTTP] Web configuration portal ready.");
}

void loop() {
  server.handleClient();
  delay(2);
}
