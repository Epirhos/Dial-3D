// Banc d'essai : files d'attente de FreeRTOS, incluses par Arduino.h comme sur l'ESP32.
#pragma once
#include "../Arduino.h"
#include <deque>
#include <vector>
typedef uint32_t TickType_t;
typedef int BaseType_t;
typedef unsigned UBaseType_t;
#define pdFALSE 0
#define pdTRUE 1
#define pdFAIL 0
#define pdPASS 1
#define errQUEUE_FULL 0
#define portMAX_DELAY 0xFFFFFFFFu
#define portTICK_PERIOD_MS 1
#define pdMS_TO_TICKS(ms) ((TickType_t)(ms))
inline void vTaskDelay(TickType_t ticks) { delay(ticks); }
inline TickType_t xTaskGetTickCount() { return millis(); }

struct QueueDefinition { size_t length, size; std::deque<std::vector<uint8_t>> items; };
typedef QueueDefinition *QueueHandle_t;
inline QueueHandle_t xQueueCreate(UBaseType_t length, UBaseType_t size) { return length ? new QueueDefinition{length, size, {}} : nullptr; }
inline void vQueueDelete(QueueHandle_t q) { delete q; }
inline UBaseType_t uxQueueMessagesWaiting(QueueHandle_t q) { return q->items.size(); }
inline UBaseType_t uxQueueSpacesAvailable(QueueHandle_t q) { return q->length - q->items.size(); }
inline BaseType_t xQueueReset(QueueHandle_t q) { q->items.clear(); return pdPASS; }
inline BaseType_t xQueueSend(QueueHandle_t q, const void *item, TickType_t wait) {
  for (; q->items.size() >= q->length; wait -= wait != portMAX_DELAY) { if (!wait) return errQUEUE_FULL; delay(1); }
  auto bytes = (const uint8_t *)item;
  q->items.emplace_back(bytes, bytes + q->size);
  return pdTRUE;
}
#define xQueueSendToBack xQueueSend
inline BaseType_t xQueueSendFromISR(QueueHandle_t q, const void *item, BaseType_t *woken) { if (woken) *woken = pdFALSE; return xQueueSend(q, item, 0); }
inline BaseType_t xQueuePeek(QueueHandle_t q, void *item, TickType_t wait) {
  for (; q->items.empty(); wait -= wait != portMAX_DELAY) { if (!wait) return pdFALSE; delay(1); }
  memcpy(item, q->items.front().data(), q->size);
  return pdTRUE;
}
inline BaseType_t xQueueReceive(QueueHandle_t q, void *item, TickType_t wait) {
  if (!xQueuePeek(q, item, wait)) return pdFALSE;
  q->items.pop_front();
  return pdTRUE;
}
