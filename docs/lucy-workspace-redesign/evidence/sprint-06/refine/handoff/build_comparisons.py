#!/usr/bin/env python3
"""Build readable side-by-side comparison PNGs from refinement captures."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path("/workspace/docs/lucy-workspace-redesign/evidence/sprint-06/refine")
CAP = ROOT / "captures"
OUT = ROOT / "handoff" / "comparisons"
OUT.mkdir(parents=True, exist_ok=True)

FONT = "/usr/share/fonts/truetype/macos/Inter-Bold.ttf"
REG = "/usr/share/fonts/truetype/macos/Inter-Regular.ttf"


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT if bold else REG, size)


def paste_row(title: str, items: list[tuple[str, Path]], dest: Path, phone: bool) -> None:
    images = [(label, Image.open(path).convert("RGB")) for label, path in items]
    gap = 24
    pad = 28
    label_h = 36
    title_h = 52
    if phone:
        target_w = 390
        target_h = 844
    else:
        target_w = 720
        target_h = 450
    scaled = []
    for label, im in images:
        im = im.resize((target_w, target_h), Image.Resampling.LANCZOS)
        scaled.append((label, im))
    width = pad * 2 + target_w * len(scaled) + gap * (len(scaled) - 1)
    height = pad * 2 + title_h + label_h + target_h
    canvas = Image.new("RGB", (width, height), "#f4efe6")
    draw = ImageDraw.Draw(canvas)
    draw.text((pad, 16), title, fill="#1c1915", font=font(22, True))
    x = pad
    y = pad + title_h
    for label, im in scaled:
        draw.text((x, y), label, fill="#1c1915", font=font(16, True))
        canvas.paste(im, (x, y + label_h))
        x += target_w + gap
    canvas.save(dest, optimize=True)
    print(dest.name, canvas.size)


def main() -> None:
    for lang in ("en", "tr"):
        paste_row(
            f"First screens · {lang.upper()} · 1440 × 900",
            [
                ("A · Artifact Desk", CAP / f"a-home-{lang}-1440.png"),
                ("B · Creative Stage", CAP / f"b-home-{lang}-1440.png"),
                ("C · Open Studio", CAP / f"c-home-{lang}-1440.png"),
            ],
            OUT / f"compare-home-{lang}-1440.png",
            False,
        )
        paste_row(
            f"Mobile first viewport · {lang.upper()} · 390 × 844",
            [
                ("A · Artifact Desk", CAP / f"a-home-{lang}-390.png"),
                ("B · Creative Stage", CAP / f"b-home-{lang}-390.png"),
                ("C · Open Studio", CAP / f"c-home-{lang}-390.png"),
            ],
            OUT / f"compare-home-{lang}-390.png",
            True,
        )
    for state, title in (
        ("composer", "Composer"),
        ("work", "Email editing · block selected"),
        ("copy", "Email editing · copy changed"),
        ("image", "Email editing · image changed"),
        ("preview", "Preview result"),
        ("saved", "Saved version · return path"),
        ("customers", "Direct customer access"),
        ("review", "Material edit to review"),
    ):
        for lang in ("en", "tr"):
            paste_row(
                f"{title} · {lang.upper()} · 1440 × 900",
                [
                    ("A · Artifact Desk", CAP / f"a-{state}-{lang}-1440.png"),
                    ("C · Open Studio", CAP / f"c-{state}-{lang}-1440.png"),
                ],
                OUT / f"compare-{state}-{lang}-1440.png",
                False,
            )
            paste_row(
                f"{title} · {lang.upper()} · 390 × 844",
                [
                    ("A · Artifact Desk", CAP / f"a-{state}-{lang}-390.png"),
                    ("C · Open Studio", CAP / f"c-{state}-{lang}-390.png"),
                ],
                OUT / f"compare-{state}-{lang}-390.png",
                True,
            )


if __name__ == "__main__":
    main()
