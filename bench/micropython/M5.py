# Partie de l'interface UIFlow2 utile au Dial. Une fonction absente lève AttributeError :
# elle n'est jamais ignorée en silence. Les couleurs sont en 0xRRVVBB.
from _bench import advance, host, rgb565

__all__ = ("begin", "update", "Lcd", "Display", "Widgets", "BtnA", "Speaker", "Touch", "Power")


class _Font:
    # Numéro dans bench/fonts.js, hauteur, interligne.
    def __init__(self, number, height, line):
        self.number, self.height, self.line = number, height, line


class _Fonts:
    ASCII7 = _Font(0, 8, 8)
    DejaVu9 = _Font(6, 10, 10)
    DejaVu12 = _Font(7, 13, 13)
    DejaVu18 = _Font(8, 18, 18)
    DejaVu24 = _Font(9, 25, 25)
    DejaVu40 = _Font(10, 42, 42)
    DejaVu56 = _Font(11, 58, 58)
    DejaVu72 = _Font(12, 75, 75)


_target = 0  # surface qui reçoit les ordres : 0 pour l'écran, sinon un Canvas


class _Surface:
    FONTS = _Fonts
    _id, _w, _h = 0, 240, 240

    def __init__(self):
        self._reset()

    def _aim(self):
        global _target
        if _target != self._id:
            _target = self._id
            host.sprite(3, self._id, 0, 0, 0)

    def _reset(self):
        self._font, self._size, self._fg, self._bg, self._x, self._y = _Fonts.ASCII7, 1, 0xFFFFFF, 0, 0, 0

    def _shape(self, op, color, *v):
        self._aim()
        v = v + (0,) * (6 - len(v))
        host.draw(op, *v, rgb565(self._fg if color == -1 else color))

    def _text(self, text, x, y, font, size, fg, bg, datum=0):
        self._aim()
        host.text(text, x, y, datum, size, rgb565(fg), -1 if bg is None else rgb565(bg), (font or self._font).number)

    def width(self):
        return self._w

    def height(self):
        return self._h

    def setBrightness(self, v):
        self._level = v
        self._shape(0, 0, v)

    def getBrightness(self):
        return self._level

    def fillScreen(self, color=-1):
        self.fillRect(0, 0, self._w, self._h, color)

    def clear(self, color=0):
        self.fillScreen(color)

    def fillRect(self, x, y, w, h, color=-1):
        self._shape(1, color, x, y, w, h)

    def drawRect(self, x, y, w, h, color=-1):
        self._shape(2, color, x, y, w, h)

    def fillRoundRect(self, x, y, w, h, r, color=-1):
        self._shape(1, color, x, y, w, h, r)

    def drawRoundRect(self, x, y, w, h, r, color=-1):
        self._shape(2, color, x, y, w, h, r)

    def fillCircle(self, x, y, r, color=-1):
        self._shape(3, color, x, y, r)

    def drawCircle(self, x, y, r, color=-1):
        self._shape(4, color, x, y, r)

    def drawLine(self, x0, y0, x1, y1, color=-1):
        self._shape(5, color, x0, y0, x1, y1)

    def fillArc(self, x, y, r0, r1, angle0, angle1, color=-1):
        self._shape(6, color, x, y, r0, r1, angle0, angle1)

    def drawArc(self, x, y, r0, r1, angle0, angle1, color=-1):
        self._shape(11, color, x, y, r0, r1, angle0, angle1)

    def fillTriangle(self, x0, y0, x1, y1, x2, y2, color=-1):
        self._shape(7, color, x0, y0, x1, y1, x2, y2)

    def drawTriangle(self, x0, y0, x1, y1, x2, y2, color=-1):
        self._shape(8, color, x0, y0, x1, y1, x2, y2)

    def fillEllipse(self, x, y, rx, ry, color=-1):
        self._shape(9, color, x, y, rx, ry)

    def drawEllipse(self, x, y, rx, ry, color=-1):
        self._shape(10, color, x, y, rx, ry)

    def drawPixel(self, x, y, color=-1):
        self.fillRect(x, y, 1, 1, color)

    def setFont(self, font):
        self._font = font

    def setTextSize(self, size):
        self._size = size

    def setTextColor(self, fgcolor, bgcolor=0x000000):
        self._fg, self._bg = fgcolor, bgcolor

    def setCursor(self, x, y):
        self._x, self._y = x, y

    def getCursor(self):
        return (self._x, self._y)

    def fontHeight(self, font=None):
        return int((font or self._font).height * self._size)

    def textWidth(self, text, font=None):
        return host.text_width(str(text), (font or self._font).number, self._size, False)

    def drawString(self, text, x, y, font=None):
        self._text(str(text), x, y, font, self._size, self._fg, self._bg)

    def drawCenterString(self, text, x, y, font=None):
        self._text(str(text), x, y, font, self._size, self._fg, self._bg, 1)

    def drawRightString(self, text, x, y, font=None):
        self._text(str(text), x, y, font, self._size, self._fg, self._bg, 2)

    def _newline(self):
        self._x, self._y = 0, self._y + int(self._font.line * self._size)

    def _piece(self, text, fg):
        if text:
            self._text(text, self._x, self._y, None, self._size, fg, self._bg)

    def print(self, text, color=-1):
        fg = self._fg if color == -1 else color
        for i, line in enumerate(str(text).split("\n")):
            if i:
                self._newline()
            start = 0
            x = self._x
            for at, char in enumerate(line):
                if x + self.textWidth(char) > self._w:  # retour à la ligne automatique
                    self._piece(line[start:at], fg)
                    self._newline()
                    start, x = at, 0
                x += host.text_width(char, self._font.number, self._size, True)
            self._piece(line[start:], fg)
            self._x = x

    def startWrite(self):
        pass

    def endWrite(self):
        pass


class _Canvas(_Surface):
    # Dessine en mémoire, puis push() montre l'image d'un coup : aucun scintillement.
    _count = 0

    def __init__(self, w, h):
        _Canvas._count += 1
        self._id, self._w, self._h = _Canvas._count, w, h
        host.sprite(0, self._id, w, h, 0)
        self._reset()

    def push(self, x, y):
        host.sprite(1, self._id, x, y, -1)

    def delete(self):
        host.sprite(2, self._id, 0, 0, 0)


class Display(_Surface):
    _rotation = 0

    def newCanvas(self, w, h, bpp=-1, psram=False):
        return _Canvas(w, h)

    def setRotation(self, r):
        self._rotation = r & 3
        self._shape(12, 0, self._rotation)

    def getRotation(self):
        return self._rotation


Display = Lcd = Display()
_background = 0  # couleur du dernier Widgets.fillScreen : un widget caché s'efface avec elle


class _Shape:
    # Base des widgets dessinés : on efface avec la couleur du fond, puis on redessine.
    _kind = ""
    _filled = True

    def _setup(self, points, color, fill, parent):
        self._p, self._color, self._fill, self._on, self._shown = points, color, fill, parent or Lcd, True
        self._draw()

    def _draw(self):
        if self._shown:
            self._paint(self._color, self._fill)

    def _paint(self, color, fill):
        if self._filled:
            getattr(self._on, "fill" + self._kind)(*self._p, fill)
        getattr(self._on, "draw" + self._kind)(*self._p, color)

    def _change(self, points):
        self._paint(_background, _background)
        self._p = points
        self._draw()

    def setColor(self, color, fill_c=None):
        self._color = color
        self._fill = self._fill if fill_c is None else fill_c
        self._draw()

    def setVisible(self, visible):
        self._shown = visible
        self._draw() if visible else self._paint(_background, _background)


class Widgets:
    FONTS = _Fonts

    @staticmethod
    def fillScreen(color):
        global _background
        _background = color
        Lcd.fillScreen(color)

    @staticmethod
    def setRotation(r):
        Lcd.setRotation(r)

    @staticmethod
    def setBrightness(v):
        Lcd.setBrightness(v)

    class Label:
        def __init__(self, text, x, y, text_sz=1.0, text_c=0xFFFFFF, bg_c=0x000000, font=None, parent=None):
            self._x, self._y, self._size, self._fg, self._bg = x, y, text_sz, text_c, bg_c
            self._font, self._text, self._visible, self._on = font or _Fonts.DejaVu9, "", True, parent or Lcd
            self.setText(text)

        def _erase(self):
            h = self._font.height * self._size
            self._on.fillRect(self._x, self._y, host.text_width(self._text, self._font.number, self._size, False), int(h), _background)

        def _draw(self):
            if self._visible:
                self._on._text(self._text, self._x, self._y, self._font, self._size, self._fg, self._bg)

        def setText(self, text):
            self._erase()
            self._text = str(text)
            self._draw()

        def setColor(self, text_c, bg_c=None):
            self._fg = text_c
            self._bg = self._bg if bg_c is None else bg_c
            self._draw()

        def setCursor(self, x, y):
            self._erase()
            self._x, self._y = x, y
            self._draw()

        def setVisible(self, visible):
            self._visible = visible
            self._draw() if visible else self._erase()

        def setSize(self, text_sz):
            self._erase()
            self._size = text_sz
            self._draw()

        def setFont(self, font):
            self._erase()
            self._font = font
            self._draw()

    class Title:
        def __init__(self, text, text_x=0, text_c=0xFFFFFF, bg_c=0xFF00FF, font=None, parent=None):
            self._text, self._x, self._fg, self._bg, self._font, self._on = text, text_x, text_c, bg_c, font or _Fonts.DejaVu18, parent or Lcd
            self._draw()

        def _draw(self):
            self._on.fillRect(0, 0, self._on.width(), self._font.height, self._bg)
            self._on._text(self._text, self._x, 0, self._font, 1, self._fg, self._bg)

        def setText(self, text):
            self._text = str(text)
            self._draw()

        def setColor(self, text_c, bg_c=None):
            self._fg = text_c
            self._bg = self._bg if bg_c is None else bg_c
            self._draw()

        def setTextCursor(self, text_x):
            self._x = text_x
            self._draw()

    class Circle(_Shape):
        _kind = "Circle"

        def __init__(self, x, y, r, color=0xFFFFFF, fill_c=0x000000, parent=None):
            self._setup((x, y, r), color, fill_c, parent)

        def setRadius(self, r):
            self._change(self._p[:2] + (r,))

        def setCursor(self, x, y):
            self._change((x, y) + self._p[2:])

    class Rectangle(_Shape):
        _kind = "Rect"

        def __init__(self, x, y, w, h, color=0xFFFFFF, fill_c=0x000000, parent=None):
            self._setup((x, y, w, h), color, fill_c, parent)

        def setSize(self, w, h):
            self._change(self._p[:2] + (w, h))

        def setCursor(self, x, y):
            self._change((x, y) + self._p[2:])

    class Triangle(_Shape):
        _kind = "Triangle"

        def __init__(self, x0, y0, x1, y1, x2, y2, color=0xFFFFFF, fill_c=0x000000, parent=None):
            self._setup((x0, y0, x1, y1, x2, y2), color, fill_c, parent)

        def setPoints(self, x0, y0, x1, y1, x2, y2):
            self._change((x0, y0, x1, y1, x2, y2))

    class Line(_Shape):
        _kind = "Line"
        _filled = False

        def __init__(self, x0, y0, x1, y1, color=0xFFFFFF, parent=None):
            self._setup((x0, y0, x1, y1), color, 0, parent)

        def setPoints(self, x0, y0, x1, y1):
            self._change((x0, y0, x1, y1))


class _CbType:
    WAS_CLICKED = 0
    WAS_HOLD = 1
    WAS_PRESSED = 2
    WAS_RELEASED = 3
    WAS_SINGLE_CLICKED = 4
    WAS_DOUBLECLICKED = 5


class _Button:
    CB_TYPE = _CbType

    def __init__(self):
        self._cb = {}
        self._down = self._pressed = self._released = self._clicked = self._hold = self._hold_sent = False
        self._since = self._clicks = 0
        self._decided = False

    def _refresh(self, down, now):
        if self._decided:
            self._decided, self._clicks = False, 0
        self._pressed, self._released = down and not self._down, self._down and not down
        self._clicked = self._released and now - self._since < 500
        self._hold = False
        if self._pressed or self._released:
            self._since, self._hold_sent = now, False
        self._down = down
        if down and not self._hold_sent and now - self._since >= 500:
            self._hold = self._hold_sent = True
            self._clicks = 0
        self._clicks += self._clicked
        if not down and self._clicks and now - self._since >= 500:
            self._decided = True  # plus de clic a attendre
        for kind, happened in enumerate((self._clicked, self._hold, self._pressed, self._released, self.wasSingleClicked(), self.wasDoubleClicked())):
            if happened and kind in self._cb:
                self._cb[kind](happened)

    def isPressed(self):
        return self._down

    def isReleased(self):
        return not self._down

    def isHolding(self):
        return self._down and self._hold_sent

    def wasPressed(self):
        return self._pressed

    def wasReleased(self):
        return self._released

    def wasClicked(self):
        return self._clicked

    def wasHold(self):
        return self._hold

    def wasSingleClicked(self):
        return self._decided and self._clicks == 1

    def wasDoubleClicked(self):
        return self._decided and self._clicks == 2

    def setCallback(self, type, cb):
        self._cb[type] = cb

    def removeCallback(self, type):
        self._cb.pop(type, None)


BtnA = _Button()


class _Speaker:
    _volume = 64

    def tone(self, frequency, duration, channel=0, stop_current_sound=True):
        if self._volume:
            host.tone(frequency, duration)

    def stop(self, channel=0):
        host.tone(0, 0)

    def setVolume(self, volume):
        self._volume = volume

    def getVolume(self):
        return self._volume

    def setVolumePercentage(self, percentage):
        self._volume = int(percentage * 255)


Speaker = _Speaker()


class _Touch:
    _count = _x = _y = 0

    def _refresh(self):
        self._count = host.touch(0)
        if self._count:
            x, y = host.touch(1), host.touch(2)
            for _ in range(Lcd.getRotation()):
                x, y = y, 239 - x
            self._x, self._y = x, y

    def getCount(self):
        return self._count

    def getX(self):
        return self._x

    def getY(self):
        return self._y


Touch = _Touch()


class _Power:
    def powerOff(self):
        host.pin_write(46, 0)
        advance(1000)


Power = _Power()


def begin():
    host.pin_write(46, 1)
    host.pin_mode(46, 3)
    Lcd._reset()
    Lcd.setBrightness(127)
    Lcd.clear()


def update():
    advance(1000)
    BtnA._refresh(host.pin_read(42) == 0, host.micros() // 1000)
    Touch._refresh()
