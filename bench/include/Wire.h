// Banc d'essai : bus I2C, limité à la recherche d'adresses. Seul le port A (SDA G13, SCL G15)
// et le bus interne (SDA G11, SCL G12) ont des composants.
#pragma once
#include "Arduino.h"
class TwoWire {
public:
  bool begin(int sda = -1, int scl = -1, uint32_t = 0) { sda_ = sda; scl_ = scl; return true; }
  bool answers(uint8_t addr) const {
    if (sda_ == 13 && scl_ == 15) return host_sensor(SENSOR_ENV) && (addr == 0x44 || addr == 0x70);
    if (sda_ == 11 && scl_ == 12) return addr == 0x28 || addr == 0x38 || addr == 0x51;
    return false;
  }
  void beginTransmission(uint8_t addr) { addr_ = addr; }
  uint8_t endTransmission(bool = true) { return answers(addr_) ? 0 : 2; }  // 2 : adresse sans réponse
private:
  int sda_ = -1, scl_ = -1;
  uint8_t addr_ = 0;
};
inline TwoWire Wire;
