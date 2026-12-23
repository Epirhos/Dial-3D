// Pour tests/radio.test.js : compteur partagé par ESP-NOW, veille profonde, polices.
#include <M5Dial.h>
#include <WiFi.h>
#include <esp_now.h>
#include <esp_sleep.h>
#include <driver/rtc_io.h>

static const uint8_t EVERYONE[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};
static QueueHandle_t inbox;
static uint8_t last[6];

static void onReceive(const esp_now_recv_info_t *info, const uint8_t *data, int size) { memcpy(last, info->src_addr, 6); xQueueSend(inbox, data, 0); }
static void onSent(const uint8_t *, esp_now_send_status_t status) { Serial.println(status == ESP_NOW_SEND_SUCCESS ? "recu" : "perdu"); }
static esp_err_t add(const uint8_t *mac, uint8_t channel) {
  esp_now_peer_info_t peer = {};
  memcpy(peer.peer_addr, mac, 6);
  peer.channel = channel;
  return esp_now_add_peer(&peer);
}

void setup() {
  gpio_hold_dis(GPIO_NUM_46);
  M5Dial.begin(true, false);
  inbox = xQueueCreate(4, sizeof(int32_t));
  Serial.printf("reveil=%d init=%d ", esp_sleep_get_wakeup_cause(), esp_now_init() != ESP_OK);
  WiFi.mode(WIFI_STA);
  esp_now_init();
  esp_now_register_recv_cb(onReceive);
  esp_now_register_send_cb(onSent);
  int32_t zero = 0;
  Serial.printf("inconnu=%d ", esp_now_send(EVERYONE, (uint8_t *)&zero, 4) == ESP_ERR_ESPNOW_NOT_FOUND);
  Serial.printf("bouton=%d\n", esp_sleep_enable_ext0_wakeup(GPIO_NUM_42, 0) == ESP_ERR_INVALID_ARG);
  add(EVERYONE, 1);
}
void loop() {
  M5Dial.update();
  int32_t value;
  while (xQueueReceive(inbox, &value, 0)) Serial.printf("de %02x : %d\n", last[5], (int)value);
  if (!Serial.available()) return;
  String order = Serial.readStringUntil('\n');
  if (order.startsWith("tous ")) { value = order.substring(5).toInt(); esp_now_send(EVERYONE, (uint8_t *)&value, 4); }
  if (order.startsWith("a ")) {
    uint8_t mac[6];
    WiFi.macAddress(mac);
    mac[5] = order.substring(2).toInt();
    add(mac, 0);
    value = 7;
    esp_now_send(mac, (uint8_t *)&value, 4);
  }
  if (order == "canal 6") esp_wifi_set_channel(6, WIFI_SECOND_CHAN_NONE);
  if (order == "largeur") {
    M5Dial.Display.setFont(&fonts::Font4);
    int first = M5Dial.Display.textWidth("Nouvelle partie ?");
    M5Dial.Display.setFont(&fonts::Font7);
    Serial.printf("%d %d %d\n", first, M5Dial.Display.textWidth("40"), M5Dial.Display.fontHeight());
  }
  if (order.startsWith("dormir")) {
    if (order == "dormir garde") { gpio_hold_en(GPIO_NUM_46); gpio_deep_sleep_hold_en(); }
    esp_sleep_enable_ext0_wakeup(GPIO_NUM_14, 0);
    esp_sleep_enable_timer_wakeup(60000000ULL);
    esp_deep_sleep_start();
  }
}
