# Dial 3D

M5Stack Dial v1.1 simulé, pour apprendre à le programmer et à le démonter sans en posséder un. Tout fonctionne sur l'ordinateur, sans internet et sans IA.

**[Guide d'utilisation](GUIDE.md)** : chaque élément de l'écran, avec des images.

![Dial 3D, espace Programmer](docs/images/erreur.png)

## Installer sur Windows

Télécharge `Dial3D-installation.exe` dans les [versions publiées](https://github.com/Epirhos/Dial-3D/releases), puis lance-le. Windows 10 ou 11 en 64 bits, sans droits administrateur. Rien d'autre à installer.

- Les programmes de l'étudiant sont dans `Documents\Dial 3D`. Une mise à jour ou une désinstallation ne les supprime pas.
- L'installateur n'est pas signé : Windows affiche « Éditeur inconnu ». Une signature est payante.
- Déploiement dans une salle : `Dial3D-installation.exe /VERYSILENT /ALLUSERS` (avec droits administrateur).

## Utiliser

Le détail est dans le [guide](GUIDE.md).

**Programmer :** choisis un projet ou crée le tien, écris, puis « Lancer » (Ctrl + Entrée). Fais tourner la bague à la souris. Le panneau de droite règle l'alimentation et les capteurs. « Vérifier l'exercice » joue `firmware/tests/jalon-1.json` et `batterie.json`.

**Explorer en 3D :** clique sur une pièce pour lire sa fiche, puis démonte le Dial étape par étape ou librement. Tire une pièce avec la souris pour la sortir du lot, tire le fond pour tourner ; au doigt, touche d'abord la pièce. « Vue éclatée » écarte tout. « Voir seule » détache une pièce du reste. « En savoir plus » ouvre son cours : explication, code à essayer, question d'oral et quatre questions. « Copier mon bilan » donne un texte à envoyer à l'encadreur.

Le programme s'enregistre tout seul et peut aussi être modifié dans VS Code.

## Projets

Un projet est un dossier de fichiers, en MicroPython, en C et C++, ou avec les deux. Il y a deux usages : « Cours », où l'éditeur explique une erreur sans donner la correction, et « Personnel ou entreprise », où il propose aussi des corrections.

- **Écrire :** onglets, recherche, complétion des fonctions du Dial, erreurs soulignées et expliquées en français, documentation au survol, F12 pour aller à la définition.
- **Projet :** renommer, exporter ou importer un `.zip`, garder une version, comparer, revenir en arrière. Un `.ino` importé devient un projet complet.
- **Tests :** un fichier `tests/*.json` décrit des gestes et des résultats attendus. « Lancer mes tests » les joue. Pars du modèle « Projet complet ».
- **Où :** `firmware/projets/` (dans l'application : `Documents\Dial 3D\projets`). Un projet supprimé va dans `corbeille`. Un projet C++ est un projet PlatformIO ordinaire ; ses librairies vont dans `lib/`.
- **Limites :** pas de débogage pas à pas, de terminal, d'extensions ni de Git intégré.

## Vraie carte

« Essayer sur un vrai Dial », dans la colonne de droite. **Jamais essayé sur un vrai Dial à ce jour.**

- **MicroPython :** le projet est copié dans le dossier `dial3d` de la carte, puis lancé. Il faut le firmware UIFlow2. Rien à télécharger.
- **C et C++ :** il faut télécharger une fois les outils d'Espressif (environ 400 Mo, 1,3 Go sur le disque). Ensuite tout se fait sans internet. L'envoi remplace le programme de la carte, y compris UIFlow2.
- « Compiler sans envoyer » marche sans carte : le vrai compilateur donne la mémoire utilisée.

## Développer

```
python serve.py        puis ouvrir http://127.0.0.1:8000
npm test               Node.js 22 ou plus récent, sans paquet
```

À télécharger une seule fois, avec internet :

| Dossier | Contenu |
|---|---|
| `tools/ziglang/` | `python -m pip install --target tools ziglang==0.15.2` |
| `tools/clangd/` | `clangd.exe` et sa licence, archive Windows de clangd 23.1.0 (github.com/clangd/clangd) |
| `tools/arduino-cli/` | arduino-cli 1.6.1, archive Windows 64 bits (github.com/arduino/arduino-cli) |
| `tools/serial/` | `python -m pip install --target tools/serial pyserial`, pour `serve.py` seulement |

**Fabriquer l'installateur :** `python desktop/package.py`. Il faut en plus, téléchargés depuis nuget.org :

| Dossier | Contenu |
|---|---|
| `tools/webview2/` | Les deux DLL `net462` (Core, WinForms), `WebView2Loader.dll` x64 et `LICENSE.txt` du paquet Microsoft.Web.WebView2 |
| `tools/inno/` | Le dossier `tools` du paquet Tools.InnoSetup |

**Tester un logiciel PC :** « Relier un logiciel du PC » dans la page (voir [GUIDE.md](GUIDE.md#relier-un-logiciel-du-pc)). Sans la page, pour des tests automatiques : `node bench/serial_bridge.js`.

**Simulé :** écran, bague, WAKE, RST, tactile, buzzer, port série (réception en C++ seulement), mémoire NVS, HOLD, USB et batterie. En C++ aussi : ESP-NOW entre quatre Dials au plus, veille profonde, files de FreeRTOS. Les polices sont celles de M5GFX.

| Capteur | Où | C++ | MicroPython |
|---|---|---|---|
| Lecteur RFID : numéro de carte | interne | `M5Dial.Rfid` | `hardware.RFID` |
| Horloge | interne | `M5Dial.Rtc` | `hardware.RTC` |
| ENV III : température, humidité, pression | port A | `M5UnitENV.h` | `unit.ENVUnit` |
| Angle, Light, PIR | port B, G1 | `analogRead`, `digitalRead` | `unit.AngleUnit`, `LightUnit`, `PIRUnit` |

**Non simulé :** vitesse réelle, mémoire disponible, réseau Wi-Fi, pertes de la radio, contenu des cartes RFID, réveil par l'horloge, bruit des mesures, tensions, images, autres modules. Une fonction absente donne une erreur, jamais un faux succès.

## Architecture

| Fichier | Rôle |
|---|---|
| `data/parts_data.json` | Source de vérité : pièces, rôles, ordre, dépendances, vecteurs d'éclatement |
| `data/lessons.json` | Les 15 cours : textes, programmes, questions |
| `src/lessons_ui.js` | Affichage d'un cours, questions et bilan |
| `src/diagram.js` | Schéma commenté d'un cours, dessiné depuis les données |
| `src/project_files.js`, `bench/projects.py` | Projets : noms, fichiers, versions, import, corbeille |
| `src/language_help.js`, `bench/clangd.py` | Aide pendant la frappe : Pyright pour Python, clangd pour C et C++ |
| `src/error_hints.js` | Traduit les erreurs en explications |
| `src/monaco.js`, `src/versions_ui.js` | Chargement de l'éditeur, fenêtre des versions |
| `src/zip.js`, `src/api.js` | Fichiers `.zip`, appels au serveur local |
| `src/board_ui.js`, `src/micropython_repl.js` | Fenêtre « Vraie carte », envoi d'un projet MicroPython |
| `bench/board.py`, `bench/mailbox.py`, `bench/board/` | Ports série, compilation et envoi C++, catalogue réduit d'Espressif |
| `src/progress.js` | Révisions espacées et examen blanc, sans accès à la page |
| `src/review_ui.js`, `src/question_ui.js` | Espace « Réviser » et affichage d'une question |
| `src/main.js` | Lit les données et relie les modules |
| `src/scene.js` | Rendu, caméra, éclairage, chargement du modèle |
| `src/fallback_model.js` | Modèle dessiné par le programme, tant qu'il n'y a pas de `.glb` |
| `src/shell.js` | Navigation, thème, boîte de question |
| `src/ui.js`, `src/assembly_logic.js` | Espace « Explorer en 3D », règles de démontage |
| `src/bench_ui.js`, `src/code_editor.js` | Espace « Programmer », projets et onglets |
| `src/dial_control.js`, `src/dial_screen.js`, `src/sensors_ui.js` | Bague, écran et capteurs du Dial vu de face |
| `firmware/` | Ton programme et ses essais, au format PlatformIO |
| `src/dials.js` | Plusieurs Dials simulés, et la radio entre eux |
| `src/pc_link_ui.js`, `bench/pc_link.py`, `bench/serial_pipe.py` | Liaison entre le Dial simulé et un logiciel du PC |
| `bench/include/` | Fausses librairies M5Dial, Arduino et Espressif pour le banc |
| `bench/text.js`, `bench/fonts.js`, `bench/make_fonts.py` | Texte de l'écran : règles et polices de M5GFX, et leur conversion |
| `bench/runtime.js` | Dial simulé : temps, broches, gestes, alimentation |
| `bench/micropython/`, `bench/python_runtime.js` | Modules UIFlow2 simulés et exécution MicroPython |
| `bench/sensors.js` | Liste des capteurs et leurs valeurs de départ |
| `bench/shared_input.js` | Gestes transmis à un programme MicroPython en marche |
| `bench/templates/` | Exemples proposés ; celui de la bague en MicroPython vient de M5Stack (licence MIT) |
| `bench/worker.js`, `bench/serial_bridge.js` | Exécution dans la page, port série pour un logiciel PC |
| `bench/build.py` | Compilation du firmware en WebAssembly |
| `serve.py` | Serveur local de développement |
| `desktop/` | Application Windows, installateur, `LICENCES.txt`. `Projects.cs`, `Clangd.cs`, `Board.cs`, `PcLink.cs`, `Mailbox.cs` et `pipe/SerialPipe.cs` font le même travail que leurs équivalents de `bench/` |
| `vendor/` | Three.js r188, Monaco 0.58.0, Pyright 1.40.2, MicroPython 1.29 : copies locales, licences MIT |
| `tests/` | Tests sans dépendance |
| `GUIDE.md`, `docs/images/` | Guide d'utilisation et ses captures, affichés aussi dans l'application |
| `src/guide_text.js`, `src/guide_ui.js` | Lecture et affichage du guide |

## Une pièce dans `parts_data.json`

| Champ | Sens |
|---|---|
| `mesh` | Nom du nœud dans le modèle 3D |
| `step` | Rang dans le démontage conseillé, `null` pour une pièce solidaire |
| `depends_on` | Pièces à retirer avant celle-ci |
| `lesson`, `detail` | Cours lié à la pièce, et ce qui lui est propre |
| `seen_from` | Côté montré quand elle est vue seule : `front` ou `back` |
| `attached_to` | Pièce qui la porte, si elle ne se démonte pas à la main |
| `explode` | Déplacement en vue éclatée, en millimètres |

## Utiliser un fichier `.glb`

1. Exporte le modèle en millimètres, l'axe Y vers la façade, avec un nœud par pièce nommé comme le champ `mesh`.
2. Place une pièce solidaire sous le nœud de la pièce qui la porte. Nomme `ecran_image` la surface de l'écran.
3. Copie le fichier dans `assets/` et indique `"model": "assets/m5dial.glb"` dans `parts_data.json`.

La page signale les pièces absentes. Si le fichier est illisible, le modèle dessiné par le programme prend le relais.

## Avancement

- [x] Jalon A : socle hors ligne et visualisation
- [x] Jalon B : vue éclatée continue
- [x] Banc d'essai en C++ et en MicroPython, éditeur intégré
- [x] Jalon C : clic et fiches techniques
- [x] Jalon D : montage et démontage guidés et libres
- [x] Capteurs, nouvelle interface, installateur Windows
- [x] Cours et vue seule de chaque pièce
- [x] Programmes personnels, révisions espacées et examen blanc
- [x] Éditeur de projets : plusieurs fichiers, aide à la frappe, versions, tests, vraie carte (à essayer sur un Dial)
- [ ] Ensuite : mode Trouver, remontage sans erreur, projet, comité de suivi

## Fidélité

L'extérieur suit le plan coté de M5Stack. La position des petites puces est approximative. L'ordre de démontage vient d'un utilisateur de la première version du Dial, et les dépendances en sont déduites : à vérifier sur une v1.1.

## Licence

Dial 3D est sous [licence MIT](LICENSE) : l'utiliser, le modifier et le partager est gratuit, y compris en entreprise, à condition de garder la mention de l'auteur. Les composants d'autres auteurs gardent leur propre licence, listée dans [desktop/LICENCES.txt](desktop/LICENCES.txt).
