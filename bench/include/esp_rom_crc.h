// Banc d'essai : somme de contrôle CRC-32, même calcul que dans la mémoire morte de l'ESP32.
#pragma once
#include <stdint.h>
static inline uint32_t esp_rom_crc32_le(uint32_t crc, const uint8_t *data, uint32_t size) {
  crc = ~crc;
  while (size--) {
    crc ^= *data++;
    for (int i = 0; i < 8; i++) crc = (crc >> 1) ^ (0xEDB88320u & (0u - (crc & 1)));
  }
  return ~crc;
}
