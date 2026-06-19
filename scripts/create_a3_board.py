from pathlib import Path

from PIL import Image, ImageEnhance
from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import A3
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas


ROOT = Path(__file__).resolve().parents[1]
TMP = ROOT / "tmp" / "pdfs"
KEYFRAMES = TMP / "keyframes"
INTERACTION = TMP / "interaction"
OUTPUT = ROOT / "output" / "pdf"
OUTPUT.mkdir(parents=True, exist_ok=True)

PDF_PATH = OUTPUT / "Breath-Field-A3-Portrait-Exhibition-Board.pdf"
PAGE_W, PAGE_H = A3
M = 42

INK = HexColor("#4D4D4D")
BODY = HexColor("#666666")
MUTED = HexColor("#999999")
HAIRLINE = HexColor("#D2D2D2")
PAPER = HexColor("#FCFCFC")
SOFT = HexColor("#F5F5F6")
VIOLET = HexColor("#7666A4")

FONT_LIGHT = "/System/Library/Fonts/STHeiti Light.ttc"
FONT_MEDIUM = "/System/Library/Fonts/STHeiti Medium.ttc"
pdfmetrics.registerFont(TTFont("HeitiLight", FONT_LIGHT, subfontIndex=0))
pdfmetrics.registerFont(TTFont("HeitiMedium", FONT_MEDIUM, subfontIndex=0))


def prepare_crop(source: Path, destination: Path, ratio: float):
    image = Image.open(source).convert("RGB")
    w, h = image.size
    if w / h > ratio:
        crop_w = round(h * ratio)
        left = (w - crop_w) // 2
        image = image.crop((left, 0, left + crop_w, h))
    else:
        crop_h = round(w / ratio)
        top = (h - crop_h) // 2
        image = image.crop((0, top, w, top + crop_h))
    image = ImageEnhance.Contrast(image).enhance(1.04)
    image = ImageEnhance.Color(image).enhance(0.95)
    image.save(destination, quality=95)


def wrap(c, text, x, y, width, font_name, font_size, leading, color):
    c.setFillColor(color)
    c.setFont(font_name, font_size)
    line = ""
    rows = []
    for char in text:
        candidate = line + char
        if c.stringWidth(candidate, font_name, font_size) <= width:
            line = candidate
        else:
            rows.append(line)
            line = char
    if line:
        rows.append(line)
    for row in rows:
        c.drawString(x, y, row)
        y -= leading
    return y


def line_label(c, label, y, start=124):
    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 10.5)
    c.drawString(M, y, label)
    c.setStrokeColor(HAIRLINE)
    c.setLineWidth(0.65)
    c.line(start, y + 2, PAGE_W - M, y + 2)


def draw_arrow(c, x1, y, x2):
    c.setStrokeColor(HexColor("#B4B4B4"))
    c.setLineWidth(0.7)
    c.line(x1, y, x2, y)
    c.line(x2 - 4, y + 2.5, x2, y)
    c.line(x2 - 4, y - 2.5, x2, y)


def interaction_card(c, x, y, w, h, image_path, number, cn, en, detail):
    image_area_w = w * 0.47
    c.setFillColor(SOFT)
    c.roundRect(x, y, image_area_w, h, 2, fill=1, stroke=0)
    c.drawImage(
        str(image_path),
        x + 4,
        y + 6,
        image_area_w - 8,
        h - 12,
        preserveAspectRatio=True,
        anchor="c",
        mask="auto",
    )

    tx = x + image_area_w + 14
    c.setFillColor(INK)
    c.circle(tx + 10, y + h - 18, 10, fill=1, stroke=0)
    c.setFillColor(white)
    c.setFont("Helvetica-Bold", 7.5)
    c.drawCentredString(tx + 10, y + h - 20.6, number)

    c.setFillColor(INK)
    c.setFont("HeitiMedium", 14)
    c.drawString(tx, y + h - 46, cn)
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 7.5)
    c.drawString(tx, y + h - 61, en)
    wrap(c, detail, tx, y + h - 84, w - image_area_w - 14, "HeitiMedium", 8.4, 12.5, MUTED)


def make_board():
    hero_x, hero_y, hero_w, hero_h = M, 658, 494, 220
    side_x = hero_x + hero_w + 13
    side_w = PAGE_W - M - side_x
    side_h = (hero_h - 12) / 2

    main_frame = TMP / "layout-main.jpg"
    side_frame_a = TMP / "layout-side-a.jpg"
    side_frame_b = TMP / "layout-side-b.jpg"
    prepare_crop(KEYFRAMES / "start.jpg", main_frame, hero_w / hero_h)
    prepare_crop(KEYFRAMES / "world.jpg", side_frame_a, side_w / side_h)
    prepare_crop(KEYFRAMES / "summary.jpg", side_frame_b, side_w / side_h)

    c = canvas.Canvas(str(PDF_PATH), pagesize=A3)
    c.setTitle("息界 Breath Field - A3 Portrait Exhibition Board")
    c.setAuthor("Breath Field")
    c.setFillColor(PAPER)
    c.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)

    # Header: asymmetric editorial block.
    c.setFillColor(INK)
    c.setFont("HeitiMedium", 42)
    c.drawString(M, PAGE_H - 76, "息界")
    c.setFillColor(MUTED)
    c.setFont("Helvetica-Bold", 13)
    c.drawString(M + 112, PAGE_H - 61, "BREATH FIELD")
    c.setFont("Helvetica", 8)
    c.drawString(M + 112, PAGE_H - 76, "GENERATIVE MEDITATION / WEBGL SHADER / 2026")
    c.setStrokeColor(INK)
    c.setLineWidth(0.9)
    c.line(PAGE_W - M - 27, PAGE_H - 49, PAGE_W - M, PAGE_H - 49)

    # Two-column concept area.
    desc_y = PAGE_H - 118
    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 10.5)
    c.drawString(M, desc_y, "CONCEPT")
    description = (
        "缘起性空。宇宙万物如夜空中的张力，无限延展、彼此牵引；生命如一场又一场烟火，"
        "在聚合与消散之间短暂显现。《息界》以实时 Shader 构成流动光场，"
        "让目光、触控与呼吸成为画面的驱动力。"
    )
    wrap(c, description, M, desc_y - 23, 398, "HeitiMedium", 10.2, 16, BODY)
    c.setFillColor(INK)
    c.setFont("HeitiMedium", 14)
    c.drawString(476, desc_y - 2, "一呼一吸，一念之间。")
    c.setFillColor(VIOLET)
    c.setFont("HeitiMedium", 18)
    c.drawString(476, desc_y - 31, "一息，即一界。")
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 7.5)
    c.drawString(476, desc_y - 53, "GAZE · TOUCH · BREATH · AMBIENT SOUND")

    # Keyframe composition: one hero, two supporting frames.
    key_y = 900
    line_label(c, "KEY FRAMES", key_y)
    c.drawImage(
        str(main_frame),
        hero_x,
        hero_y,
        hero_w,
        hero_h,
        preserveAspectRatio=True,
        mask="auto",
    )
    c.drawImage(
        str(side_frame_a),
        side_x,
        hero_y + side_h + 12,
        side_w,
        side_h,
        preserveAspectRatio=True,
        mask="auto",
    )
    c.drawImage(
        str(side_frame_b),
        side_x,
        hero_y,
        side_w,
        side_h,
        preserveAspectRatio=True,
        mask="auto",
    )

    # Keyframe labels are aligned to image edges.
    c.setFillColor(INK)
    c.circle(hero_x + 11, hero_y - 18, 9, fill=1, stroke=0)
    c.setFillColor(white)
    c.setFont("Helvetica-Bold", 7.5)
    c.drawCentredString(hero_x + 11, hero_y - 20.3, "01")
    c.setFillColor(INK)
    c.setFont("HeitiMedium", 11)
    c.drawString(hero_x + 27, hero_y - 15.5, "启动 / AWAKEN")
    c.setFillColor(MUTED)
    c.setFont("HeitiMedium", 7.5)
    c.drawRightString(PAGE_W - M, hero_y - 15.5, "共振 / RESONATE    ·    回归 / RETURN")

    # Interaction flow: five distinct illustration-led cards on a strict grid.
    flow_y = 600
    line_label(c, "INTERACTION FLOW", flow_y, start=155)
    cards = [
        ("enter.png", "01", "进入", "ENTER", "选择眼动或触控。触碰屏幕，启动光场。"),
        ("calibrate.png", "02", "校准", "CALIBRATE", "自然看向中心，建立视线基准。"),
        ("breathe.png", "03", "呼吸", "BREATHE", "呼吸驱动光场扩张与缓慢回落。"),
        ("drift.png", "04", "漂移", "DRIFT", "目光改变中心；触控改变方向与张力。"),
        ("return.png", "05", "回归", "RETURN", "暂停或结束，光场收束回安静中心。"),
    ]

    gap = 13
    top_w = (PAGE_W - M * 2 - gap) / 2
    top_h = 148
    top_y = 422
    interaction_card(c, M, top_y, top_w, top_h, INTERACTION / cards[0][0], *cards[0][1:])
    interaction_card(c, M + top_w + gap, top_y, top_w, top_h, INTERACTION / cards[1][0], *cards[1][1:])
    draw_arrow(c, M + top_w - 4, top_y + top_h * 0.72, M + top_w + gap + 4)

    bottom_w = (PAGE_W - M * 2 - gap * 2) / 3
    bottom_h = 166
    bottom_y = 226
    for index in range(3):
        x = M + index * (bottom_w + gap)
        item = cards[index + 2]
        interaction_card(c, x, bottom_y, bottom_w, bottom_h, INTERACTION / item[0], *item[1:])
        if index < 2:
            draw_arrow(c, x + bottom_w - 4, bottom_y + bottom_h * 0.72, x + bottom_w + gap + 4)

    # A deliberate vertical handoff from calibration to breathing.
    handoff_x = M + top_w + gap + top_w / 2
    c.setStrokeColor(HexColor("#B4B4B4"))
    c.setLineWidth(0.7)
    c.line(handoff_x, top_y - 7, handoff_x, bottom_y + bottom_h + 12)
    c.line(handoff_x, bottom_y + bottom_h + 12, M + bottom_w / 2, bottom_y + bottom_h + 12)
    c.line(M + bottom_w / 2, bottom_y + bottom_h + 12, M + bottom_w / 2, bottom_y + bottom_h + 4)
    c.line(M + bottom_w / 2 - 3, bottom_y + bottom_h + 8, M + bottom_w / 2, bottom_y + bottom_h + 4)
    c.line(M + bottom_w / 2 + 3, bottom_y + bottom_h + 8, M + bottom_w / 2, bottom_y + bottom_h + 4)

    # Footer, separated from the content field.
    c.setStrokeColor(HAIRLINE)
    c.line(M, 172, PAGE_W - M, 172)
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 7.5)
    c.drawString(M, 151, "INPUT     GAZE / TOUCH / BREATH")
    c.drawString(M, 136, "OUTPUT   REAL-TIME GENERATIVE LIGHT FIELD")
    c.drawString(M, 121, "MEDIA     INTERACTIVE WEBGL + AMBIENT SOUND")
    c.drawRightString(PAGE_W - M, 151, "A3 PORTRAIT · 297 × 420 MM")
    c.setFont("HeitiMedium", 7.5)
    c.drawRightString(PAGE_W - M, 136, "息界 / BREATH FIELD")
    c.setFillColor(INK)
    c.rect(PAGE_W - M - 35, 118, 5, 5, fill=1, stroke=0)
    c.setFillColor(VIOLET)
    c.rect(PAGE_W - M - 27, 118, 5, 5, fill=1, stroke=0)

    c.showPage()
    c.save()


if __name__ == "__main__":
    make_board()
    print(PDF_PATH)
