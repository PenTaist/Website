"""Génère avatar, og-image, icônes PWA, apple-touch-icon et favicon.ico depuis assets-src/avatar.jpg (Pillow)."""
import json
import subprocess
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "assets" / "img"
SOURCE = ROOT / "assets-src" / "avatar.jpg"
DATA = json.loads((ROOT / "data" / "portfolio.json").read_text(encoding="utf-8"))

BG = (14, 11, 10)
ACCENT = (255, 77, 31)
CREAM = (245, 234, 222)
HEAD_BOX = (60, 20, 500, 460)


def font(style, size):
    try:
        path = subprocess.run(["fc-match", "-f", "%{file}", style], capture_output=True, text=True).stdout
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default(size)


def rgb_split(img, offset):
    r, g, b = img.split()
    r = ImageChops.offset(r, -offset, 0)
    b = ImageChops.offset(b, offset, 0)
    return Image.merge("RGB", (r, g, b))


def rounded(img, radius_ratio):
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, *img.size), radius=int(img.size[0] * radius_ratio), fill=255)
    out = Image.new("RGBA", img.size, (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    return out


def save_png(img, path):
    img.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG).save(path, optimize=True)


def og_image(avatar):
    w, h = 1200, 630
    img = Image.new("RGB", (w, h), BG)
    draw = ImageDraw.Draw(img)
    for y in range(0, h, 4):
        draw.line([(0, y), (w, y)], fill=(20, 16, 14))

    side = 520
    face = rgb_split(avatar.resize((side, side), Image.LANCZOS), 6)
    fade = Image.new("L", (side, side), 0)
    fd = ImageDraw.Draw(fade)
    for x in range(side):
        fd.line([(x, 0), (x, side)], fill=min(255, int(255 * x / 160)))
    img.paste(face, (w - side - 30, (h - side) // 2), fade)

    name = DATA["profile"]["name"].upper()
    big = font("sans:black", 150)
    for dx, color in ((-5, (255, 40, 40)), (5, (255, 190, 60))):
        draw.text((70 + dx, 170), name, font=big, fill=color)
    draw.text((70, 170), name, font=big, fill=CREAM)
    draw.rectangle((70, 380, 70 + 26, 380 + 26), fill=ACCENT)
    draw.text((112, 372), DATA["profile"]["role"], font=font("monospace:bold", 40), fill=CREAM)
    draw.text((72, 520), "pentaist.fr // portfolio + mini-jeux", font=font("monospace", 28), fill=(170, 150, 136))
    img.save(OUT / "og-image.jpg", quality=86, optimize=True, progressive=True)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    avatar = Image.open(SOURCE).convert("RGB")
    head = avatar.crop(HEAD_BOX)

    for size in (480, 240):
        resized = avatar.resize((size, size), Image.LANCZOS)
        resized.save(OUT / f"avatar-{size}.webp", quality=82, method=6)
        resized.save(OUT / f"avatar-{size}.jpg", quality=84, optimize=True, progressive=True)

    og_image(avatar)
    save_png(rounded(head.resize((192, 192), Image.LANCZOS), 0.22), OUT / "icon-192.png")
    save_png(rounded(head.resize((512, 512), Image.LANCZOS), 0.22), OUT / "icon-512.png")
    save_png(head.resize((512, 512), Image.LANCZOS), OUT / "icon-maskable.png")
    save_png(head.resize((180, 180), Image.LANCZOS), OUT / "apple-touch-icon.png")

    favicon = rounded(head.resize((256, 256), Image.LANCZOS).filter(ImageFilter.UnsharpMask(2, 120)), 0.25)
    favicon.save(ROOT / "public" / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    save_png(favicon.resize((96, 96), Image.LANCZOS), OUT / "favicon-96.png")
    print(f"✔ Images générées dans {OUT}")


if __name__ == "__main__":
    main()
