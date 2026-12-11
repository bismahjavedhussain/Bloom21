"""Draws a realistic (made-up) Pakistani lab report as a PNG, for testing report reading.
    python -I tests/fixtures/make_report.py tests/fixtures/lab-report.png
    python -I tests/fixtures/make_report.py tests/fixtures/lab-report-iron.png iron
The values are fixed so tests know the right answers: TSH 8.2 (high), Free T4 1.1, Hb 10.4 (low),
WBC 7.8, Platelets 250; the "iron" page: Serum ferritin 8 (low), Serum iron 35 (low).
Patient and lab names are invented."""
import sys
from PIL import Image, ImageDraw, ImageFont

out = sys.argv[1] if len(sys.argv) > 1 else "lab-report.png"
iron = len(sys.argv) > 2 and sys.argv[2] == "iron"
W, H = 1240, 1754  # A4 at 150 dpi
img = Image.new("RGB", (W, H), "white")
d = ImageDraw.Draw(img)


def font(size, bold=False):
    for name in (["arialbd.ttf", "Arial Bold.ttf"] if bold else ["arial.ttf", "Arial.ttf"]):
        for base in ("C:/Windows/Fonts/", "/Library/Fonts/", "/usr/share/fonts/truetype/msttcorefonts/"):
            try:
                return ImageFont.truetype(base + name, size)
            except OSError:
                pass
    return ImageFont.load_default()


big, mid, small, bold = font(40, True), font(26), font(22), font(26, True)
d.rectangle([0, 0, W, 150], fill=(22, 72, 120))
d.text((60, 40), "CITY DIAGNOSTIC LABORATORY", fill="white", font=big)
d.text((60, 100), "Main Boulevard, Gulberg, Lahore  |  Reports are valid with the lab seal", fill="white", font=small)

y = 190
for label, value in [("Patient:", "Baby Test Child"), ("Age / Sex:", "6 months / Male"), ("Referred by:", "Dr. Children's OPD"),
                     ("Sample date:", "03-Nov-2026"), ("Report date:", "04-Nov-2026"), ("Lab No:", "CDL-2611-0457")]:
    d.text((60, y), label, fill="black", font=bold)
    d.text((300, y), value, fill="black", font=mid)
    y += 42


def table(title, rows, y):
    d.text((60, y), title, fill=(22, 72, 120), font=big)
    y += 64
    cols = [60, 470, 640, 820, 1110]
    d.rectangle([50, y - 6, W - 50, y + 40], fill=(232, 238, 246))
    for x, h in zip(cols, ["Test", "Result", "Unit", "Reference range", "Flag"]):
        d.text((x, y), h, fill="black", font=bold)
    y += 56
    for name, val, unit, rng, flag in rows:
        d.text((cols[0], y), name, fill="black", font=mid)
        d.text((cols[1], y), val, fill="black", font=bold if flag else mid)
        d.text((cols[2], y), unit, fill="black", font=mid)
        d.text((cols[3], y), rng, fill="black", font=mid)
        d.text((cols[4], y), flag, fill=(170, 20, 20), font=bold)
        d.line([50, y + 40, W - 50, y + 40], fill=(210, 210, 210), width=1)
        y += 52
    return y + 30


if iron:
    y = table("IRON STUDIES", [
        ("Serum ferritin", "8", "ng/mL", "12 - 150", "L"),
        ("Serum iron", "35", "ug/dL", "50 - 120", "L"),
    ], y + 30)
    d.text((60, y + 20), "Comments: Low iron stores. Please correlate with haemoglobin.", fill="black", font=small)
else:
    y = table("THYROID FUNCTION TEST", [
        ("TSH", "8.2", "mIU/L", "0.7 - 6.4", "H"),
        ("Free T4", "1.1", "ng/dL", "0.9 - 1.7", ""),
    ], y + 30)
    y = table("COMPLETE BLOOD COUNT (CBC)", [
        ("Haemoglobin (Hb)", "10.4", "g/dL", "11.0 - 14.0", "L"),
        ("Total WBC count", "7.8", "x10^3/uL", "6.0 - 17.5", ""),
        ("Platelet count", "250", "x10^3/uL", "150 - 450", ""),
    ], y)
    d.text((60, y + 20), "Comments: Please correlate clinically. Repeat TSH in 4-6 weeks if advised by the physician.", fill="black", font=small)
d.text((60, H - 120), "Electronically verified. Consultant Pathologist", fill=(90, 90, 90), font=small)
img.save(out)
print("wrote", out, img.size)
