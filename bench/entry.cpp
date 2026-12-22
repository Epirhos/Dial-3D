// Portes d'entrée appelées par bench/runtime.js.
void setup();
void loop();
extern "C" __attribute__((export_name("bench_setup"))) void bench_setup() { setup(); }
extern "C" __attribute__((export_name("bench_loop"))) void bench_loop() { loop(); }
