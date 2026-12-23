// Banc d'essai : broches vues par la librairie d'Espressif, avec le maintien (« hold ») utile en veille.
#pragma once
#include "../Arduino.h"
#include "../esp_err.h"
HOST(gpio_hold) void host_gpio_hold(int pin, int on);  // broche -1 : maintien pendant la veille profonde

typedef enum {
  GPIO_NUM_NC = -1, GPIO_NUM_0, GPIO_NUM_1, GPIO_NUM_2, GPIO_NUM_3, GPIO_NUM_4, GPIO_NUM_5, GPIO_NUM_6, GPIO_NUM_7, GPIO_NUM_8, GPIO_NUM_9, GPIO_NUM_10,
  GPIO_NUM_11, GPIO_NUM_12, GPIO_NUM_13, GPIO_NUM_14, GPIO_NUM_15, GPIO_NUM_16, GPIO_NUM_17, GPIO_NUM_18, GPIO_NUM_19, GPIO_NUM_20, GPIO_NUM_21,
  GPIO_NUM_26 = 26, GPIO_NUM_27, GPIO_NUM_28, GPIO_NUM_29, GPIO_NUM_30, GPIO_NUM_31, GPIO_NUM_32, GPIO_NUM_33, GPIO_NUM_34, GPIO_NUM_35, GPIO_NUM_36, GPIO_NUM_37,
  GPIO_NUM_38, GPIO_NUM_39, GPIO_NUM_40, GPIO_NUM_41, GPIO_NUM_42, GPIO_NUM_43, GPIO_NUM_44, GPIO_NUM_45, GPIO_NUM_46, GPIO_NUM_47, GPIO_NUM_48, GPIO_NUM_MAX
} gpio_num_t;
inline esp_err_t gpio_set_level(gpio_num_t pin, uint32_t level) { digitalWrite(pin, level); return ESP_OK; }
inline int gpio_get_level(gpio_num_t pin) { return digitalRead(pin); }
inline esp_err_t gpio_hold_en(gpio_num_t pin) { host_gpio_hold(pin, 1); return ESP_OK; }
inline esp_err_t gpio_hold_dis(gpio_num_t pin) { host_gpio_hold(pin, 0); return ESP_OK; }
inline void gpio_deep_sleep_hold_en() { host_gpio_hold(-1, 1); }
inline void gpio_deep_sleep_hold_dis() { host_gpio_hold(-1, 0); }
