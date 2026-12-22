// Affiche un compteur réglé avec la bague. Le bouton le remet à zéro.
#include <M5Dial.h>

#include "compteur.h"

static Compteur compteur = {0, 0, 100};
static long positionBague = 0;

static void afficher() {
  M5Dial.Display.fillScreen(TFT_BLACK);
  M5Dial.Display.drawString(String(compteur.valeur), 120, 120);
}

void setup() {
  auto cfg = M5.config();
  M5Dial.begin(cfg, true, false);  // bague : oui, lecteur RFID : non
  M5Dial.Display.setTextDatum(middle_center);
  M5Dial.Display.setTextSize(4);
  afficher();
}

void loop() {
  M5Dial.update();
  long position = M5Dial.Encoder.read() / 4;  // quatre impulsions par cran
  if (position != positionBague) {
    compteur_ajouter(&compteur, position - positionBague);
    positionBague = position;
    afficher();
  }
  if (M5Dial.BtnA.wasPressed()) {
    compteur.valeur = 0;
    afficher();
  }
}
