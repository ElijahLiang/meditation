from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "demo" / "titles"
OUTPUT.mkdir(parents=True, exist_ok=True)

WIDTH = 1920
HEIGHT = 1080
FONT_PATH = "/System/Library/Fonts/STHeiti Medium.ttc"


def font(size):
    return ImageFont.truetype(FONT_PATH, size=size)


def centered(draw, text, typeface, y, fill, stroke_width=0, stroke_fill=None):
    bounds = draw.textbbox((0, 0), text, font=typeface, stroke_width=stroke_width)
    text_width = bounds[2] - bounds[0]
    draw.text(
        ((WIDTH - text_width) / 2, y),
        text,
        font=typeface,
        fill=fill,
        stroke_width=stroke_width,
        stroke_fill=stroke_fill,
    )


def save_with_shadow(name, painter):
    foreground = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    painter(ImageDraw.Draw(foreground))

    alpha = foreground.getchannel("A")
    shadow = Image.new("RGBA", foreground.size, (0, 0, 0, 0))
    shadow.putalpha(alpha.filter(ImageFilter.GaussianBlur(14)))
    shadow_color = Image.new("RGBA", foreground.size, (0, 0, 0, 170))
    shadow = Image.composite(shadow_color, shadow, shadow)

    result = Image.alpha_composite(shadow, foreground)
    result.save(OUTPUT / name, optimize=True)


def paint_title(draw):
    title_font = font(112)
    english_font = font(25)
    title = "息界"
    english = "B R E A T H   F I E L D"

    title_bounds = draw.textbbox((0, 0), title, font=title_font)
    english_bounds = draw.textbbox((0, 0), english, font=english_font)
    right = WIDTH - 116

    draw.text(
        (right - (title_bounds[2] - title_bounds[0]), 72),
        title,
        font=title_font,
        fill=(248, 244, 236, 248),
    )
    draw.text(
        (right - (english_bounds[2] - english_bounds[0]), 205),
        english,
        font=english_font,
        fill=(188, 231, 232, 210),
    )


def paint_line(text):
    def painter(draw):
        centered(
            draw,
            text,
            font(112),
            452,
            (248, 244, 236, 248),
            stroke_width=1,
            stroke_fill=(255, 255, 255, 100),
        )

    return painter


def paint_final(draw):
    draw.rectangle((0, 0, WIDTH, HEIGHT), fill=(2, 3, 9, 175))
    centered(draw, "一息即一界", font(126), 405, (248, 244, 236, 252))
    centered(
        draw,
        "BREATH FIELD · GENERATIVE MEDITATION",
        font(25),
        575,
        (188, 231, 232, 220),
    )


save_with_shadow("title.png", paint_title)
save_with_shadow("breath.png", paint_line("一呼一吸"))
save_with_shadow("thought.png", paint_line("一念之间"))
save_with_shadow("world.png", paint_line("一叶一世界"))
save_with_shadow("final.png", paint_final)
