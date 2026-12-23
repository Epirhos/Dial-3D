# Guide d'utilisation de Dial 3D

Dial 3D simule le M5Stack Dial v1.1 : tu peux le programmer, le démonter et l'apprendre sans en posséder un. Ce guide explique chaque élément de l'écran. Les numéros renvoient aux images.

- [Premiers pas](#premiers-pas)
- [Programmer](#programmer) : [projets](#créer-un-projet), [deux langages](#mélanger-les-langages), [éditeur](#écrire), [erreurs](#comprendre-une-erreur), [versions](#garder-une-version), [tests](#écrire-un-test)
- [Le Dial simulé](#le-dial-simulé) : [plusieurs Dials](#plusieurs-dials), [logiciel du PC](#relier-un-logiciel-du-pc)
- [Vraie carte](#vraie-carte)
- [Explorer en 3D](#explorer-en-3d)
- [Réviser](#réviser)
- [Raccourcis clavier](#raccourcis-clavier)
- [En cas de problème](#en-cas-de-problème)
- [Mots à connaître](#mots-à-connaître)

## Premiers pas

1. Lance `Dial3D-installation.exe`. Il faut Windows 10 ou 11 en 64 bits, sans droits administrateur.
2. Windows peut afficher « Éditeur inconnu », car l'installateur n'est pas signé. Clique sur « Informations complémentaires », puis « Exécuter quand même ».
3. Ouvre Dial 3D, puis clique sur **Lancer**. Le programme démarre sur le Dial de droite.

Le bandeau du haut donne les quatre espaces : **Programmer**, **Explorer en 3D**, **Réviser** et **Guide**, cette notice, lisible sans internet. À droite, le bouton change entre thème clair et thème sombre.

## Programmer

![L'espace Programmer, avec ses éléments numérotés](docs/images/programmer.png)

| N° | Élément | À quoi il sert |
|---|---|---|
| 1 | **Fichiers** | Montre ou cache la liste des fichiers. |
| 2 | **Projet ouvert** | Passe d'un projet à l'autre. « Cours » contient les deux exercices et les essais des cours, « Mes projets » contient les tiens. |
| 3 | **Nouveau projet** | Crée un projet. |
| 4 | **Projet** | Menu : Versions, Ajouter un programme dans l'autre langage, Importer, Exporter en .zip, Renommer, Supprimer. |
| 5 | **État** | Indique si ton travail est enregistré. L'enregistrement est automatique. |
| 6 | **Lancer mes tests** | Joue les tests du projet. Dans un exercice, le bouton s'appelle « Vérifier l'exercice ». |
| 7 | **Arrêter** | Arrête le programme. |
| 8 | **Lancer** | Compile si besoin, puis démarre le programme. |
| 9 | **Liste des fichiers** | Clique pour ouvrir. « Ajouter » crée un fichier. « ⋯ » renomme ou supprime. Un « ! » rouge signale une erreur. |
| 10 | **Onglets** | Les fichiers ouverts. La croix ferme l'onglet, pas le fichier. |
| 11 | **Éditeur** | L'endroit où tu écris. |
| 12 | **Messages** | Ce que ton programme écrit avec `print` ou `Serial.println`. La ligne du bas lui envoie un message. |
| 13 | **Problèmes** | Les erreurs, expliquées en français. |
| 14 | **Tests** ou **Exercice** | L'énoncé et le résultat de chaque essai. |
| 15 | **Situation** | Dit ce qui se passe : programme en marche, arrêté, compilation. |
| 16 | **Dial simulé** | Voir [plus bas](#le-dial-simulé). |

### Créer un projet

![La fenêtre Nouveau projet](docs/images/nouveau-projet.png)

- **Nom :** lettres, chiffres, espaces, `_` et `-`, 40 caractères au plus.
- **Langage :** MicroPython, C / C++ avec les librairies Arduino et M5Stack, ou [les deux](#mélanger-les-langages).
- **Usage :** en « Cours », une erreur est expliquée sans correction automatique, pour que tu la trouves. En « Personnel ou entreprise », l'éditeur propose aussi des corrections quand il en connaît une.
- **Partir de :** un projet vide, un projet complet avec un test, la bague, ou les capteurs. Pour débuter, prends « Projet complet ».

**Organisation d'un projet**

| MicroPython | C / C++ | Contenu |
|---|---|---|
| `main.py` | `src/main.cpp` | Le programme qui démarre |
| Autres `.py` | `src/`, `include/` | Tes modules et leurs en-têtes `.h` |
| `lib/` | `lib/` | Les librairies ajoutées |
| `tests/` | `tests/` | Tes tests |

Un projet C++ est un projet PlatformIO ordinaire : il s'ouvre aussi dans VS Code.

**Importer :** choisis un `.zip` ou des fichiers `.py`, `.c`, `.cpp`, `.h`, `.ino`. Un croquis Arduino devient un projet complet. Les images et autres fichiers qui ne sont pas du texte sont laissés de côté, et la liste t'est donnée. Si le `.zip` contient aussi autre chose, comme un logiciel pour PC, seul le dossier de `platformio.ini` est importé.

**Supprimer :** le projet va dans le dossier `corbeille`. Tu peux l'y reprendre.

**Où sont mes projets ?** Dans `Documents\Dial 3D\projets`. Une mise à jour ou une désinstallation ne les supprime pas.

### Mélanger les langages

![Un projet à deux langages, avec le même test réussi en C++ et en MicroPython](docs/images/deux-langages.png)

Un projet peut contenir un programme MicroPython et un programme C / C++. Choisis « MicroPython et C / C++ » en le créant, ou utilise **Projet**, puis « Ajouter un programme C / C++ » (ou MicroPython) dans un projet existant.

- **Programme à lancer**, au-dessus des fichiers, montre celui que « Lancer » va démarrer. Il suit le fichier que tu regardes.
- L'aide pendant la frappe marche pour les deux langages en même temps.
- « Lancer mes tests » joue chaque test sur les deux programmes. Tu vois ainsi s'ils se comportent pareil.
- Un test qui ne concerne qu'un programme l'indique avec `"langage": "python"` ou `"langage": "cpp"`.
- Le C et le C++ se mélangent aussi dans un même programme.

Les deux programmes ne tournent pas en même temps, et l'un ne peut pas appeler l'autre : le Dial n'a qu'un firmware à la fois. C'est utile pour comparer, pour apprendre, ou pour passer un projet d'un langage à l'autre.

### Écrire

- **Complétion :** commence un nom, ou tape un point. L'éditeur propose les fonctions que le simulateur connaît.
- **Documentation :** laisse la souris sur un nom.
- **Définition :** F12, ou Ctrl + clic, montre où une fonction est écrite.
- **Erreur :** un trait rouge souligne le problème pendant que tu écris.

### Comprendre une erreur

![Une erreur soulignée et expliquée](docs/images/erreur.png)

Lis l'onglet **Problèmes** dans l'ordre : la première erreur cause souvent les autres. Chacune donne le fichier et la ligne, une explication en français, puis le message d'origine. Clique dessus pour y aller.

Dans cet exemple, l'erreur est annoncée ligne 5, mais le point-virgule manque à la fin de la ligne 4. Le compilateur ne voit le problème qu'en lisant la suite.

### Garder une version

![La comparaison de deux versions](docs/images/versions.png)

**Projet**, puis **Versions**. « Garder une version » photographie tout le projet. Fais-le dès que ton programme marche. Ensuite :

- choisis une version à gauche, puis un fichier : tu vois la version gardée à gauche et l'état présent à droite ;
- « Revenir à cette version » remet les fichiers comme avant. Ton état présent est d'abord gardé, donc rien ne se perd.

### Écrire un test

Un test est un fichier `.json` dans `tests/`. Il décrit des gestes et ce que le Dial doit montrer. « Lancer mes tests » les joue à ta place.

```json
{
  "nom": "Compteur",
  "alimentation": { "usb": true, "batterie": false },
  "essais": [
    { "action": "attendre", "ms": 300, "texte": "0", "but": "Le compteur démarre à 0" },
    { "action": "tourner", "crans": 5, "texte": "5", "but": "5 crans à droite ajoutent 5" },
    { "action": "appuyer", "ms": 100, "texte": "0", "but": "Le bouton remet à zéro" }
  ]
}
```

| Geste (`action`) | Ce qu'il faut ajouter |
|---|---|
| `attendre` | `ms` : durée en millisecondes |
| `tourner` | `crans` : positif à droite, négatif à gauche |
| `appuyer` | `ms` : durée de l'appui |
| `toucher` | `x` et `y` : de 0 à 239. `ms` : durée, pour un appui long |
| `envoyer` | `message` : une ligne envoyée au programme (C / C++) |
| `alimenter` | `usb` et `batterie` : `true` ou `false` |
| `capteurs` | `valeurs` : par exemple `{ "env": 1, "temperature": 2500 }` pour 25 °C |

| Résultat attendu | Sens |
|---|---|
| `texte` | Le dernier texte écrit à l'écran |
| `son` | `true` si un bip est attendu |
| `allume` | `true` si le Dial doit être allumé |

`but` est la phrase affichée dans le résultat. `langage`, à côté de `nom`, est facultatif : voir [Mélanger les langages](#mélanger-les-langages).

## Le Dial simulé

<img src="docs/images/appareil.png" alt="La colonne du Dial simulé, avec ses éléments numérotés" width="340">

| N° | Élément | À quoi il sert |
|---|---|---|
| 1 | **Bague et écran** | Tourne la bague à la souris. Clique sur l'écran pour le toucher. |
| 2 | **Alimentation** | Dit si le Dial est allumé, et si HOLD le garde allumé. |
| 3, 4 | **Cran à gauche, Cran à droite** | Tourne la bague d'un seul cran. |
| 5 | **Maintenir WAKE** | Le bouton du Dial. Il reste appuyé tant que tu le tiens. Il sert aussi à allumer le Dial sur batterie. |
| 6 | **RST** | Redémarre le Dial. |
| 7 | **Ajouter un Dial** | En C / C++. Voir [Plusieurs Dials](#plusieurs-dials). |
| 8 | **Câble USB** | Branche ou débranche le câble. |
| 9 | **Batterie** | Branche ou débranche la batterie. |
| 10 | **Carte RFID** | Pose une carte ou un badge sur l'écran. Le numéro est entre parenthèses. |
| 11 | **Port A : ENV III** | Branche le module température, humidité et pression. |
| 12 | **Curseurs ENV III** | Règle ce que le module mesure. |
| 13 | **Port B** | Branche un module Angle, Light ou PIR (mouvement). |
| 14 | **Curseur du port B** | Règle la tension du module. Pour Light, plus il fait sombre, plus elle monte. |
| 15 | **Relier un logiciel du PC** | En C / C++. Voir [Relier un logiciel du PC](#relier-un-logiciel-du-pc). |
| 16 | **Essayer sur un vrai Dial** | Voir [Vraie carte](#vraie-carte). |
| 17 | **Son** | Coupe ou remet le buzzer. |
| 18 | **Effacer la mémoire NVS** | Vide ce que ton programme garde même éteint. |

**À essayer :** débranche l'USB, branche la batterie, puis maintiens WAKE. Si ton programme met HOLD à 1, le Dial reste allumé quand tu relâches. Sinon il s'éteint, comme le vrai.

Les textes de l'écran ont le dessin et la taille des vraies polices de M5Stack. Un texte coupé ici sera donc coupé sur la carte. Ces polices n'ont pas les accents.

### Plusieurs Dials

<img src="docs/images/plusieurs-dials.png" alt="Deux Dials simulés qui affichent la même valeur" width="340">

« Ajouter un Dial » en démarre un autre, avec le même programme : quatre au plus. Ils se parlent par **ESP-NOW**, la radio directe entre cartes ESP32. Rien ne sort de ton PC.

- Clique sur un petit Dial pour le voir en grand. Les gestes, l'alimentation, les capteurs et les messages sont alors les siens.
- Chacun a sa mémoire NVS et son adresse. Débranche son câble USB pour vérifier que les autres continuent sans lui.
- « Retirer le Dial » enlève celui qui est affiché en grand.

Les messages arrivent toujours si les Dials sont allumés et sur le même canal. Dans la réalité, la radio peut en perdre.

### Relier un logiciel du PC

Si ton projet a aussi un logiciel pour PC, il peut parler au Dial simulé comme par le câble USB. Lance ton programme, puis active « Relier un logiciel du PC ». Il y a deux façons de faire :

- **Ton logiciel lance un programme et lui parle** par l'entrée et la sortie standard : clique sur « Copier le chemin » et donne-lui ce chemin.
- **Ton logiciel est en Python avec pyserial :** clique sur « Copier l'adresse », puis écris `serial.serial_for_url("socket://127.0.0.1:7777")`. Avec la vraie carte, la même fonction accepte `"COM5"`.

Le logiciel parle au Dial affiché en grand. Un seul logiciel est relié à la fois, et seulement depuis ce PC.

### La veille profonde

En C / C++, `esp_deep_sleep_start()` endort le Dial. Son état devient « En veille profonde ». Il se réveille comme ton programme l'a prévu : écran touché (broche 14), autre broche de 0 à 21, ou durée. Il repart alors de `setup()`, et seule la mémoire NVS a gardé ses valeurs. Sur batterie, HOLD doit être maintenu pendant la veille, sinon le Dial s'éteint.

### Ce qui n'est pas simulé

Réseau Wi-Fi, Bluetooth, images PNG ou JPG, interruptions, tâches FreeRTOS, LVGL, contenu des cartes RFID. ESP-NOW, la veille et la liaison avec un logiciel du PC n'existent qu'en C / C++. Une fonction absente donne une erreur, jamais un faux résultat. Le simulateur ne prouve pas non plus la vitesse réelle, la mémoire disponible ni les tensions.

## Vraie carte

> Cette partie n'a pas encore été essayée sur un vrai Dial. Garde une copie de ce que contient ta carte avant de commencer.

![La fenêtre Vraie carte](docs/images/vraie-carte.png)

Branche le Dial avec un câble USB-C qui transporte les données.

| N° | Élément | À quoi il sert |
|---|---|---|
| 1 | **Port USB** | Un Dial est reconnu et choisi tout seul. Un autre port peut être un casque ou une souris : la page te demande avant de l'utiliser. |
| 2 | **Compiler sans envoyer** | En C / C++. Le vrai compilateur dit si le programme tient dans la mémoire. Marche sans carte. |
| 3 | **Compiler et envoyer** | En MicroPython, le bouton s'appelle « Lancer sur la carte ». |
| 4 | **Arrêter** | Arrête l'envoi ou le programme en cours. |
| 5 | **Situation** | Ce qui se passe. |
| 6 | **Messages** | Ce que répond la carte ou le compilateur. |

**MicroPython :** la carte doit avoir le firmware UIFlow2, à installer avec M5Burner, l'outil de M5Stack. Ton projet est copié dans un dossier à part, `dial3d`. Le programme déjà sur la carte n'est pas remplacé.

**C / C++ :** la première fois, « Télécharger les outils » récupère le compilateur gratuit d'Espressif : environ 400 Mo, puis 1,3 Go sur le disque. C'est le seul moment où internet est nécessaire. La première compilation dure 3 à 5 minutes. **Envoyer remplace le programme de la carte, y compris UIFlow2.**

## Explorer en 3D

![L'espace Explorer en 3D, avec ses éléments numérotés](docs/images/explorer.png)

| N° | Élément | À quoi il sert |
|---|---|---|
| 1 | **Vue 3D** | Clique sur une pièce pour la choisir, tire-la pour la sortir du lot. Tire le fond pour tourner. Clic droit pour déplacer la vue. Molette pour zoomer. |
| 2 | **Vue éclatée** | Écarte toutes les pièces, ou les rassemble. |
| 3 | **Curseur** | Règle l'écart entre les pièces. |
| 4 | **Recentrer** | Remet la vue de départ. |
| 5 | **Fiche de la pièce** | Son rôle, et les boutons ci-dessous. |
| 6 | **Démontage** | « Étape suivante » retire les pièces dans l'ordre conseillé. « Étape précédente » revient en arrière. « Tout remonter » recommence. |
| 7 | **Cours acquis** | Un cours est acquis quand ses quatre questions sont justes. |
| 8 | **Copier mon bilan** | Copie un texte sur tes résultats, à coller dans un message pour ton encadreur. |
| 9 | **Liste des pièces** | Le numéro est le rang dans le démontage. Une pièce en retrait est fixée sur celle du dessus. |

**Les boutons d'une fiche**

- **En savoir plus** ouvre le cours de la pièce.
- **Voir seule** la montre sans le reste. « La situer dans le Dial » la remet à sa place, pour voir où elle va.
- **Retirer** la démonte. Si une autre pièce la bloque, son nom est affiché.
- **Sortir du lot** l'éloigne sans compter comme un démontage. « Remettre à sa place » la range.

![La vue éclatée](docs/images/eclatee.png)

### Suivre un cours

![Le cours de l'encodeur](docs/images/cours.png)

Les 15 cours ont le même ordre : documents à lire, définitions, explication, schéma, exemple, trois points à retenir, questions, puis le code à la fin. Les parties repliées vont plus loin.

- **Question d'oral :** réponds à voix haute avant de regarder.
- **Quatre questions :** seule la première réponse compte.
- **Essayer :** ouvre le code du cours dans un nouveau projet. Tu peux le modifier sans risque.
- **Copier le lien :** l'application n'ouvre pas internet. Colle le lien dans ton navigateur.

## Réviser

![L'espace Réviser](docs/images/reviser.png)

- **Révision du jour :** les questions d'un cours acquis reviennent après 20 heures, 3 jours, puis 7 jours. Une erreur ramène la question au début. Après les trois révisions, le cours est maîtrisé.
- **Examen blanc :** 20 questions sur tous les cours. La correction arrive à la fin. Il faut 18 bonnes réponses.
- **Mes cours :** où tu en es pour chacun. Clique pour l'ouvrir.

## Raccourcis clavier

| Touches | Effet |
|---|---|
| Ctrl + Entrée | Lancer le programme |
| Ctrl + S | Enregistrer tout de suite |
| Ctrl + F | Chercher dans le fichier |
| Ctrl + H | Chercher et remplacer |
| Ctrl + Espace | Proposer des fonctions |
| F12 | Aller à la définition |
| F1 | Toutes les commandes de l'éditeur |
| Échap, puis Tab | Sortir de l'éditeur |
| Flèches, + et - | Tourner et zoomer la vue 3D, quand elle est choisie |

## En cas de problème

| Ce que tu vois | Quoi faire |
|---|---|
| Le Dial reste éteint | Branche le câble USB dans la colonne de droite. |
| « no module named » ou une fonction inconnue | Elle n'est peut-être pas simulée. Ouvre « Ce que ton programme peut utiliser », en bas à droite. |
| « Ce programme est en C++ » | Un fichier `.py` contient du C++. Accepte d'en faire un projet C / C++. |
| Rien ne s'affiche et le programme tourne | Une boucle sans fin bloque peut-être. Vérifie que `M5Dial.update()` ou `M5.update()` est appelé dans la boucle. |
| Le test dit « affiché 0, attendu 5 » | Le simulateur montre ce que ton programme a fait. Refais le même geste à la main pour comprendre. |
| Aucun Dial trouvé | Change de câble : certains ne font que charger. Sinon, maintiens G0, appuie sur RST, puis relâche G0. |
| « Cette carte n'a pas le module demandé » | Installe UIFlow2 sur la carte avec M5Burner. |

## Mots à connaître

| Mot | Sens |
|---|---|
| **Compiler** | Traduire un programme C ou C++ pour la machine, avant de le lancer. |
| **Firmware** | Le programme installé dans la carte. |
| **MicroPython** | Une version de Python pour les petites cartes. |
| **UIFlow2** | Le firmware de M5Stack qui contient MicroPython. |
| **Port série** | La liaison par laquelle la carte et l'ordinateur échangent du texte. |
| **ESP-NOW** | Une radio directe entre cartes ESP32, sans box ni internet. |
| **HOLD** | Le signal qui garde le Dial allumé sur batterie. |
| **NVS** | Une petite mémoire qui garde ses valeurs quand le Dial est éteint. |
| **RFID** | La lecture sans contact du numéro d'une carte ou d'un badge. |
