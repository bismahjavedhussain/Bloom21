"""Writes two test PDFs of the same made-up lab report (values as in make_report.py):
  lab-report.pdf       a digital PDF with real text, like the ones labs send on WhatsApp
  lab-report-scan.pdf  a picture-only PDF (like a scan), which has no text to read
    python -I tests/fixtures/make_report_pdf.py tests/fixtures
No libraries needed for the text PDF (it is written by hand); the scan uses PIL and lab-report.png."""
import os
import sys

out_dir = sys.argv[1] if len(sys.argv) > 1 else "."
LINES = [
    (18, "CITY DIAGNOSTIC LABORATORY"),
    (10, "Main Boulevard, Gulberg, Lahore"),
    (11, "Patient: Baby Test Child    Age/Sex: 6 months / Male"),
    (11, "Sample date: 03-Nov-2026    Report date: 04-Nov-2026    Lab No: CDL-2611-0457"),
    (14, "THYROID FUNCTION TEST"),
    (11, "Test                 Result    Unit       Reference range   Flag"),
    (11, "TSH                  8.2       mIU/L      0.7 - 6.4         H"),
    (11, "Free T4              1.1       ng/dL      0.9 - 1.7"),
    (14, "COMPLETE BLOOD COUNT (CBC)"),
    (11, "Haemoglobin (Hb)     10.4      g/dL       11.0 - 14.0       L"),
    (11, "Total WBC count      7.8       x10^3/uL   6.0 - 17.5"),
    (11, "Platelet count       250       x10^3/uL   150 - 450"),
    (10, "Comments: Please correlate clinically. Repeat TSH in 4-6 weeks if advised by the physician."),
]


def esc(s):
    return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


content = ["BT"]
y = 800
for size, text in LINES:
    y -= size + 14
    content.append(f"/F1 {size} Tf 1 0 0 1 50 {y} Tm ({esc(text)}) Tj")
content.append("ET")
stream = "\n".join(content).encode("latin-1")
objs = [
    b"<< /Type /Catalog /Pages 2 0 R >>",
    b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    b"<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>",
    b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
]
pdf = bytearray(b"%PDF-1.4\n")
offsets = []
for i, o in enumerate(objs, 1):
    offsets.append(len(pdf))
    pdf += f"{i} 0 obj\n".encode() + o + b"\nendobj\n"
xref = len(pdf)
pdf += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
for off in offsets:
    pdf += f"{off:010d} 00000 n \n".encode()
pdf += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
with open(os.path.join(out_dir, "lab-report.pdf"), "wb") as f:
    f.write(pdf)
print("wrote lab-report.pdf", len(pdf), "bytes")

try:
    from PIL import Image
    img = Image.open(os.path.join(out_dir, "lab-report.png")).convert("RGB")
    img.save(os.path.join(out_dir, "lab-report-scan.pdf"), "PDF", resolution=150)
    print("wrote lab-report-scan.pdf (one page, colour JPEG inside)")
    # A black-and-white, fax-style scan (how many office scanners save pages).
    img.convert("1").save(os.path.join(out_dir, "lab-report-scan-bw.pdf"), "PDF", resolution=150)
    print("wrote lab-report-scan-bw.pdf (one page, 1-bit)")
    # Two pages: the report, then an iron-studies page (needs lab-report-iron.png from make_report.py ... iron).
    iron_png = os.path.join(out_dir, "lab-report-iron.png")
    if os.path.exists(iron_png):
        img.save(os.path.join(out_dir, "lab-report-scan-2p.pdf"), "PDF", resolution=150, save_all=True,
                 append_images=[Image.open(iron_png).convert("RGB")])
        print("wrote lab-report-scan-2p.pdf (two pages)")
except Exception as e:  # PIL missing or no PNG yet: the scan fixtures are optional
    print("skipped the scan PDFs:", e)

# A PDF with one empty page: no text and no picture (the only kind Sage can't read).
blank = (b"%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"
         b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>\nendobj\n")
xref = len(blank)
offsets = [blank.index(f"{i} 0 obj".encode()) for i in (1, 2, 3)]
blank += b"xref\n0 4\n0000000000 65535 f \n" + b"".join(f"{o:010d} 00000 n \n".encode() for o in offsets)
blank += f"trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
with open(os.path.join(out_dir, "blank.pdf"), "wb") as f:
    f.write(blank)
print("wrote blank.pdf")
