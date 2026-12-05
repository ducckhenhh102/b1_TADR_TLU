"""Extract and crop the 60 Listening Part 1 question images from B1_Listening PRACTICES_Part 1.pdf."""

from pathlib import Path
import numpy as np
import pymupdf
from PIL import Image

ROOT_DIR = Path(__file__).resolve().parents[2]
PDF_PATH = (
    ROOT_DIR
    / "TA"
    / "Tiếng anh đầu ra"
    / "B1_Listening Practice_Exercises_Gui_SV"
    / "B1_Listening PRACTICES_Part 1.pdf"
)
OUTPUT_DIR = ROOT_DIR / "Backend" / "assets" / "images" / "listening"

RENDER_DPI = 150


def detect_box_rows(gray: np.ndarray, expected_h: int) -> list[tuple[int, int]]:
    """Locate (box_top, box_bot) y-coordinates for all 3 picture-box rows on a page."""
    h, w = gray.shape
    row_bg = np.percentile(gray, 85, axis=1, keepdims=True)
    fg = (row_bg - gray) > 45

    bx1, bx2 = int(w * 0.16), int(w * 0.89)
    in_box_row = fg[:, bx1:bx2].sum(axis=1) >= 4

    spans: list[tuple[int, int]] = []
    in_span = False
    start = 0
    gap = 0
    for y in range(h):
        if in_box_row[y]:
            if not in_span:
                in_span = True
                start = y
            gap = 0
        elif in_span:
            gap += 1
            if gap > 5:
                spans.append((start, y - gap))
                in_span = False
    if in_span:
        spans.append((start, h - 1))

    big_spans = [(y0, y1) for (y0, y1) in spans if (y1 - y0) >= 135]
    if len(big_spans) != 3:
        raise RuntimeError(f"Expected 3 question box spans, detected {len(big_spans)}: {big_spans}")

    # Lock onto Box C (rightmost box) so question prompt text on the left never shifts box_top
    cx1, cx2 = int(w * 0.64), int(w * 0.89)
    dark_line = (row_bg - gray) > 32
    band_c = np.zeros_like(dark_line[:, cx1:cx2])
    for dy in range(-3, 4):
        band_c |= np.roll(dark_line[:, cx1:cx2], dy, axis=0)
    c_score = band_c.mean(axis=1)

    boxes: list[tuple[int, int]] = []
    for s0, _s1 in big_spans:
        search_start = max(0, s0 - 4)
        search_end = min(h, s0 + 55)
        hits = np.where(c_score[search_start:search_end] > 0.35)[0]
        approx_t = search_start + int(hits[0]) if len(hits) > 0 else s0

        t_best = approx_t
        best_sc = -1.0
        for t in range(max(0, approx_t - 4), min(h, approx_t + 7)):
            b_y = min(h - 1, t + expected_h)
            sc = float(c_score[t] + c_score[b_y])
            if sc > best_sc:
                best_sc = sc
                t_best = t

        boxes.append((t_best, t_best + expected_h))

    return boxes


def main() -> None:
    if not PDF_PATH.exists():
        raise FileNotFoundError(f"PDF not found: {PDF_PATH}")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    doc = pymupdf.open(PDF_PATH)

    content_pages = [page for page in doc if page.get_image_info()]
    if len(content_pages) != 24:
        raise RuntimeError(f"Expected 24 content pages, found {len(content_pages)}")

    extracted = 0
    for idx, page in enumerate(content_pages):
        test_idx = idx // 2
        book = 5 + test_idx // 4
        test_num = 1 + test_idx % 4
        is_odd = idx % 2 == 0

        img_bbox = pymupdf.Rect(page.get_image_info()[0]["bbox"])
        pix = page.get_pixmap(dpi=RENDER_DPI, clip=img_bbox)
        arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
        rgb = arr[:, :, :3]
        gray = rgb.mean(axis=2)
        h, w = gray.shape

        if book == 7:
            expected_h = 160
            pad_top = 34
            pad_bot = 36
        elif book == 5 and not is_odd:
            expected_h = 237
            pad_top = 42
            pad_bot = 42
        else:
            expected_h = 197
            pad_top = 42
            pad_bot = 40

        boxes = detect_box_rows(gray, expected_h)
        if is_odd:
            targets = [(1, boxes[1]), (2, boxes[2])]
        else:
            targets = [(3, boxes[0]), (4, boxes[1]), (5, boxes[2])]

        x_left = int(w * 0.045)
        x_right = int(w * 0.955)

        for q_num, (box_top, box_bot) in targets:
            y_top = max(0, box_top - pad_top)
            y_bot = min(h, box_bot + pad_bot)
            crop = rgb[y_top:y_bot, x_left:x_right]
            out_path = OUTPUT_DIR / f"ket-{book}-t{test_num}-q{q_num}.png"
            Image.fromarray(crop).save(out_path, format="PNG", optimize=True)
            extracted += 1
            print(f"[CROP] {out_path.name} ({crop.shape[1]}x{crop.shape[0]})")

    print(f"Image extraction complete: {extracted} question images saved.")
    if extracted != 60:
        raise RuntimeError(f"Expected 60 images, extracted {extracted}")


if __name__ == "__main__":
    main()
