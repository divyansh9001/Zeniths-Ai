/*
 * ZENITHS AI — ESP32-CAM (AI-Thinker OV2640) Streaming Firmware
 *
 * Streams MJPEG video over Wi-Fi to the ZENITHS AI Python Detection Server.
 * Includes a built-in web config portal (and fallback SoftAP "ZENITHS-CAM-SETUP"
 * at http://192.168.4.1) so you can update Wi-Fi credentials, resolution, JPEG
 * quality, and onboard flash LED without reflashing.
 *
 * Endpoints:
 *   GET  /          Live preview page
 *   GET  /stream    MJPEG multipart stream (http://<cam-ip>/stream)
 *   GET  /capture   Single JPEG snapshot
 *   GET  /status    JSON camera status
 *   GET  /config    Web config portal
 *   POST /config    Save settings to NVS (Preferences)
 *   POST /reboot    Reboot camera
 *
 * Arduino IDE Board Settings:
 *   - Board: AI Thinker ESP32-CAM
 *   - Flash Mode: QIO / 80MHz
 *   - Partition Scheme: Huge APP (3MB No OTA/1MB SPIFFS)
 *   - Remember to connect GPIO 0 -> GND while flashing, then REMOVE to boot!
 */

#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>
#include <Preferences.h>
#include "esp_camera.h"

// AI-Thinker ESP32-CAM pin definitions
#define PWDN_GPIO_NUM     32
#define RESET_GPIO_NUM    -1
#define XCLK_GPIO_NUM      0
#define SIOD_GPIO_NUM     26
#define SIOC_GPIO_NUM     27
#define Y9_GPIO_NUM       35
#define Y8_GPIO_NUM       34
#define Y7_GPIO_NUM       39
#define Y6_GPIO_NUM       36
#define Y5_GPIO_NUM       21
#define Y4_GPIO_NUM       19
#define Y3_GPIO_NUM       18
#define Y2_GPIO_NUM        5
#define VSYNC_GPIO_NUM    25
#define HREF_GPIO_NUM     23
#define PCLK_GPIO_NUM     22
#define FLASH_LED_PIN      4

static const char* NVS_NS  = "zeniths_cam";
static const char* AP_SSID = "ZENITHS-CAM-SETUP";
static const char* AP_PASS = "zeniths123";

struct CamConfig {
  String wifiSsid;
  String wifiPass;
  int frameSize;      // 0=QVGA(320x240), 1=VGA(640x480), 2=SVGA(800x600)
  int jpegQuality;    // 10 (best) .. 63 (smallest)
  bool flashEnabled;
};

Preferences prefs;
WebServer server(80);
CamConfig camCfg;
bool apMode = false;

void loadCamConfig() {
  prefs.begin(NVS_NS, true);
  camCfg.wifiSsid     = prefs.getString("wifi_ssid", "");
  camCfg.wifiPass     = prefs.getString("wifi_pass", "");
  camCfg.frameSize    = prefs.getInt("frame_sz", 1);    // default VGA
  camCfg.jpegQuality  = prefs.getInt("quality", 14);
  camCfg.flashEnabled = prefs.getBool("flash", false);
  prefs.end();
}

void saveCamConfig() {
  prefs.begin(NVS_NS, false);
  prefs.putString("wifi_ssid", camCfg.wifiSsid);
  prefs.putString("wifi_pass", camCfg.wifiPass);
  prefs.putInt("frame_sz", constrain(camCfg.frameSize, 0, 2));
  prefs.putInt("quality", constrain(camCfg.jpegQuality, 10, 63));
  prefs.putBool("flash", camCfg.flashEnabled);
  prefs.end();
}

framesize_t toFrameSize(int idx) {
  if (idx == 0) return FRAMESIZE_QVGA;
  if (idx == 2) return FRAMESIZE_SVGA;
  return FRAMESIZE_VGA;
}

bool initCamera() {
  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer   = LEDC_TIMER_0;
  config.pin_d0       = Y2_GPIO_NUM;
  config.pin_d1       = Y3_GPIO_NUM;
  config.pin_d2       = Y4_GPIO_NUM;
  config.pin_d3       = Y5_GPIO_NUM;
  config.pin_d4       = Y6_GPIO_NUM;
  config.pin_d5       = Y7_GPIO_NUM;
  config.pin_d6       = Y8_GPIO_NUM;
  config.pin_d7       = Y9_GPIO_NUM;
  config.pin_xclk     = XCLK_GPIO_NUM;
  config.pin_pclk     = PCLK_GPIO_NUM;
  config.pin_vsync    = VSYNC_GPIO_NUM;
  config.pin_href     = HREF_GPIO_NUM;
  config.pin_sccb_sda = SIOD_GPIO_NUM;
  config.pin_sccb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn     = PWDN_GPIO_NUM;
  config.pin_reset    = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;
  config.frame_size   = toFrameSize(camCfg.frameSize);
  config.jpeg_quality = camCfg.jpegQuality;
  config.fb_count     = psramFound() ? 2 : 1;
  config.grab_mode    = CAMERA_GRAB_LATEST;

  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("[CAM] Init failed: 0x%x\n", err);
    return false;
  }

  pinMode(FLASH_LED_PIN, OUTPUT);
  digitalWrite(FLASH_LED_PIN, camCfg.flashEnabled ? HIGH : LOW);
  return true;
}

void startWiFi() {
  WiFi.mode(WIFI_STA);
  if (camCfg.wifiSsid.length() > 0) {
    Serial.printf("[WiFi] Connecting to %s ...\n", camCfg.wifiSsid.c_str());
    WiFi.begin(camCfg.wifiSsid.c_str(), camCfg.wifiPass.c_str());
    unsigned long t0 = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - t0 < 15000) {
      delay(300);
      Serial.print(".");
    }
    Serial.println();
  }

  if (WiFi.status() == WL_CONNECTED) {
    apMode = false;
    Serial.print("[WiFi] Connected! Stream URL: http://");
    Serial.print(WiFi.localIP());
    Serial.println("/stream");
  } else {
    apMode = true;
    WiFi.mode(WIFI_AP_STA);
    WiFi.softAP(AP_SSID, AP_PASS);
    Serial.printf("[WiFi] Fallback AP started: SSID=%s PASS=%s\n", AP_SSID, AP_PASS);
    Serial.print("[WiFi] Config portal: http://");
    Serial.print(WiFi.softAPIP());
    Serial.println("/config");
  }
}

void handleRoot() {
  String ip = apMode ? WiFi.softAPIP().toString() : WiFi.localIP().toString();
  String html = "<!DOCTYPE html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
                "<title>ZENITHS AI — ESP32-CAM</title>"
                "<style>body{font-family:Inter,Arial,sans-serif;background:#F7F8F5;color:#193A3A;padding:20px;text-align:center}"
                "img{max-width:100%;border-radius:10px;border:2px solid #193A3A}a{color:#193A3A;font-weight:700;margin:0 10px}</style></head>"
                "<body><h2>ZENITHS AI — ESP32-CAM</h2>"
                "<p>Stream: <code>http://" + ip + "/stream</code> | <a href='/config'>Configure</a> | <a href='/capture'>Snapshot</a></p>"
                "<img src='/stream' alt='Live Stream'></body></html>";
  server.send(200, "text/html", html);
}

void handleCapture() {
  camera_fb_t* fb = esp_camera_fb_get();
  if (!fb) {
    server.send(500, "text/plain", "Camera capture failed");
    return;
  }
  server.sendHeader("Content-Disposition", "inline; filename=capture.jpg");
  server.send_P(200, "image/jpeg", (const char*)fb->buf, fb->len);
  esp_camera_fb_return(fb);
}

void handleStream() {
  WiFiClient client = server.client();
  client.println("HTTP/1.1 200 OK");
  client.println("Content-Type: multipart/x-mixed-replace; boundary=frame");
  client.println("Cache-Control: no-cache");
  client.println();

  while (client.connected()) {
    camera_fb_t* fb = esp_camera_fb_get();
    if (!fb) {
      delay(50);
      continue;
    }
    client.println("--frame");
    client.println("Content-Type: image/jpeg");
    client.printf("Content-Length: %u\r\n\r\n", fb->len);
    client.write(fb->buf, fb->len);
    client.println();
    esp_camera_fb_return(fb);
    delay(25);
  }
}

void handleStatus() {
  String ip = apMode ? WiFi.softAPIP().toString() : WiFi.localIP().toString();
  String json = "{";
  json += "\"ip\":\"" + ip + "\",";
  json += "\"stream_url\":\"http://" + ip + "/stream\",";
  json += "\"ap_mode\":" + String(apMode ? "true" : "false") + ",";
  json += "\"rssi\":" + String(WiFi.RSSI()) + ",";
  json += "\"frame_size\":" + String(camCfg.frameSize) + ",";
  json += "\"jpeg_quality\":" + String(camCfg.jpegQuality) + ",";
  json += "\"flash\":" + String(camCfg.flashEnabled ? "true" : "false");
  json += "}";
  server.send(200, "application/json", json);
}

void handleGetConfig() {
  String h = "<!DOCTYPE html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
             "<title>ZENITHS AI — CAM Config</title>"
             "<style>body{font-family:Inter,Arial,sans-serif;background:#F7F8F5;color:#193A3A;padding:20px}"
             ".card{max-width:480px;margin:0 auto;background:#fff;padding:20px;border-radius:12px;border:1px solid #D7DFDA}"
             "label{display:block;font-size:12px;font-weight:700;margin-top:10px}"
             "input,select{width:100%;box-sizing:border-box;padding:8px;border:1px solid #C5D0C9;border-radius:7px;margin-top:4px}"
             "button{margin-top:16px;background:#193A3A;color:#fff;border:none;border-radius:8px;padding:10px 18px;font-weight:600;cursor:pointer}</style></head>"
             "<body><div class='card'><h2>ESP32-CAM Config Portal</h2><form method='POST' action='/config'>"
             "<label>Wi-Fi SSID</label><input type='text' name='wifi_ssid' value='" + camCfg.wifiSsid + "'>"
             "<label>Wi-Fi Password</label><input type='password' name='wifi_pass' placeholder='Leave blank to keep'>"
             "<label>Resolution</label><select name='frame_sz'>"
             "<option value='0'" + String(camCfg.frameSize == 0 ? " selected" : "") + ">QVGA (320x240, Fastest)</option>"
             "<option value='1'" + String(camCfg.frameSize == 1 ? " selected" : "") + ">VGA (640x480, Recommended)</option>"
             "<option value='2'" + String(camCfg.frameSize == 2 ? " selected" : "") + ">SVGA (800x600)</option></select>"
             "<label>JPEG Quality (10=best, 63=smallest)</label><input type='number' name='quality' min='10' max='63' value='" + String(camCfg.jpegQuality) + "'>"
             "<label><input type='checkbox' style='width:auto' name='flash' value='1'" + String(camCfg.flashEnabled ? " checked" : "") + "> Enable Flash LED</label>"
             "<button type='submit'>Save &amp; Reboot</button></form><p><a href='/'>← Back to Preview</a></p></div></body></html>";
  server.send(200, "text/html", h);
}

void handlePostConfig() {
  if (server.hasArg("wifi_ssid")) camCfg.wifiSsid = server.arg("wifi_ssid");
  if (server.hasArg("wifi_pass") && server.arg("wifi_pass").length() > 0) {
    camCfg.wifiPass = server.arg("wifi_pass");
  }
  if (server.hasArg("frame_sz")) camCfg.frameSize = server.arg("frame_sz").toInt();
  if (server.hasArg("quality"))  camCfg.jpegQuality = server.arg("quality").toInt();
  camCfg.flashEnabled = server.hasArg("flash");
  saveCamConfig();

  server.send(200, "text/html", "<html><body style='font-family:sans-serif;padding:30px'><h3>Saved! Rebooting ESP32-CAM...</h3></body></html>");
  delay(600);
  ESP.restart();
}

void handleReboot() {
  server.send(200, "application/json", "{\"ok\":true}");
  delay(400);
  ESP.restart();
}

void setup() {
  Serial.begin(115200);
  delay(300);
  Serial.println("\n=== ZENITHS AI — ESP32-CAM ===");

  loadCamConfig();
  if (!initCamera()) {
    Serial.println("[CAM] Camera init failed — check ribbon cable & 5V/2A power!");
  }
  startWiFi();

  server.on("/", HTTP_GET, handleRoot);
  server.on("/stream", HTTP_GET, handleStream);
  server.on("/capture", HTTP_GET, handleCapture);
  server.on("/status", HTTP_GET, handleStatus);
  server.on("/config", HTTP_GET, handleGetConfig);
  server.on("/config", HTTP_POST, handlePostConfig);
  server.on("/reboot", HTTP_POST, handleReboot);
  server.begin();
}

void loop() {
  server.handleClient();
  delay(2);
}
