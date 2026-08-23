"""Generate Free Radar app icon -> ../app-icon.png (re-run: python gen_icon.py)"""
import math
import os

from PIL import Image, ImageDraw, ImageFilter

SS = 4
OUT = 1024
S = OUT * SS
CX = CY = S // 2

BG_TOP = (19, 26, 51)
BG_BOTTOM = (10, 12, 24)
BLUE = (79, 140, 255)
CYAN = (90, 209, 255)
GREEN = (61, 220, 132)


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def main():
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # rounded-square plate with vertical gradient
    plate = Image.new("L", (S, S), 0)
    ImageDraw.Draw(plate).rounded_rectangle(
        [0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=255
    )
    grad = Image.new("RGBA", (S, S))
    gd = ImageDraw.Draw(grad)
    for y in range(S):
        gd.line([(0, y), (S, y)], fill=lerp(BG_TOP, BG_BOTTOM, y / S) + (255,))
    img.paste(grad, (0, 0), plate)
    d = ImageDraw.Draw(img)

    # radar rings
    for frac, w, alpha in [(0.66, 7, 70), (0.50, 8, 100), (0.34, 9, 130), (0.18, 10, 160)]:
        r = S * frac / 2
        d.ellipse(
            [CX - r, CY - r, CX + r, CY + r],
            outline=BLUE + (alpha,),
            width=int(w * SS / 2),
        )

    # crosshair
    cross_w = int(3 * SS / 2)
    d.line([(CX, CY - S * 0.33), (CX, CY + S * 0.33)], fill=BLUE + (80,), width=cross_w)
    d.line([(CX - S * 0.33, CY), (CX + S * 0.33, CY)], fill=BLUE + (80,), width=cross_w)

    # sweep wedge (bright leading edge, fading tail), pointing up-right
    steps = 90
    span = 64.0
    start_deg = -112.0
    for i in range(steps):
        a0 = start_deg + i * (span / steps)
        a1 = a0 + span / steps + 0.35
        t = i / steps
        color = lerp(CYAN, BLUE, t)
        alpha = int(200 * (1 - t) ** 1.6) + 12
        r = S * 0.66
        d.pieslice([CX - r, CY - r, CX + r, CY + r], a0, a1, fill=color + (alpha,))

    # center hub + glow
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    hr = S * 0.055
    gd.ellipse([CX - hr, CY - hr, CX + hr, CY + hr], fill=CYAN + (230,))
    glow = glow.filter(ImageFilter.GaussianBlur(S * 0.02))
    img.alpha_composite(glow)
    d = ImageDraw.Draw(img)
    cr = S * 0.028
    d.ellipse([CX - cr, CY - cr, CX + cr, CY + cr], fill=(235, 250, 255, 255))

    # signal blips ("free models" detected)
    blips = [(0.44, 148, 0.030), (0.27, 305, 0.024), (0.58, 55, 0.020)]
    bglow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bglow)
    for frac, ang, size in blips:
        rad = math.radians(ang)
        x = CX + math.cos(rad) * S * frac / 2
        y = CY + math.sin(rad) * S * frac / 2
        br = S * size
        bd.ellipse([x - br * 2.2, y - br * 2.2, x + br * 2.2, y + br * 2.2], fill=GREEN + (110,))
    bglow = bglow.filter(ImageFilter.GaussianBlur(S * 0.012))
    img.alpha_composite(bglow)
    d = ImageDraw.Draw(img)
    for frac, ang, size in blips:
        rad = math.radians(ang)
        x = CX + math.cos(rad) * S * frac / 2
        y = CY + math.sin(rad) * S * frac / 2
        br = S * size
        d.ellipse([x - br, y - br, x + br, y + br], fill=GREEN + (255,))

    # clip everything to the rounded plate
    from PIL import ImageChops

    r, g, b, a = img.split()
    a = ImageChops.multiply(a, plate)
    img = Image.merge("RGBA", (r, g, b, a))

    img = img.resize((OUT, OUT), Image.LANCZOS)
    out_path = os.path.join(os.path.dirname(__file__), "..", "app-icon.png")
    img.save(out_path)
    print(f"saved {os.path.abspath(out_path)}")


if __name__ == "__main__":
    main()
