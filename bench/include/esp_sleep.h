// Banc d'essai : veille profonde. La mémoire est perdue et le programme repart de setup() au réveil.
// La veille légère n'est pas simulée.
#pragma once
#include "driver/rtc_io.h"
HOST(sleep_wake) void host_sleep_wake(int source, double value, int level);
HOST(sleep) void host_sleep();
HOST(wake_cause) int host_wake_cause();

typedef enum { ESP_SLEEP_WAKEUP_UNDEFINED, ESP_SLEEP_WAKEUP_ALL, ESP_SLEEP_WAKEUP_EXT0, ESP_SLEEP_WAKEUP_EXT1, ESP_SLEEP_WAKEUP_TIMER } esp_sleep_source_t;
typedef esp_sleep_source_t esp_sleep_wakeup_cause_t;
typedef enum { ESP_EXT1_WAKEUP_ANY_LOW = 0, ESP_EXT1_WAKEUP_ANY_HIGH = 1 } esp_sleep_ext1_wakeup_mode_t;

inline esp_err_t esp_sleep_enable_ext0_wakeup(gpio_num_t pin, int level) {
  if (!rtc_gpio_is_valid_gpio(pin)) return ESP_ERR_INVALID_ARG;
  host_sleep_wake(ESP_SLEEP_WAKEUP_EXT0, pin, level);
  return ESP_OK;
}
inline esp_err_t esp_sleep_enable_ext1_wakeup(uint64_t mask, esp_sleep_ext1_wakeup_mode_t mode) {
  if (!mask || mask >> 22) return ESP_ERR_INVALID_ARG;
  host_sleep_wake(ESP_SLEEP_WAKEUP_EXT1, (double)mask, mode);
  return ESP_OK;
}
inline esp_err_t esp_sleep_enable_timer_wakeup(uint64_t us) { host_sleep_wake(ESP_SLEEP_WAKEUP_TIMER, (double)us, 0); return ESP_OK; }
inline esp_sleep_wakeup_cause_t esp_sleep_get_wakeup_cause() { return (esp_sleep_wakeup_cause_t)host_wake_cause(); }
[[noreturn]] inline void esp_deep_sleep_start() { host_sleep(); __builtin_unreachable(); }
[[noreturn]] inline void esp_deep_sleep(uint64_t us) { esp_sleep_enable_timer_wakeup(us); esp_deep_sleep_start(); }
