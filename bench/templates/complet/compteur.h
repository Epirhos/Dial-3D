// Compteur borné, écrit en C : il ne dépend ni de l'écran ni du Dial.
#pragma once

#ifdef __cplusplus
extern "C" {  // permet à main.cpp (C++) d'appeler compteur.c (C)
#endif

typedef struct {
  int valeur;
  int minimum;
  int maximum;
} Compteur;

void compteur_ajouter(Compteur *compteur, int pas);

#ifdef __cplusplus
}
#endif
