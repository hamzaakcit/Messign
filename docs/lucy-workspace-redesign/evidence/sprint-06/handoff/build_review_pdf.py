#!/usr/bin/env python3
"""Build the Sprint 06 owner visual-review PDF from existing renders."""

from pathlib import Path

import pymupdf

ROOT = Path("/workspace/docs/lucy-workspace-redesign/evidence/sprint-06")
HANDOFF = ROOT / "handoff"
OUT = HANDOFF / "Sprint-06-visual-review.pdf"

PAGE = pymupdf.paper_rect("a3-l")
MARGIN = 28
INK = (0.08, 0.13, 0.20)
MUTED = (0.23, 0.29, 0.38)
FONT_REG = "/usr/share/fonts/truetype/macos/Inter-Regular.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/macos/Inter-Bold.ttf"


def new_page(doc: pymupdf.Document) -> pymupdf.Page:
    page = doc.new_page(width=PAGE.width, height=PAGE.height)
    page.insert_font(fontname="inter", fontfile=FONT_REG)
    page.insert_font(fontname="interb", fontfile=FONT_BOLD)
    return page


def add_text(page: pymupdf.Page, text: str, y: float, size: float = 12, color=INK, bold: bool = False) -> float:
    font = "interb" if bold else "inter"
    page.insert_text((MARGIN, y), text, fontsize=size, fontname=font, color=color)
    return y + size + 6


def add_wrapped(page: pymupdf.Page, text: str, y: float, size: float = 12, color=INK, width: float | None = None) -> float:
    rect = pymupdf.Rect(MARGIN, y, PAGE.width - MARGIN if width is None else MARGIN + width, y + 220)
    leftover = page.insert_textbox(rect, text, fontsize=size, fontname="inter", color=color, align=0)
    used = 220 - leftover if leftover >= 0 else 220
    return y + used + 8


def fit_image(page: pymupdf.Page, path: Path, box: pymupdf.Rect, align_top: bool = True) -> None:
    pix = pymupdf.Pixmap(str(path))
    scale = min(box.width / pix.width, box.height / pix.height)
    w = pix.width * scale
    h = pix.height * scale
    x = box.x0
    y = box.y0 if align_top else box.y0 + (box.height - h) / 2
    page.insert_image(pymupdf.Rect(x, y, x + w, y + h), filename=str(path), keep_proportion=True)


def comparison_page(doc: pymupdf.Document, title: str, files: list[tuple[str, str]], phone: bool) -> None:
    page = new_page(doc)
    add_text(page, title, 48, 18, bold=True)
    add_text(page, "Same synthetic task. Same viewport. Close-ups follow later in this PDF.", 72, 11, MUTED)
    gap = 14
    top = 96
    usable_w = PAGE.width - (MARGIN * 2) - (gap * 2)
    col_w = usable_w / 3
    max_h = PAGE.height - top - MARGIN
    for i, (label, filename) in enumerate(files):
        x = MARGIN + i * (col_w + gap)
        page.insert_text((x, top), label, fontsize=12, fontname="interb", color=INK)
        img_top = top + 18
        if phone:
            img_w = min(col_w, 250)
            img_h = img_w * (844 / 390)
            if img_h > max_h - 16:
                img_h = max_h - 16
                img_w = img_h * (390 / 844)
            box = pymupdf.Rect(x, img_top, x + img_w, img_top + img_h)
        else:
            img_h = col_w * (900 / 1440)
            box = pymupdf.Rect(x, img_top, x + col_w, img_top + img_h)
        fit_image(page, ROOT / filename, box)


def closeup_page(doc: pymupdf.Document, title: str, filename: Path, note: str) -> None:
    page = new_page(doc)
    add_text(page, title, 48, 18, bold=True)
    add_text(page, note, 72, 11, MUTED)
    box = pymupdf.Rect(MARGIN, 92, PAGE.width - MARGIN, PAGE.height - MARGIN)
    fit_image(page, filename, box)


def mobile_closeup_page(doc: pymupdf.Document, title: str, files: list[tuple[str, Path]]) -> None:
    page = new_page(doc)
    add_text(page, title, 48, 18, bold=True)
    add_text(page, "Crops of the original 390×844 renders. The directions were not redesigned.", 72, 11, MUTED)
    gap = 18
    top = 96
    usable_w = PAGE.width - (MARGIN * 2) - (gap * 2)
    col_w = usable_w / 3
    max_h = PAGE.height - top - MARGIN - 18
    for i, (label, path) in enumerate(files):
        x = MARGIN + i * (col_w + gap)
        page.insert_text((x, top), label, fontsize=12, fontname="interb", color=INK)
        img = pymupdf.Pixmap(str(path))
        img_w = min(col_w, 280)
        img_h = img_w * (img.height / img.width)
        if img_h > max_h:
            img_h = max_h
            img_w = img_h * (img.width / img.height)
        box = pymupdf.Rect(x, top + 18, x + img_w, top + 18 + img_h)
        fit_image(page, path, box)


def main() -> None:
    doc = pymupdf.open()

    cover = new_page(doc)
    y = MARGIN + 24
    y = add_text(cover, "Sprint 06 owner visual-review handoff", y, 24, bold=True)
    y = add_wrapped(cover, "Creative Directions & Visual Prototypes. No direction is selected. Sprint 07 has not started.", y, 13)
    y = add_wrapped(cover, "Directions: A Artifact Desk, B Command Floor, C Open Studio. Same synthetic task. Same viewport sizes: desktop 1440×900 and mobile 390×844.", y, 13)
    y = add_wrapped(cover, "This PDF places A, B, and C side by side for each captured state. Readable close-ups follow the comparison pages. Original full-resolution renders are in the accompanying ZIP.", y, 13)
    y = add_text(cover, "Synthetic content", y + 8, 16, bold=True)
    y = add_wrapped(cover, "Brand: Lilyana. Audience: returning customers. Channel: email. Winter email draft EM-204, abandoned-cart journey JN-118, weekend campaign CP-044. Customers Ayşe K. and Deniz M. are invented names. The email hero is a CSS illustration labeled “Illustrative email preview” or the Turkish equivalent. It is not a generated image, a customer asset, or a live email render.", y, 12)
    y = add_text(cover, "Prototype-only behavior", y + 4, 16, bold=True)
    y = add_wrapped(cover, "These are isolated HTML prototypes. Clicks change prototype state only. They do not prove persistence, provider integration, sending, approval safety, or accessibility. Unavailable capabilities are labeled Later or Proposed. They are not live product links. Send stays disabled. Approve and Send remain separate. A material audience change returns the approved weekend campaign to review.", y, 12)
    y = add_text(cover, "What was not tested", y + 4, 16, bold=True)
    y = add_wrapped(cover, "Prototype text pairs were measured earlier against 4.5:1. Keyboard, screen reader, zoom, reduced-motion rendering, and participant research were not performed. This handoff does not claim those tests.", y, 12)
    y = add_wrapped(cover, "Direct record access is shown through the Customers state. Journeys and Campaigns exist in the prototype, but they were not separately rendered for this export.", y, 12)
    add_wrapped(cover, "A recommendation for A was recorded earlier as a recommendation only. This handoff does not select a direction.", y, 12)

    states = [
        ("First screens", "home"),
        ("Composer", "composer"),
        ("Editable email", "work"),
        ("Direct record access · Customers", "customers"),
        ("Material edit returned to review", "review"),
    ]
    langs = [("English", "en"), ("Turkish", "tr")]
    views = [("desktop 1440×900", "1440", False), ("mobile 390×844", "390", True)]
    for state_label, state in states:
        for lang_label, lang in langs:
            for view_label, view, phone in views:
                files = [
                    ("A · Artifact Desk", f"a-{state}-{lang}-{view}.png"),
                    ("B · Command Floor", f"b-{state}-{lang}-{view}.png"),
                    ("C · Open Studio", f"c-{state}-{lang}-{view}.png"),
                ]
                comparison_page(doc, f"{state_label} · {lang_label} · {view_label}", files, phone)

    closeups = HANDOFF / "closeups"
    for state_label, key in [
        ("first screen", "home"),
        ("composer", "composer"),
        ("editable email", "work"),
        ("Customers", "customers"),
        ("review after material edit", "review"),
    ]:
        for direction, name in [("A", "a"), ("B", "b"), ("C", "c")]:
            closeup_page(
                doc,
                f"Close-up · {direction} {state_label} · English desktop",
                closeups / f"{name}-{key}-en.png",
                "Crop of the original render. The direction was not redesigned.",
            )

    mobile_closeup_page(
        doc,
        "Close-up · Turkish mobile first screens",
        [
            ("A", closeups / "a-home-tr-mobile.png"),
            ("B", closeups / "b-home-tr-mobile.png"),
            ("C", closeups / "c-home-tr-mobile.png"),
        ],
    )
    mobile_closeup_page(
        doc,
        "Close-up · Turkish mobile composer",
        [
            ("A", closeups / "a-composer-tr-mobile.png"),
            ("B", closeups / "b-composer-tr-mobile.png"),
            ("C", closeups / "c-composer-tr-mobile.png"),
        ],
    )
    mobile_closeup_page(
        doc,
        "Close-up · Turkish mobile review after material edit",
        [
            ("A", closeups / "a-review-tr-mobile.png"),
            ("B", closeups / "b-review-tr-mobile.png"),
            ("C", closeups / "c-review-tr-mobile.png"),
        ],
    )

    assess = new_page(doc)
    y = MARGIN + 24
    y = add_text(assess, "Candid assessment", y, 22, bold=True)
    y = add_wrapped(assess, "A · Artifact Desk. Strongest: the unfinished email and its draft state are visible on the first screen, and Customers, Journeys, and Campaigns stay in the rail. Weakest: the home leaves unused space under the artifact, and the rail becomes long once later destinations are listed. On mobile, Menu hides the rail, so record access is one step away.", y, 13)
    y = add_wrapped(assess, "B · Command Floor. Strongest: a returning operator can resume, review, and open Customers from the queue and top bar without a conversation. Weakest: first use is less obvious, the dark floor still has a large empty field, and mobile destinations sit behind Menu. Turkish queue labels wrap, but they remain readable in the captures.", y, 13)
    y = add_wrapped(assess, "C · Open Studio. Strongest: conversation and artifact are visible together from the first desktop screen. Weakest: Customers sit behind Records, and on the 390px home the artifact falls below the first screen. The studio is clear once the task is open; it is less of a workspace map.", y, 13)
    y = add_wrapped(assess, "A recommendation for A was recorded earlier as a recommendation only. This handoff does not select a direction. The three directions are not merged.", y, 13)
    add_wrapped(assess, "The ZIP contains the original full-resolution renders, including the additional 1280, 768, 320, and brand-hidden captures. Close-ups in this PDF are crops of those originals.", y, 12, MUTED)

    doc.save(OUT, deflate=True, deflate_images=True, garbage=4)
    print(f"wrote {OUT} pages={doc.page_count}")


if __name__ == "__main__":
    main()
