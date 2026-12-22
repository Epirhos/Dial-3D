// Banc d'essai : module ENV III (température, humidité, pression) de la librairie M5Unit-ENV.
#pragma once
#include "Arduino.h"
#include "Wire.h"
#define SHT3X_I2C_ADDR 0x44
#define QMP6988_SLAVE_ADDRESS_L (0x70)
#define QMP6988_SLAVE_ADDRESS_H (0x56)

class SHT3X {
public:
  bool begin(TwoWire *wire = &Wire, uint8_t addr = SHT3X_I2C_ADDR, uint8_t sda = 21, uint8_t scl = 22, long freq = 400000U) {
    wire->begin(sda, scl, freq);
    wire_ = wire; addr_ = addr;
    return wire->answers(addr);
  }
  bool update() {
    if (!wire_ || !wire_->answers(addr_)) return false;
    cTemp = host_sensor(SENSOR_TEMPERATURE) / 100.0f;
    fTemp = cTemp * 1.8f + 32;
    humidity = host_sensor(SENSOR_HUMIDITY) / 100.0f;
    return true;
  }
  float cTemp = 0, fTemp = 0, humidity = 0;
private:
  TwoWire *wire_ = nullptr;
  uint8_t addr_ = 0;
};

class QMP6988 {
public:
  bool begin(TwoWire *wire = &Wire, uint8_t addr = QMP6988_SLAVE_ADDRESS_H, uint8_t sda = 21, uint8_t scl = 22, long freq = 400000U) {
    wire->begin(sda, scl, freq);
    wire_ = wire; addr_ = addr;
    return wire->answers(addr);
  }
  bool update() {
    if (!wire_ || !wire_->answers(addr_)) return false;
    cTemp = host_sensor(SENSOR_TEMPERATURE) / 100.0f;
    pressure = host_sensor(SENSOR_PRESSURE) * 10.0f;  // en pascals
    altitude = (powf(101325 / pressure, 1 / 5.257f) - 1) * (cTemp + 273.15f) / 0.0065f;
    return true;
  }
  float pressure = 0, cTemp = 0, altitude = 0;
private:
  TwoWire *wire_ = nullptr;
  uint8_t addr_ = 0;
};
