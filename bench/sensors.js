// Capteurs du Dial et modules branchés sur ses ports. Toutes les valeurs sont des entiers,
// pour pouvoir passer par la mémoire partagée. L'ordre des noms sert de numéro côté C++.
export const DEFAULT_SENSORS = {
  card: 0, // 0 : aucune carte ; sinon numéro dans CARDS, à partir de 1
  env: 0, // module ENV III sur le port A : 0 absent, 1 branché
  temperature: 2150, // centièmes de °C
  humidity: 4500, // centièmes de %
  pressure: 10132, // dixièmes de hPa
  portB: 0, // 0 rien, 1 Angle, 2 Light, 3 PIR
  level: 2048, // entrée analogique du port B, de 0 à 4095
  motion: 0, // sortie du module PIR
};
export const SENSOR_NAMES = Object.keys(DEFAULT_SENSORS);
export const CARDS = [
  { name: "Carte A", uid: [0x04, 0xa3, 0x1f, 0x7c] },
  { name: "Carte B", uid: [0xb2, 0x58, 0x90, 0x0e] },
  { name: "Badge C", uid: [0x5d, 0xe1, 0x47, 0x33] },
];
