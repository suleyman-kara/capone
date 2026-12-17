import subprocess as sp
import sys
from functools import lru_cache
from itertools import pairwise
from math import cos, exp, pi, sin
from pathlib import Path

import imageio_ffmpeg as ff
import numpy as np
from PIL import Image as Resim
from PIL import (
    ImageColor,
    ImageFilter,
)
from PIL import ImageDraw as Cizim
from PIL import ImageFont as YaziTipi

kok = Path(__file__).resolve().parents[1]
varliklar = kok / "app/ui/assets"
rng = np.random.default_rng(721)

ingilizce = "en" in sys.argv


def dil(tr, eng):
    return eng if ingilizce else tr


def sinir(x):
    return min(1, max(0, x))


def gec(t, a, b):
    u = sinir((t - a) / (b - a))
    return u * u * (3 - 2 * u)


def bos(w, h):
    return Resim.new("RGBA", (w, h))


@lru_cache(None)
def yazi_tipi(n, k, w):
    f = YaziTipi.truetype(
        varliklar / "fonts" / ["IBMPlexSans.ttf", "BigShouldersDisplay.ttf"][k], n
    )
    f.set_variation_by_axes([w] if k else [w, 100])
    return f


beyaz = "#f5efe4"
altin = "#ffba52"
gri = "#b8b8bb"
kirmizi = "#ff4b39"
siyah = "#101116"


def yazi(im, x, y, s, n, c=beyaz, k=0, w=600, hiza="mm", sin=1050):
    f = yazi_tipi(n, k, w)
    if f.getlength(s) > sin:
        f = yazi_tipi(int(n * sin / f.getlength(s)), k, w)
    cek = Cizim.Draw(im)
    r = cek.textbbox((0, 0), s, font=f)
    cek.text(
        (
            round(x - (r[2] + r[0]) / 2) if hiza == "mm" else x,
            round(y - (r[3] + r[1]) / 2),
        ),
        s,
        font=f,
        fill=c,
    )


def kutu(im, x, y, w, h, r, c, kenar=None, b=1):
    Cizim.Draw(im).rounded_rectangle(
        (int(x), int(y), int(x + w - 1), int(y + h - 1)), int(r), c, kenar, b
    )


def top(im, x, y, r, c, kenar=None, b=1):
    Cizim.Draw(im).ellipse(
        (int(x - r), int(y - r), int(x + r), int(y + r)), c, kenar, b
    )


def ciz(im, pts, c, w=2):
    Cizim.Draw(im).line([(int(x), int(y)) for x, y in pts], c, w, joint="curve")


def koy(im, a, x, y, s=1, op=1):
    if s <= 0 or op <= 0:
        return
    if s != 1:
        a = a.resize(
            (max(1, int(a.width * s)), max(1, int(a.height * s))),
            Resim.Resampling.LANCZOS,
        )
    if op < 1:
        a = a.copy()
        a.putalpha(a.getchannel(3).point(lambda p: p * op))
    im.alpha_composite(a, (int(x - a.width / 2), int(y - a.height / 2)))


logo = Resim.open(varliklar / "logo.png").convert("RGBA")

bey = "#f1f3ff"
sol = "#acb1ce"
mor = "#171b3d"
lac = "#0b0e25"
sari = "#ffca38"
yesil = "#32dc9a"
kiz = "#ff4e62"


def yaz(p, x, y, s, n=32, c=bey, w=600, soldan=False, sinir_px=1020):
    yazi(p, x, y, s, n, c, 0, w, "lm" if soldan else "mm", sinir_px)


def renk(c):
    return np.array(ImageColor.getrgb(c))


@lru_cache(None)
def fon(h):
    y, x = np.mgrid[:h, :1080]
    u = np.exp(-((x - 530) ** 2 / 500**2 + (y - h * 0.339) ** 2 / 525**2))
    v = np.exp(-((x - 530) ** 2 / 980**2 + (y - h * 0.35) ** 2 / 661**2))
    m = (
        np.array([4, 7, 15])
        + u[:, :, None] * [18, 13, 53]
        + v[:, :, None] * [8, 10, 27]
    )
    return Resim.fromarray(
        (m + rng.normal(0, 0.6, (h, 1080, 1))).astype("uint8")
    ).convert("RGBA")


def maske(p, r):
    a = Resim.new("L", p.size, 0)
    kutu(a, 0, 0, p.width, p.height, r, 255)
    p.putalpha(a)
    return p


def golge(p, box, r=26):
    x, y, w, h = box
    b = bos(*p.size)
    kutu(b, x, y + 15, w, h, r, (0, 0, 12, 150))
    p.alpha_composite(b.filter(ImageFilter.GaussianBlur(12)))


def yolu(t, imlec_yolu):
    for (t0, x, y), (t1, u, v) in pairwise(imlec_yolu):
        if t < t1:
            g = gec(t, t0, t1)
            return (x + (u - x) * g, y + (v - y) * g - 23 * sin(pi * g))
    return imlec_yolu[-1][1:]


def pat(t, a, b):
    x = sinir((t - a) / (b - a))
    return 1 + (x - 1) ** 3 * 2.42 + (x - 1) ** 2 * 1.42


def saydamlik(t, a, b, u=0.19):
    return gec(t, a, a + u) * (1 - gec(t, b - u, b))


def imlec(p, x, y, bas):
    cur = bos(77, 90)
    pts = [(11, 8), (11, 68), (25, 54), (37, 80), (49, 75), (37, 50), (61, 51), (11, 8)]
    Cizim.Draw(cur).polygon(pts, "white")
    ciz(cur, pts, "#07091c", 5)
    k = 0.91 - 0.17 * bas
    koy(p, cur, x + 26 * k, y + 35 * k, k)


def dalga(p, x, y, t, a):
    if 0 <= t - a < 0.52:
        q = sinir((t - a) / 0.52)
        dil = bos(*p.size)
        for r, w, o in [(12 + q * 305, 7, 206), (10 + q * 250, 3, 184)]:
            top(dil, x, y, r, None, (255, 205, 50, round(o * (1 - q) ** 1.4)), w)
        p.alpha_composite(dil)


def tik(p, x, y, r):
    top(p, x, y, r, yesil)
    ciz(
        p,
        [(x - r * 0.53, y), (x - r * 0.1, y + r * 0.42), (x + r * 0.58, y - r * 0.41)],
        "white",
        max(3, int(r * 0.2)),
    )


pal = [
    ["#5047bb", "#ff8290", "#ffd479", "#bd537c", "#673f85", "#272054"],
    ["#096aae", "#4bc5ef", "#c1fffb", "#319eb6", "#146a9e", "#123366"],
    ["#ee505c", "#fe9360", "#ffe799", "#e16149", "#a34152", "#492549"],
    ["#177e91", "#42d6ae", "#faff9a", "#37aa82", "#136d70", "#143655"],
    ["#4338a8", "#a36adf", "#ffc3dc", "#9350ac", "#563d92", "#2e215f"],
    ["#ff7741", "#ffaf25", "#fff1a9", "#f5983b", "#d05c26", "#8c313b"],
]


@lru_cache(None)
def gok(k):
    p = pal[k]
    h = 510
    w = 520
    stop = [0, 0.36, 0.71, 0.72, 1]
    y = np.arange(h) / h
    ar = np.stack(
        [
            np.interp(y, stop, [renk(j)[i] for j in [p[0], p[1], p[2], p[1], p[4]]])
            for i in range(3)
        ],
        1,
    )
    return Resim.fromarray(np.repeat(ar[:, None, :], w, 1).astype("uint8")).convert(
        "RGBA"
    )


def manzara(t, k=0):
    p = gok(k).copy()
    dr = Cizim.Draw(p)
    ren = pal[k]
    x = 342 + 36 * sin(k * 3.14 + 1.8 * k) - 8 * t
    y = 153 + 24 * sin(k * 2.6)
    par = bos(520, 510)
    top(par, x, y, 90, (255, 225, 153, 90))
    p.alpha_composite(par.filter(ImageFilter.GaussianBlur(33)))
    top(p, x, y, 56, "#fff3c0")
    for i in range(4):
        u = (109 * i + 32 + int(t * 10)) % 680 - 66
        v = 90 + 30 * i
        kutu(p, u, v, 60 + i * 5, 5, 2, "#ffddb1")
    for i, (yy, amp) in enumerate([(222, 102), (292, 61), (338, 35)]):
        pts = [
            (
                j,
                yy
                + amp
                * (
                    0.36 * sin(j / 54 + k * 2.5 + i * 4 + t * 0.095)
                    + 0.36 * cos(j / 88 + i * 3)
                    + 0.105 * sin(j / 10)
                ),
            )
            for j in range(-5, 530, 4)
        ]
        dr.polygon(pts + [(530, 365), (-5, 365)], ren[3 + i])
    for j in range(17):
        u = x + sin(j * 54.7 + t * 1.5) * 39
        v = 370 + j * 6
        kutu(p, u - 29, v, 60 - (j * 3), 3, 1, "#ffdc96")
    for j in range(2):
        dr.polygon(
            [
                (j * 520, 353),
                (j * 520, 510),
                (260 + 70 * (2 * j - 1), 510),
                (150 + j * 218, 464),
                (98 + j * 325, 436),
            ],
            ren[-1],
        )
    for j in range(6):
        u = 30 + j * 87
        v = 412 + int(31 * sin(j * 2 + k))
        kutu(p, u, v, 36, 3, 1, ren[2])
    if k in [2, 4]:
        for j in range(4):
            xx = 72 + j * 54
            yy = 312 + int(17 * sin(j * 5))
            for b in range(3):
                dr.polygon(
                    [
                        (xx, yy - 53 + b * 21),
                        (xx - 16 - 5 * b, yy - 12 + b * 21),
                        (xx + 16 + 5 * b, yy - 12 + b * 21),
                    ],
                    ren[-1],
                )
    if k in [1, 3, 5]:
        for a, b in [(170, 165), (92, 212), (355, 132)]:
            for i in [-1, 1]:
                ciz(p, [(a, b), (a + i * 18, b - 15), (a + i * 36, b - 19)], ren[-1], 6)
    for i in [0, 1] if k in [0, 2, 4] else [1]:
        X = 122 + 24 * t + 25 * sin(k * 2) if i == 0 else 422 - 9 * t
        Y = 206 + 8 * cos(t * 2) - t * 4 if i == 0 else 96 + 7 * sin(t * 2 + k)
        z = 1 if i == 0 else 0.42
        a = bos(152, 195)
        ad = Cizim.Draw(a)
        ad.polygon([(13, 92), (139, 92), (91, 156), (61, 156)], "#e34146")
        top(a, 76, 71, 69, "#ff4745")
        for ww, co in [(48, "#ffda65"), (24, "#ff6542")]:
            ad.ellipse((76 - ww, 2, 76 + ww, 144), co)
            ad.polygon(
                [
                    (76 - ww + 4, 99),
                    (76 + ww - 4, 99),
                    (76 + ww * 0.22, 155),
                    (76 - ww * 0.22, 155),
                ],
                co,
            )
        for xx in (65, 87):
            ciz(a, [(xx, 154), (xx, 174)], "#5c2837", 3)
        kutu(a, 60, 171, 32, 19, 4, "#4d2538")
        koy(p, a, X, Y, z * 0.78)
    return p


@lru_cache(None)
def pencere(ikinci):
    a = bos(1060, 832)
    golge(a, (48, 52, 964, 710))
    kutu(a, 48, 52, 964, 710, 28, mor, "#323765", 3)
    koy(a, logo, 102, 101, 0.198)
    yaz(a, 142, 100, "Capone", 34, bey, 700, True)
    for i, ad in enumerate([dil("Canlı", "Live"), dil("Kayıtlar", "Recordings")]):
        x = [370, 554][i]
        yaz(a, x, 101, ad, 29, sari if i == ikinci else sol)
        if i == ikinci:
            kutu(a, x - 58, 143, 116, 5, 2, sari)
    ciz(a, [(69, 149), (990, 149)], "#30365b", 2)
    ciz(a, [(830, 103), (854, 103)], sol, 3)
    kutu(a, 889, 91, 24, 24, 0, None, sol, 3)
    for s in (1, -1):
        ciz(a, [(952, 102 - 11 * s), (974, 102 + 11 * s)], sol, 3)
    return a


def canli(t):
    a = pencere(False).copy()
    kay = 3.08 <= t < 5.04
    kutu(a, 83, 182, 520, 526, 26, "#080b20")
    res = maske(manzara(t), 21)
    a.alpha_composite(res, (83, 190))
    for j in [0, 1]:
        for k in [0, 1]:
            x = 126 + 433 * j
            y = 237 + 412 * k
            ciz(
                a,
                [(x + 28 * (1 - 2 * j), y), (x, y), (x, y + 28 * (1 - 2 * k))],
                "#ffffff",
                3,
            )
    kutu(a, 141, 252, 204 if kay else 146, 48, 24, "#e64153" if kay else "#10142e")
    top(a, 167, 276, 8, "white" if kay else yesil)
    yaz(
        a,
        188,
        276,
        (dil("KAYIT", "REC") + "  0:0" + str(int(t - 3.08)))
        if kay
        else dil("CANLI", "LIVE"),
        23,
        "white",
        700,
        True,
    )
    kutu(a, 104, 598, 97, 44, 22, "#1b1d3e")
    yaz(a, 152, 620, "1×", 24)
    yaz(a, 648, 228, "Galaxy A42", 42, bey, 700, True)
    top(a, 662, 295, 9, yesil)
    yaz(a, 688, 295, dil("USB ile bağlı", "USB connected"), 27, sol, 500, True)
    ciz(a, [(648, 348), (971, 348)], "#34395b", 2)
    yaz(a, 648, 396, dil("Kamera", "Camera"), 29, sol, 600, True)
    v = t > 1.42
    kutu(
        a,
        645,
        438,
        331,
        79,
        16,
        "#303560" if not v else "#373569",
        sari if v else "#434875",
        3,
    )
    kutu(a, 672, 465, 37, 27, 5, None, sari if v else bey, 3)
    Cizim.Draw(a).polygon(
        [(710, 475), (723, 466), (723, 490), (710, 481)], sari if v else bey
    )
    yaz(a, 840, 477, dil("Video modu", "Video mode"), 29, sari if v else bey)
    kutu(a, 645, 538, 331, 86, 17, kiz if kay else sari)
    if kay:
        kutu(a, 680, 569, 25, 25, 3, bey)
    else:
        top(a, 689, 581, 14, "#b32c37")
    yaz(
        a,
        841,
        581,
        dil("Kaydı durdur", "Stop recording")
        if kay
        else dil("Kaydı başlat", "Start recording"),
        29,
        bey if kay else "#13162b",
        700,
    )
    if t >= 5.04:
        tik(a, 671, 670, 15)
        yaz(a, 704, 670, dil("Kaydedildi", "Saved"), 26, yesil, 600, True)
    else:
        kutu(a, 754, 646, 117, 48, 8, "#25294e", "#464a74", 2)
        yaz(a, 813, 669, "Space", 23, sol)
    return a


@lru_cache(None)
def minik(i):
    a = manzara(i * 0.68, i)
    return maske(
        a.crop((0, 46, 520, 363)).resize((271, 157), Resim.Resampling.LANCZOS), 13
    )


def kayitlar(t):
    a = pencere(True).copy()
    yaz(a, 88, 198, dil("Bugün", "Today"), 30, bey, 600, True)

    for i in range(6):
        x = 88 + 303 * (i % 3)
        y = 234 + 193 * (i // 3)
        saat = 7.69 + i * 0.208
        q = gec(t, saat - 0.26, saat)
        kutu(
            a, x - 6, y - 6, 283, 169, 16, "#23284c", yesil if q == 1 else "#414677", 2
        )
        a.alpha_composite(minik(i), (x, y))
        kutu(a, x + 11, y + 108, 94, 38, 10, "#0f132b")
        yaz(a, x + 58, y + 127, ["0:02", "0:15", "0:23", "1:04", "0:33", "0:12"][i], 22)
        if q > 0:
            kutu(a, x, y + 147, int(271 * q) + 1, 10, 4, yesil)
        if q == 1:
            p = bos(69, 69)
            tik(p, 34, 34, 25)
            koy(a, p, x + 241, y + 25, pat(t, saat, saat + 0.21))
    q = gec(t, 7.38, 8.86)
    if t < 7.38:
        yaz(a, 90, 671, dil("6 yeni video", "6 new videos"), 29, sol, 500, True)
        kutu(a, 511, 625, 458, 88, 17, sari)
        ciz(a, [(549, 648), (549, 678), (536, 665), (549, 678), (562, 665)], lac, 4)
        ciz(a, [(534, 688), (564, 688)], lac, 4)
        yaz(
            a,
            771,
            669,
            dil("Yenileri PC’ye aktar", "Copy new files to PC"),
            32,
            lac,
            700,
        )
    elif q < 1:
        yaz(a, 90, 644, dil("PC’ye aktarılıyor", "Copying to PC"), 30, bey, 600, True)
        yaz(a, 904, 644, str(int(q * 100)) + "%", 30, sari, 700)
        kutu(a, 90, 685, 877, 21, 10, "#2c3158")
        if q > 0.003:
            kutu(a, 90, 685, int(877 * q), 21, 10, sari)
    else:
        tik(a, 277, 670, 24)
        yaz(
            a,
            579,
            669,
            dil("6 video PC’ye aktarıldı", "6 videos copied to PC"),
            36,
            yesil,
            600,
        )
    return a


def alt(im, h, t):
    sat = [
        (0.32, 2.05, "1", dil("Telefonu USB ile bağla", "Connect the phone over USB")),
        (
            2.05,
            5.43,
            "2",
            dil(
                "PC’den kaydı başlat ve durdur", "Start and stop recording from your PC"
            ),
        ),
        (
            5.48,
            8.86,
            "3",
            dil(
                "Kayıtlar  ›  Yenileri PC’ye aktar",
                "Recordings  ›  Copy new files to PC",
            ),
        ),
        (8.86, 10.02, "", dil("Aktarım tamamlandı", "Transfer complete")),
    ]
    for a, b, k, s in sat:
        if a <= t < b:
            q = saydamlik(t, a, b, 0.11)
            u = int(yazi_tipi(34, 0, 600).getlength(s)) + 132
            p = bos(u, 85)
            kutu(p, 0, 0, u, 85, 42, "#161a3a", "#272b55", 2)
            if k:
                top(p, 48, 42, 26, sari)
                yaz(p, 48, 42, k, 33, lac, 700)
            else:
                tik(p, 48, 42, 25)
            yaz(p, 89, 42, s, 34, bey, 600, True)
            koy(im, p, 540, h - 99 + 18 * (1 - q), 1, q)


def son(t, im, h):
    q = pat(t, 10, 10.68)
    if q <= 0:
        return
    y = h * 0.372
    par = bos(640, 640)
    kutu(par, 167, 167, 306, 306, 79, (253, 136, 59, 147))
    koy(
        im, par.filter(ImageFilter.GaussianBlur(59)), 540, y, 1.1 + 0.05 * sin(6 * t), q
    )
    koy(im, logo, 540, y, 1.23 * q)
    p = bos(1080, 248)
    yaz(p, 540, 83, "Capone", 111, bey, 700)
    yazi(p, 540, 197, "github.com/suleyman-kara/capone", 40, sol, 0, 500)
    j = gec(t, 10.28, 10.81)
    koy(im, p, 540, y + 314 + 50 * (1 - j), 1, j)


imlec_yolu = [
    (0.22, 1110, 888),
    (1.22, 866, 491),
    (1.55, 866, 491),
    (2.68, 822, 582),
    (3.25, 822, 582),
    (3.85, 918, 703),
    (4.15, 918, 703),
    (4.84, 826, 592),
    (5.12, 826, 592),
    (5.84, 546, 105),
    (6.04, 546, 105),
    (7.15, 835, 672),
    (7.48, 835, 672),
    (8.21, 939, 795),
    (9.82, 939, 795),
]


def kare_ciz(t, h):
    a = fon(h).copy()
    if t >= 10:
        son(t, a, h)
        return a.convert("RGB")
    x, y = yolu(t, imlec_yolu)
    s = pat(t, 0, 0.56) * (1 - gec(t, 9.76, 10.0))
    if t >= 5.95:
        b = kayitlar(t)
        s *= 0.96 + 0.04 * pat(t, 5.95, 6.28)
    else:
        b = canli(t)
    z = gec(t, 1.64, 2.67) - gec(t, 3.39, 4.01)
    j = gec(t, 6.46, 7.13) - gec(t, 7.54, 8.13)
    s *= 1 + 0.39 * z + 0.32 * j
    X = 540 - s * 530 - 226 * z - 182 * j
    Y = h * 0.469 - s * 416 - 125 * z - 135 * j
    if s > 0.001:
        koy(a, b, X + 530 * s, Y + 416 * s, s, gec(t, 0, 0.15) * (1 - gec(t, 9.72, 10)))
    du = 0
    for u in [1.42, 3.08, 5.04, 5.95, 7.38]:
        v, w = yolu(u, imlec_yolu)
        dalga(a, X + v * s, Y + w * s, t, u)
        du += exp(-(((t - u) / 0.072) ** 2))
    if 0.28 < t < 9.76:
        imlec(a, X + x * s, Y + y * s, du)
    alt(a, h, t)
    return a.convert("RGB")


if __name__ == "__main__":
    hedef = kok / "Capone-LinkedIn" / "Demo"
    hedef.mkdir(parents=True, exist_ok=True)
    if "test" in sys.argv:
        g = Resim.new("RGB", (1320, 990))
        for i, t in enumerate(
            [0.44, 1.42, 2.8, 3.23, 4.47, 5.65, 6.45, 7.3, 8.24, 9, 10.54, 12.56]
        ):
            g.paste(
                kare_ciz(t, 1080).resize((330, 330)), (330 * (i % 4), 330 * (i // 4))
            )
        g.save(hedef / dil("demo.jpg", "demo-en.jpg"), quality=95)
    else:
        for h in (1080, 1350):
            ad = "Capone-" + dil("TR", "EN") + ("-1x1" if h == 1080 else "-4x5")
            p = sp.Popen(
                [
                    ff.get_ffmpeg_exe(),
                    "-y",
                    "-loglevel",
                    "error",
                    "-f",
                    "rawvideo",
                    "-pix_fmt",
                    "rgb24",
                    "-s",
                    f"1080x{h}",
                    "-r",
                    "30",
                    "-i",
                    "-",
                    "-an",
                    "-c:v",
                    "libx264",
                    "-threads",
                    "4",
                    "-pix_fmt",
                    "yuv420p",
                    "-preset",
                    "veryfast",
                    "-crf",
                    "15",
                    "-movflags",
                    "+faststart",
                    str(hedef / (ad + ".mp4")),
                ],
                stdin=sp.PIPE,
            )
            for i in range(378):
                kare = kare_ciz(i / 30, h)
                if i == 132:
                    kare.save(hedef / (ad + ".jpg"), quality=95)
                p.stdin.write(kare.tobytes())
            p.stdin.close()
            if p.wait():
                raise RuntimeError(ad)
            print(ad, flush=True)
