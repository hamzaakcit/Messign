#!/usr/bin/env python3
"""Build the Sprint 06 refinement owner visual-review PDF."""

from pathlib import Path

import pymupdf

ROOT = Path("/workspace/docs/lucy-workspace-redesign/evidence/sprint-06/refine")
CAP = ROOT / "captures"
COMP = ROOT / "handoff" / "comparisons"
OUT = ROOT / "handoff" / "Sprint-06-refinement-visual-review.pdf"

PAGE = pymupdf.paper_rect("a3-l")
MARGIN = 28
INK = (0.11, 0.10, 0.08)
MUTED = (0.36, 0.33, 0.28)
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


def add_wrapped(page: pymupdf.Page, text: str, y: float, size: float = 12, color=INK, height: float = 160) -> float:
    rect = pymupdf.Rect(MARGIN, y, PAGE.width - MARGIN, y + height)
    leftover = page.insert_textbox(rect, text, fontsize=size, fontname="inter", color=color, align=0)
    used = height - leftover if leftover >= 0 else height
    return y + used + 8


def fit_image(page: pymupdf.Page, path: Path, box: pymupdf.Rect) -> None:
    pix = pymupdf.Pixmap(str(path))
    scale = min(box.width / pix.width, box.height / pix.height)
    w = pix.width * scale
    h = pix.height * scale
    page.insert_image(pymupdf.Rect(box.x0, box.y0, box.x0 + w, box.y0 + h), filename=str(path), keep_proportion=True)


def image_page(doc: pymupdf.Document, title: str, path: Path, note: str) -> None:
    page = new_page(doc)
    add_text(page, title, 46, 18, bold=True)
    add_text(page, note, 70, 11, MUTED)
    fit_image(page, path, pymupdf.Rect(MARGIN, 88, PAGE.width - MARGIN, PAGE.height - MARGIN))


def pair_page(doc: pymupdf.Document, title: str, left: Path, right: Path, left_label: str, right_label: str, note: str) -> None:
    page = new_page(doc)
    add_text(page, title, 46, 18, bold=True)
    add_text(page, note, 70, 11, MUTED)
    gap = 16
    top = 96
    col_w = (PAGE.width - MARGIN * 2 - gap) / 2
    page.insert_text((MARGIN, top), left_label, fontsize=12, fontname="interb", color=INK)
    page.insert_text((MARGIN + col_w + gap, top), right_label, fontsize=12, fontname="interb", color=INK)
    fit_image(page, left, pymupdf.Rect(MARGIN, top + 16, MARGIN + col_w, PAGE.height - MARGIN))
    fit_image(page, right, pymupdf.Rect(MARGIN + col_w + gap, top + 16, PAGE.width - MARGIN, PAGE.height - MARGIN))


def main() -> None:
    doc = pymupdf.open()
    page = new_page(doc)
    y = 56
    y = add_text(page, "Sprint 06 visual refinement", y, 28, bold=True)
    y = add_text(page, "Creative Directions & Visual Prototypes · owner review package", y, 14, MUTED)
    y = add_wrapped(
        page,
        "This package continues Sprint 06. It does not start Sprint 07. No direction is selected. "
        "A, B, and C were redesigned as first screens for the same fictional Lilyana task. "
        "After that comparison, A and C were developed through composer, email editing, direct customer access, and material-edit-to-review. "
        "That working choice is not an owner selection.",
        y + 8,
        13,
        height=90,
    )
    y = add_wrapped(
        page,
        "Synthetic content: Lilyana, returning customers, email, winter draft EM-204, abandoned-cart journey JN-118, weekend campaign CP-044, Ayşe K., Deniz M. "
        "Campaign photographs are original fictional artwork generated for this prototype. "
        "All interaction is labeled prototype or simulated. Nothing here sends, schedules, or writes to the live product.",
        y,
        13,
        height=90,
    )
    y = add_wrapped(
        page,
        "Not performed: keyboard, screen-reader, zoom, reduced-motion, and participant sessions. "
        "Unavailable capabilities are listed separately and are not shown as long Later lists on the working screen.",
        y,
        13,
        height=70,
    )

    for lang, label in (("en", "English"), ("tr", "Turkish")):
        image_page(doc, f"First screens side by side · {label} · desktop", COMP / f"compare-home-{lang}-1440.png", "Same task. Same viewport. Full-resolution renders follow.")
        image_page(doc, f"Mobile first-viewport review · {label} · 390 × 844", COMP / f"compare-home-{lang}-390.png", "Each mobile first screen must show the unfinished artifact or a meaningful preview and the primary action.")
        for direction, name in (("a", "A · Artifact Desk"), ("b", "B · Creative Stage"), ("c", "C · Open Studio")):
            image_page(doc, f"{name} first screen · {label} · 1440 × 900", CAP / f"{direction}-home-{lang}-1440.png", "Full-resolution desktop render.")
            image_page(doc, f"{name} first screen · {label} · 390 × 844", CAP / f"{direction}-home-{lang}-390.png", "Full-resolution mobile first viewport.")

    page = new_page(doc)
    y = 52
    y = add_text(page, "First-screen critique", y, 22, bold=True)
    y = add_wrapped(page, "A · Artifact Desk. Strongest returning-user desk. The unfinished email, draft state, and Resume action are immediate. Lucy’s note names the mismatch between the photograph and the first line, and offers a specific replacement. Customers, Journeys, and Campaigns stay in a compact rail. Weakest: the desk metaphor can feel quieter than a studio, and the rail still occupies a permanent column.", y, 12, height=110)
    y = add_wrapped(page, "B · Creative Stage. Reconsidered so the campaign and Lucy’s decision share the first screen. The email is the lit object; Lucy’s suggested line sits beside it. Records remain in the top bar. Weakest: the dark stage still reads as an operator floor, conversation is thinner than C, and the command line is secondary rather than a true studio.", y, 12, height=110)
    y = add_wrapped(page, "C · Open Studio. Preserves conversation and artifact as partners. Lucy’s suggested edit sits in the conversation, and the email remains visible. On mobile, the preview and Resume action lead. Weakest: the conversation column still has open space on desktop, and the first screen is less compact than A.", y, 12, height=110)
    y = add_wrapped(page, "Working choice for flow development: A and C. B remains a first-screen candidate. This is not an owner selection.", y, 12, height=50)

    for lang, label in (("en", "English"), ("tr", "Turkish")):
        for state, title in (
            ("composer", "Composer"),
            ("work", "Email editing · selected block"),
            ("copy", "Email editing · copy changed"),
            ("image", "Email editing · image changed"),
            ("preview", "Preview result"),
            ("saved", "Saved version"),
            ("customers", "Direct customer access"),
            ("review", "Material edit to review"),
        ):
            image_page(
                doc,
                f"{title} · {label} · desktop",
                COMP / f"compare-{state}-{lang}-1440.png",
                "A and C. Simulated interaction. Same synthetic task. Full-resolution renders follow.",
            )
            image_page(doc, f"A · {title} · {label} · 1440 × 900", CAP / f"a-{state}-{lang}-1440.png", "Full-resolution desktop render.")
            image_page(doc, f"C · {title} · {label} · 1440 × 900", CAP / f"c-{state}-{lang}-1440.png", "Full-resolution desktop render.")
            image_page(
                doc,
                f"{title} · {label} · mobile",
                COMP / f"compare-{state}-{lang}-390.png",
                "A and C. Simulated interaction. Same synthetic task. Full-resolution renders follow.",
            )
            image_page(doc, f"A · {title} · {label} · 390 × 844", CAP / f"a-{state}-{lang}-390.png", "Full-resolution mobile render.")
            image_page(doc, f"C · {title} · {label} · 390 × 844", CAP / f"c-{state}-{lang}-390.png", "Full-resolution mobile render.")

    page = new_page(doc)
    y = 52
    y = add_text(page, "Editing-to-review sequence", y, 22, bold=True)
    y = add_wrapped(
        page,
        "The sequence is: select a block, change copy, change image, preview the result, save a version, return to Lucy, then open the weekend campaign after a material audience change. "
        "Review compares previously approved version 4 for returning customers with current version 5 for all customers. "
        "The current email uses the weekend bouquet and all-customer copy. Approve, Schedule, and Send remain distinct. Schedule and Send stay unavailable.",
        y,
        13,
        height=120,
    )

    for lang, label in (("en", "English"), ("tr", "Turkish")):
        pair_page(doc, f"A editing sequence · {label} · copy then image", CAP / f"a-copy-{lang}-1440.png", CAP / f"a-image-{lang}-1440.png", "Copy changed", "Image changed", "Full-resolution desktop renders.")
        pair_page(doc, f"A preview, save, and review · {label}", CAP / f"a-saved-{lang}-1440.png", CAP / f"a-review-{lang}-1440.png", "Saved version", "Review", "Returning to Lucy keeps the task. Review does not approve, schedule, or send.")
        pair_page(doc, f"C editing sequence · {label} · copy then image", CAP / f"c-copy-{lang}-1440.png", CAP / f"c-image-{lang}-1440.png", "Copy changed", "Image changed", "Conversation remains beside the artifact.")
        pair_page(doc, f"C preview, save, and review · {label}", CAP / f"c-saved-{lang}-1440.png", CAP / f"c-review-{lang}-1440.png", "Saved version", "Review", "Returning to Lucy keeps the task. Review does not approve, schedule, or send.")

    page = new_page(doc)
    y = 52
    y = add_text(page, "What remains a prototype", y, 22, bold=True)
    y = add_wrapped(
        page,
        "Simulated: navigation, context inspection, composer, block selection, copy and image change, preview, version save, return to Lucy, customer open, and review return. "
        "Unavailable: Library, Brand Hub, Connections, Settings, live Projects, Social, Insights, full image editor, video editor, inbox, live SMS, real approval, scheduling, sending, tenant persistence, and the send gate. "
        "No keyboard, screen-reader, zoom, reduced-motion, or participant test was performed. No direction is selected. Sprint 07 has not started.",
        y,
        13,
        height=160,
    )
    y = add_wrapped(
        page,
        "The owner is asked to choose only after reviewing this package. A remains the strongest information-architecture hypothesis. C preserves the conversation-plus-artifact relationship. B is reconsidered as a campaign-and-Lucy stage. None of these statements is a selection.",
        y,
        13,
        height=90,
    )

    OUT.parent.mkdir(parents=True, exist_ok=True)
    doc.save(OUT, deflate=True, deflate_images=True, garbage=4)
    print(OUT, OUT.stat().st_size)


if __name__ == "__main__":
    main()
