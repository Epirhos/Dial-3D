// Fonctions Arduino utilisables depuis un fichier .c. L'écran et Serial sont des objets C++ : appelle-les depuis un .cpp.
#pragma once
#include <math.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define HOST(name) __attribute__((import_module("host"), import_name(#name)))
HOST(micros) double host_micros(void);
HOST(delay) void host_delay(double microseconds);
HOST(pin_mode) void host_pin_mode(int pin, int mode);
HOST(pin_write) void host_pin_write(int pin, int value);
HOST(pin_read) int host_pin_read(int pin);
HOST(analog_read) int host_analog_read(int pin);

enum { LOW = 0, HIGH = 1 };
enum { INPUT = 0x01, OUTPUT = 0x03, INPUT_PULLUP = 0x05, INPUT_PULLDOWN = 0x09 };
typedef uint8_t byte;
typedef bool boolean;

static inline unsigned long micros(void) { return (unsigned long)(uint64_t)host_micros(); }
static inline unsigned long millis(void) { return (unsigned long)(uint64_t)(host_micros() / 1000); }
static inline void delay(uint32_t ms) { host_delay(ms * 1000.0); }
static inline void delayMicroseconds(uint32_t us) { host_delay(us); }
static inline void pinMode(uint8_t pin, uint8_t mode) { host_pin_mode(pin, mode); }
static inline void digitalWrite(uint8_t pin, uint8_t value) { host_pin_write(pin, value); }
static inline int digitalRead(uint8_t pin) { return host_pin_read(pin); }
static inline uint16_t analogRead(uint8_t pin) { return (uint16_t)host_analog_read(pin); }
static inline long map(long x, long a, long b, long c, long d) { return (x - a) * (d - c) / (b - a) + c; }
