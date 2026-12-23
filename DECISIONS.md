# Décisions techniques

Chaque entrée donne le choix, sa raison et l'alternative écartée.

## Jalon A

**1. Three.js r188 copié dans `vendor/`.** Le projet marche sans internet et la version ne change pas toute seule. Écarté : CDN, et installation npm obligatoire. Coût : environ 2,3 Mo, lus depuis le disque.

**2. Modules ES natifs et `importmap`, sans compilation.** Le code exécuté est le code écrit, donc il s'explique ligne par ligne. Écarté : Vite ou webpack, une couche de plus à justifier.

**3. `serve.py` plutôt que `python -m http.server` seul.** C'est le même serveur, limité à cet ordinateur, avec le bon type pour les fichiers `.js` et sans cache. Sur certains Windows, le registre déclare les `.js` comme du texte et le navigateur bloque alors les modules.

**4. `step` et `depends_on` sont séparés.** `depends_on` dit ce qui est possible, `step` ce qui est conseillé. Plusieurs ordres sont justes : l'écrou et la façade sont indépendants. Un test vérifie que les deux ne se contredisent pas.

**5. Une pièce solidaire est un nœud enfant.** L'encodeur, soudé, suit la carte sans code particulier. Écarté : recalculer la position de chaque composant à chaque mouvement.

**6. Le chemin du `.glb` est dans les données.** Tant que `model` vaut `null`, aucun fichier n'est demandé. Écarté : essayer de charger un fichier absent, ce qui produit une erreur à chaque lancement.

**7. Rendu à la demande.** Une image est calculée seulement si la vue change. Au repos, la carte graphique ne travaille pas. Écarté : 60 images par seconde en continu.

**8. Reflets de studio précalculés, sans ombres.** Le métal reste lisible pour un coût fixe au démarrage. Écarté : les ombres temps réel, qui redessinent la scène pour chaque lampe.

**9. Politique de sécurité (CSP) dans `index.html`.** Le navigateur refuse toute ressource extérieure : le hors ligne est imposé, pas seulement promis.

## Jalon B

**10. Position = origine + vecteur × curseur.** Le calcul part toujours de la position d'origine, donc aucune erreur ne s'accumule. Écarté : ajouter un petit déplacement à chaque mouvement du curseur.

**11. La caméra recule dans la même proportion que le modèle grandit.** L'angle choisi est conservé et rien ne sort du cadre.

## Banc d'essai

**12. Compiler le vrai `main.cpp` contre une fausse librairie M5Dial.** Le même fichier sert au banc et à la carte. Écarté : réécrire le programme en JavaScript, ce qui testerait un autre code. Écarté aussi : émuler l'ESP32-S3 avec QEMU, qui ne simule ni l'écran ni la bague du Dial.

**13. WebAssembly, compilé par Zig.** Un seul outil gratuit, sans droits administrateur. Le programme est isolé : il n'accède ni aux fichiers ni au réseau. Écarté : un programme Windows natif, à relier à la page par un serveur.

**14. Temps simulé.** `delay()` avance une horloge virtuelle. Les essais sont rapides et donnent toujours le même résultat. Limite : la vitesse réelle de la puce n'est pas mesurée.

**15. Exécution dans un Worker, avec surveillance.** Sans nouvelle pendant trois secondes, le programme est arrêté et un message l'explique. La page reste utilisable.

**16. Fonction inconnue = erreur de compilation.** Un oubli du banc est visible tout de suite. Écarté : l'ignorer en silence, ce qui ferait croire que le code marche.

## Deux langages, sans carte

**17. MicroPython : l'interpréteur officiel, compilé en WebAssembly.** L'étudiant a le vrai langage et ses vrais messages d'erreur, sans rien installer. Seuls les modules du Dial sont simulés. Écarté : Pyodide, qui est du Python de PC et beaucoup plus lourd.

**18. Les modules suivent UIFlow2, le firmware MicroPython de M5Stack.** L'exemple officiel de la bague sert de test : il doit tourner sans modification. Écarté : inventer des noms plus simples, inutilisables ensuite sur la carte.

**19. Le programme MicroPython fait avancer le temps.** Il contient sa propre boucle et ne rend jamais la main. Les gestes passent donc par une mémoire partagée, lue à chaque `M5.update()` ou `sleep`.

**20. HOLD est mis à 1 par `begin()`.** Vérifié dans le code de M5Unified. La première version du banc l'exigeait dans le programme : c'était une erreur.

**21. Éditeur simple, sans dépendance.** Numéros de ligne, indentation, saut à l'erreur. Écarté pour l'instant : la coloration du code, qui demande une grosse librairie.

**22. Jamais d'écrasement silencieux.** Si le fichier a changé ailleurs, la page demande quelle version garder.

## Interface, capteurs et installation

**23. Deux espaces : Programmer et Explorer en 3D.** Un seul écran montrait deux fois le Dial et entassait les commandes. Retour à l'origine du changement : l'utilisateur n'aimait pas l'interface. Aucun étudiant ni encadreur ne l'a encore essayée.

**24. Couleurs neutres, orange réservé à l'appareil.** Le regard va au Dial. Vert : lancer. Bleu : sélection. Rouge : blocage ou erreur, toujours avec un texte. Thèmes clair et sombre.

**25. La bague se tourne à la souris.** Le geste ressemble au vrai. Les boutons « cran » restent pour le clavier.

**26. Enregistrement automatique.** Un débutant ne perd pas son travail. La question ne revient que si le fichier a changé ailleurs.

**27. Un capteur absent se comporte comme un capteur absent.** `begin()` renvoie faux en C++, MicroPython lève `OSError`. Écarté : renvoyer une valeur par défaut.

**28. Application en .NET Framework et WebView2.** Tous deux sont fournis avec Windows 11 : le programme pèse quelques dizaines de Ko. Écarté : Electron, plus de 100 Mo. Écarté : embarquer Python.

**29. Le compilateur est dans l'installateur.** Le C++ marche donc hors ligne dès l'installation. Les fichiers destinés aux autres systèmes sont retirés.

**30. Deux serveurs, un seul comportement.** `serve.py` sert au développement, `Dial3D.cs` à l'application. Les options de compilation sont partagées dans `bench/compiler_flags.txt`.

## Cours

**31. Un cours par sujet, une explication par pièce.** Trente cours répéteraient les mêmes idées. Le lecteur RFID et son antenne partagent un cours, mais chacun a son propre texte.

**32. L'essentiel visible, le reste replié.** L'étudiant choisit d'aller plus loin. Les questions restent visibles à la fin.

**33. Chaque programme de cours est exécuté par les tests,** en C++ et en MicroPython, et son résultat est vérifié.

**34. La première réponse compte.** Corriger après avoir vu la solution ne prouve rien. Un cours est acquis à 4 sur 4.

**35. Les faits viennent des cours de la version 2,** avec leurs sources. Corrigés : `begin()` met HOLD à 1, et les librairies M5Stack comptent les crans par interruption.

**36. Déplacer n'est pas démonter.** Une pièce se tire librement, même une puce soudée, et cela ne compte pas dans la progression. La fiche rappelle ce qu'il faudrait faire sur le vrai Dial.

**37. L'ordre d'un cours est fixe :** ressources, définitions, description et analogie, schéma commenté, exemple, trois points à retenir, questions, puis le code en dernier. Les tests vérifient qu'aucun bloc ne manque.

**38. Un mot technique est redéfini dans chaque cours qui l'utilise.** L'étudiant n'a jamais à revenir en arrière. Un test le vérifie.

**39. Les liens se copient, ils ne s'ouvrent pas.** L'application reste hors ligne. Adresses vérifiées le 22 décembre 2026.

## Programmes personnels et révisions

**40. L'éditeur sert à tout programme, pas seulement à l'exercice.** Chaque programme a son fichier. Un exemple ou un code de cours s'ouvre dans un nouveau programme : l'ancien ne peut pas être perdu.

**41. La page donne un nom, jamais un chemin.** Les deux serveurs refusent les points, les barres et les noms réservés par Windows.

**42. L'exercice ne juge que lui-même.** « Vérifier l'exercice » disparaît pour un programme personnel. L'énoncé est écrit à partir des essais : il ne peut pas les contredire.

**43. Révisions après 20 h, 3 jours et 7 jours.** Une erreur ramène la question au début. Les sujets alternent dans une séance.

**44. L'examen blanc montre la correction à la fin seulement.** Vingt questions, au moins une par cours, 18 pour réussir.

**45. Déplacements dans la vue :** le clic droit déplace la vue, le clic gauche sur le fond la tourne.

## Éditeur de projets

**46. Des briques libres et locales :** Monaco, Pyright et clangd. Un éditeur écrit à la main n'aurait ni complétion ni vraies erreurs. VS Code entier a été écarté : trop lourd, et ses extensions viennent d'internet.

**47. Un projet est un dossier PlatformIO.** Il s'ouvre ailleurs sans conversion. L'étudiant n'est pas enfermé dans Dial 3D.

**48. Un projet peut avoir deux programmes, un par langage.** Les langages se lisent dans les fichiers (`main.py`, `src/*.cpp`) : aucun réglage ne peut mentir. « Lancer » suit le fichier regardé, et le même test juge les deux programmes. Ils ne tournent jamais ensemble : la carte n'a qu'un firmware à la fois.

**49. L'aide décrit le Dial simulé.** Elle lit les mêmes modules que le banc : elle ne propose pas une fonction qui échouerait au lancement.

**50. Dans un projet « Cours », une erreur est expliquée sans correction automatique.** L'étudiant doit la trouver. Les projets personnels ont les corrections.

**51. Rien ne se perd.** Une suppression va dans une corbeille, un retour garde d'abord l'état présent, et un fichier modifié ailleurs n'est pas écrasé sans question. Les anciens programmes sont copiés, pas déplacés.

**52. Des versions simples plutôt que Git.** Un débutant comprend « garder » et « revenir ». Une entreprise peut mettre le dossier dans son propre Git.

## Vraie carte

**53. Un port n'est choisi d'office que s'il porte le numéro USB d'Espressif.** Un port série peut être un casque Bluetooth. Pour tout autre port, la page demande.

**54. MicroPython : le projet va dans un dossier à part.** Le `main.py` déjà sur la carte reste en place. Le dialogue suit le « raw REPL » de MicroPython et les tests le jouent contre l'interpréteur officiel.

**55. Le compilateur ESP32 est un téléchargement facultatif.** `bench/board/package_dial_index.json` garde seulement l'ESP32-S3 : 400 Mo au lieu de 1 240. Les fichiers et leurs sommes de contrôle restent ceux d'Espressif.

**56. Pas d'accent dans le chemin du compilateur :** l'assembleur d'Espressif échoue. Si le nom d'utilisateur en contient, l'application utilise un dossier de `ProgramData` réservé à cette personne.

**57. arduino-cli (GPL 3) reste un programme séparé,** livré avec sa licence et l'adresse de son code.

## Guide

**58. Un seul fichier, `GUIDE.md`,** pour le dépôt et pour l'application. Deux copies finiraient par se contredire. Un test vérifie ses liens, ses images, et que chaque bouton y est expliqué.

## Projets à plusieurs appareils

**59. La radio est simulée entre les Dials de la page, pas avec un vrai réseau.** Chaque Dial tourne dans son Worker et la page porte les paquets. Seul ESP-NOW existe : `WiFi.begin()` provoque une erreur de compilation. Limite : aucun paquet ne se perd tout seul.

**60. Un seul Dial est grand et reçoit les gestes.** Quatre panneaux complets ne tiendraient pas sur un portable. Les autres restent visibles en petit, donc la synchronisation se voit.

**61. La veille profonde détruit l'instance du programme.** C'est ce que fait la puce : la mémoire est perdue. Un programme qui oublie de sauvegarder est donc pris en faute ici. Sur batterie, HOLD doit être figé, comme le demande Espressif.

**62. Les polices sont celles de M5GFX, converties point par point.** Une police du système, plus large, faisait croire à des textes coupés. Sans carte, l'étudiant aurait corrigé un écran juste.

**63. Un logiciel du PC se relie par une adresse locale, à la demande.** Un faux port COM demanderait un pilote et des droits administrateur. Un petit programme sert de relais pour les logiciels qui lisent une entrée standard. L'adresse n'est ouverte que si la case est cochée, et reste invisible du réseau.

**64. L'import suit `platformio.ini`.** Un dépôt contient souvent aussi un logiciel PC et des documents. Seul le programme du Dial est pris, et la page dit ce qu'elle a laissé.
