class Compteur:
    """Compteur borné. Il ne dépend ni de l'écran ni du Dial."""

    def __init__(self, minimum, maximum):
        self.valeur = minimum
        self.minimum = minimum
        self.maximum = maximum

    def ajouter(self, pas):
        self.valeur = max(self.minimum, min(self.maximum, self.valeur + pas))
