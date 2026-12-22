#include "compteur.h"

void compteur_ajouter(Compteur *compteur, int pas) {
  int valeur = compteur->valeur + pas;
  if (valeur < compteur->minimum) valeur = compteur->minimum;
  if (valeur > compteur->maximum) valeur = compteur->maximum;
  compteur->valeur = valeur;
}
