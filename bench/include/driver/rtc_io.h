// Banc d'essai : broches encore actives en veille profonde. Sur l'ESP32-S3, ce sont G0 à G21.
#pragma once
#include "gpio.h"
inline bool rtc_gpio_is_valid_gpio(gpio_num_t pin) { return pin >= 0 && pin <= 21; }
// Les résistances de tirage n'ont pas d'effet ici : les broches simulées ont toujours un niveau net.
inline esp_err_t rtc_gpio_pull_(gpio_num_t pin) { return rtc_gpio_is_valid_gpio(pin) ? ESP_OK : ESP_ERR_INVALID_ARG; }
inline esp_err_t rtc_gpio_pullup_en(gpio_num_t pin) { return rtc_gpio_pull_(pin); }
inline esp_err_t rtc_gpio_pullup_dis(gpio_num_t pin) { return rtc_gpio_pull_(pin); }
inline esp_err_t rtc_gpio_pulldown_en(gpio_num_t pin) { return rtc_gpio_pull_(pin); }
inline esp_err_t rtc_gpio_pulldown_dis(gpio_num_t pin) { return rtc_gpio_pull_(pin); }
