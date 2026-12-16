"""AI Studio Presentation Studio: localhost-only editor and offline PowerPoint export.

No AI accounts, analytics, telemetry or automatic network requests. The only outbound call is the optional Ask AI relay, sent only when the user presses Send with their own key.
"""
from __future__ import annotations

import base64
import math
import binascii
import io
import json
import re
import sys
import os
import unicodedata
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.xmlchemy import OxmlElement
from pptx.util import Inches, Pt

ROOT = Path(__file__).parent.resolve()
# Separate opt-in local workbench, not a change to the existing guarded importer.
import importlib.util as _original_import
_original_spec = _original_import.spec_from_file_location('ps_original_assets', ROOT / 'original_pptx_assets.py')
_original_assets = _original_import.module_from_spec(_original_spec)
_original_spec.loader.exec_module(_original_assets)
_ai_spec = _original_import.spec_from_file_location('ps_ai_proxy', ROOT / 'ai_proxy.py')
_ai_proxy = _original_import.module_from_spec(_ai_spec)
_ai_spec.loader.exec_module(_ai_proxy)
# Hosted option (b), OFF by default: exact provider hosts added to connect-src only when this switch is set. Prepared for review, not enabled.
AI_DIRECT_HOSTS = ("https://api.openai.com", "https://openrouter.ai", "https://generativelanguage.googleapis.com", "https://api.anthropic.com")
AI_DIRECT_CONNECT = (" " + " ".join(AI_DIRECT_HOSTS)) if os.environ.get('AI_STUDIO_AI_DIRECT') == '1' else ""
AI_PROXY_ENABLED = os.environ.get('AI_STUDIO_AI_PROXY', '1') != '0'  # local server only; the hosted server has no such route
HOST, PORT = "127.0.0.1", 8765
SLIDE_WIDTH, SLIDE_HEIGHT = 1280, 720
MAX_UPLOAD = 16 * 1024 * 1024
REQUEST_TIMEOUT_SECONDS = 30  # K186: idle limit per socket read or write; a stalled client frees its thread instead of holding it forever
MAX_SLIDES = 100
MAX_OBJECTS = 400
MIMES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8"}
STATIC = {"/home": "home.html", "/home.html": "home.html", "/home.css": "home.css", "/home.js": "home.js", "/home-model.js": "home-model.js", "/ai-assist-model.js": "ai-assist-model.js", "/ai-assist-dialog.js": "ai-assist-dialog.js", "/faq-model.js": "faq-model.js", "/faq-dialog.js": "faq-dialog.js", "/data-bars-model.js": "data-bars-model.js", "/data-bars-dialog.js": "data-bars-dialog.js", "/column-chart-model.js": "column-chart-model.js", "/stacked-chart-model.js": "stacked-chart-model.js", "/grid-edit-model.js": "grid-edit-model.js", "/column-chart-dialog.js": "column-chart-dialog.js","/pie-chart-model.js": "pie-chart-model.js", "/pie-chart-dialog.js": "pie-chart-dialog.js","/outline-model.js": "outline-model.js", "/outline-dialog.js": "outline-dialog.js","/presenter-console.js": "presenter-console.js","/": "index.html", "/index.html": "index.html", "/styles.css": "styles.css", "/app.js": "app.js", "/html-export.js": "html-export.js", "/comments-model.js": "comments-model.js", "/document-model.js": "document-model.js", "/comments-ops.js": "comments-ops.js", "/comments-panel.js": "comments-panel.js", "/comments-panel.css": "comments-panel.css", "/present.js": "present.js", "/present-enter.js": "present-enter.js", "/present-spotlight.js": "present-spotlight.js", "/motion-morph.js": "motion-morph.js", "/project-store.js": "project-store.js", "/library-archive.js": "library-archive.js", "/richtext.js": "richtext.js", "/layout-guides.js": "layout-guides.js", "/selection-geometry.js": "selection-geometry.js", "/quality-audit.js": "quality-audit.js", "/quality-repair.js": "quality-repair.js", "/guided-start.js": "guided-start.js", "/cloud-client.js": "cloud-client.js", "/cloud-journal.js": "cloud-journal.js", "/pptx-export.js": "pptx-export.js", "/vendor/pptxgenjs/pptxgen.bundle.js": "vendor/pptxgenjs/pptxgen.bundle.js", "/vendor/lucide/icon-library.js": "vendor/lucide/icon-library.js", "/vendor/lucide/LICENSE": "vendor/lucide/LICENSE", "/pdf-import.js": "pdf-import.js", "/vendor/pdfjs/pdf.iife.js": "vendor/pdfjs/pdf.iife.js", "/vendor/pdfjs/pdf-worker-text.js": "vendor/pdfjs/pdf-worker-text.js", "/vendor/pdfjs/pdf.worker.classic.js": "vendor/pdfjs/pdf.worker.classic.js", "/pptx-import-view.js": "pptx-import-view.js", "/pptx-import-map.js": "pptx-import-map.js", "/pptx-import-host.js": "pptx-import-host.js", "/vendor/pptx-import/guard.js": "vendor/pptx-import/guard.js", "/vendor/pptx-import/runner.js": "vendor/pptx-import/runner.js", "/vendor/pptx-import/runner.html": "vendor/pptx-import/runner.html", "/brand-kit-model.js": "brand-kit-model.js", "/logo-stamp-model.js": "logo-stamp-model.js", "/logo-stamp-dialog.js": "logo-stamp-dialog.js", "/slide-numbers-model.js": "slide-numbers-model.js", "/slide-numbers-dialog.js": "slide-numbers-dialog.js", "/theme.js": "theme.js"}
# Pinned parser bundle: the runner page and script are served only while the file still matches this reviewed hash (base64 sha256), and the page CSP allows exactly it.
RUNNER_JS_SHA256 = "ieOyGTmm2yXrH/baEPDaNUH2OWYttBfYhq6dsJcQ2Pg="
HOME_PAGES = ("/home", "/home.html")
HOME_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; font-src 'none'; media-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"
RUNNER_FILES = ("/vendor/pptx-import/runner.js", "/vendor/pptx-import/runner.html")


def runner_hash_ok() -> bool:
    import base64, hashlib
    try:
        return base64.b64encode(hashlib.sha256((ROOT / "vendor/pptx-import/runner.js").read_bytes()).digest()).decode() == RUNNER_JS_SHA256
    except OSError:
        return False


COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
DATA_RE = re.compile(r"^data:image/(png|jpeg|webp);base64,([a-zA-Z0-9+/=]+)$", re.I)


def bounded_number(value: object, low: float, high: float, fallback: float) -> float:
    try:
        value = float(value)
        return value if value == value and low <= value <= high else fallback
    except (ValueError, TypeError):
        return fallback


_JS_SPACE = "\t\n\x0b\x0c\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"


def js_number(value: object) -> float:
    """Number(value) for the JSON types the document model sees: null/missing 0, booleans 0/1, numeric strings parsed, else NaN."""
    import re
    if value is None:
        return 0.0
    if isinstance(value, bool):
        return 1.0 if value else 0.0
    if isinstance(value, int):
        try:
            return float(value)
        except OverflowError:
            return float("inf") if value > 0 else float("-inf")
    if isinstance(value, float):
        return value
    if isinstance(value, str):
        text = value.strip(_JS_SPACE)
        if text == "":
            return 0.0
        if re.fullmatch(r"[+-]?([0-9]+\.?[0-9]*|\.[0-9]+)([eE][+-]?[0-9]+)?", text, re.ASCII):
            return float(text)
        if text in ("Infinity", "+Infinity"):
            return float("inf")
        if text == "-Infinity":
            return float("-inf")
    return float("nan")


def object_font_px(value: object, fallback: float = 40) -> float:
    """Object fontSize as the document model reads it: clamp(Number(v) || default, 12, 120). Missing, 0 and NaN use the default; other numbers clamp."""
    number = _js_number_wide(value)
    if number != number or number == 0:
        return fallback
    return min(max(number, 12.0), 120.0)


def object_font_default(obj: dict) -> float:
    """Model default for a missing, zero or NaN object fontSize: 58 for name == "headline", else 40 (the 36 default applies only to box-format documents, which this route does not read)."""
    return 58 if obj.get("name") == "headline" else 40


def _js_number_wide(value: object) -> float:
    """Number(value) for JSON values, used by strokeWidth only (the shared js_number is unchanged).
    Strings are trimmed with the ECMAScript WhiteSpace and LineTerminator set (not Python str.strip, which also strips U+001C to U+001F and U+0085 and misses U+FEFF).
    Handles decimal, Infinity, and 0x/0o/0b integer strings (huge ones become Infinity, not an OverflowError); arrays ([] 0, [x] Number(String(x)), longer NaN); huge JSON integers."""
    import re
    if value is None:
        return 0.0
    if isinstance(value, bool):
        return 1.0 if value else 0.0
    if isinstance(value, int):
        try:
            return float(value)
        except OverflowError:
            return float("inf") if value > 0 else float("-inf")
    if isinstance(value, float):
        return value
    if isinstance(value, list):
        if not value:
            return 0.0
        if len(value) > 1:
            return float("nan")
        item = value[0]
        if item is None:
            return 0.0
        if isinstance(item, (bool, dict)):
            return float("nan")
        return _js_number_wide(item)
    if isinstance(value, str):
        text = value.strip(_JS_SPACE)
        if text == "":
            return 0.0
        if re.fullmatch(r"[+-]?([0-9]+\.?[0-9]*|\.[0-9]+)([eE][+-]?[0-9]+)?", text, re.ASCII):
            return float(text)
        if text in ("Infinity", "+Infinity"):
            return float("inf")
        if text == "-Infinity":
            return float("-inf")
        match = re.fullmatch(r"0([xXoObB])([0-9a-fA-F]+)", text, re.ASCII)
        if match:
            base = {"x": 16, "o": 8, "b": 2}[match.group(1).lower()]
            try:
                return float(int(match.group(2), base))
            except ValueError:
                return float("nan")
            except OverflowError:
                return float("inf")
    return float("nan")


def model_opacity(value: object) -> float:
    """Object opacity as the document model reads it: only a number, or a non-blank string, whose Number() is finite counts; it is clamped to 0..1. Anything else is 1."""
    import math
    if isinstance(value, bool) or not isinstance(value, (int, float, str)):
        return 1.0
    if isinstance(value, str) and value.strip(_JS_SPACE) == "":
        return 1.0
    number = _js_number_wide(value)
    if not math.isfinite(number):
        return 1.0
    return min(max(number, 0.0), 1.0)


def model_radius(value: object) -> float:
    """Shape radius as the document model reads it: clamp(Number(v) || 0, 0, 250). Missing, 0 and NaN give 0."""
    number = _js_number_wide(value)
    if number != number or number == 0:
        return 0.0
    return min(max(number, 0.0), 250.0)


def stroke_width_px(value: object) -> float:
    """Shape strokeWidth as the document model reads it: clamp(Number(v) || 0, 0, 20). Missing, 0 and NaN give 0; other numbers clamp."""
    number = _js_number_wide(value)
    if number != number or number == 0:
        return 0.0
    return min(max(number, 0.0), 20.0)


def run_font_px(value: object, base: float) -> float:
    """Run fontSize as richtext.js reads it: only a finite JSON number counts, clamped to 12..120 and rounded to one decimal; anything else keeps the base size."""
    import math
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return base
    try:
        number = float(value)
    except OverflowError:
        return base
    if not math.isfinite(number):
        return base
    return math.floor(min(max(number, 12.0), 120.0) * 10 + 0.5) / 10


def hex_rgb(value: object, default: str = "#19263D") -> RGBColor:
    if not isinstance(value, str) or not COLOR_RE.fullmatch(value):
        value = default
    return RGBColor.from_string(value.removeprefix("#"))


def px(value: float):
    return Inches(value / 96)


def resolve_text_rtl(direction, text, locale) -> bool:
    """Match the editor: 'auto' follows the first strong character, like HTML dir=auto (no strong character is LTR)."""
    if direction == "rtl":
        return True
    if direction == "ltr":
        return False
    if direction == "auto":
        for ch in str(text):
            kind = unicodedata.bidirectional(ch)
            if kind == "L":
                return False
            if kind in ("R", "AL"):
                return True
        return False
    return locale == "he-IL"


def set_text_rtl(paragraph, enabled: bool) -> None:
    if not enabled:
        return
    p_pr = paragraph._p.get_or_add_pPr()
    p_pr.set("rtl", "1")
    for run in paragraph.runs:
        r_pr = run._r.get_or_add_rPr()
        r_pr.set("lang", "he-IL")
        r_pr.set("dirty", "0")


FONT_FAMILIES = ("Arial", "Calibri", "Aptos", "David", "Tahoma", "Segoe UI")
MAX_RICH_PARAGRAPHS = 2000
MAX_RICH_RUNS = 4000
MAX_RICH_CHARS = 8000
SOFT_BREAK = "\u2028"
CONTROL_RE = re.compile("[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def rich_paragraphs(value):
    """Validated rich text paragraphs, or None when the item has none (plain text path). Untrusted input: capped and typed."""
    if not isinstance(value, list) or not value:
        return None
    out, runs_seen, chars = [], 0, 0
    for para in value[:MAX_RICH_PARAGRAPHS]:
        if not isinstance(para, dict) or not isinstance(para.get("runs"), list):
            continue
        runs = []
        for run in para["runs"]:
            if runs_seen >= MAX_RICH_RUNS or chars >= MAX_RICH_CHARS:
                break
            if not isinstance(run, dict) or not isinstance(run.get("text"), str):
                continue
            text = CONTROL_RE.sub("", run["text"]).replace("\r\n", SOFT_BREAK).replace("\n", SOFT_BREAK).replace("\r", SOFT_BREAK)
            text = text[: MAX_RICH_CHARS - chars]
            if not text:
                continue
            chars += len(text)
            runs_seen += 1
            runs.append({**run, "text": text})
        out.append({"runs": runs, "align": para.get("align"), "dir": para.get("dir")})
    return out or None


def write_rich_text(tf, obj, paragraphs, locale) -> None:
    """One a:p per paragraph and one a:r per run. Per run bold/italic/underline/size/color/font, per paragraph align and rtl."""
    base_size = object_font_px(obj.get("fontSize"), object_font_default(obj))
    base_family = obj.get("fontFamily", "Arial")
    base_family = base_family if base_family in FONT_FAMILIES else "Arial"
    for index, para in enumerate(paragraphs):
        paragraph = tf.paragraphs[0] if index == 0 else tf.add_paragraph()
        align = para.get("align") or obj.get("align")
        paragraph.alignment = {"left": PP_ALIGN.LEFT, "center": PP_ALIGN.CENTER, "right": PP_ALIGN.RIGHT}.get(
            align, PP_ALIGN.RIGHT if locale == "he-IL" else PP_ALIGN.LEFT)
        paragraph.space_after = Pt(0)
        joined = "".join(r["text"] for r in para["runs"])
        for run in para["runs"]:
            for k, piece in enumerate(run["text"].split(SOFT_BREAK)):
                if k:
                    paragraph.add_line_break()
                if not piece:
                    continue
                r = paragraph.add_run()
                r.text = piece
                font = r.font
                font.size = Pt(run_font_px(run.get("fontSize"), base_size) * .75)
                bold = run.get("bold")
                font.bold = bool(bold) if isinstance(bold, bool) else bool(obj.get("bold", False))
                if run.get("italic") is True:
                    font.italic = True
                if run.get("underline") is True:
                    font.underline = True
                font.color.rgb = hex_rgb(run.get("color"), obj.get("color") if isinstance(obj.get("color"), str) else "#19263D")
                family = run.get("fontFamily")
                font.name = family if family in FONT_FAMILIES else base_family
        set_text_rtl(paragraph, resolve_text_rtl(para.get("dir") or obj.get("dir"), joined, locale))



def decode_local_image(value: str) -> io.BytesIO:
    if not isinstance(value, str) or len(value) > 6_000_000:
        raise ValueError("Image source is not a bounded local data URL")
    match = DATA_RE.fullmatch(value)
    if not match:
        raise ValueError("Image must be an embedded PNG, JPEG or WEBP")
    try:
        raw = base64.b64decode(match.group(2), validate=True)
    except binascii.Error as exc:
        raise ValueError("Malformed image data") from exc
    if len(raw) > 4 * 1024 * 1024:
        raise ValueError("Image exceeds the 4MB per-image limit")
    try:
        with Image.open(io.BytesIO(raw)) as image:
            image.verify()
        with Image.open(io.BytesIO(raw)) as image:
            if image.width * image.height > 20_000_000:
                raise ValueError("Image exceeds the pixel safety limit")
            image = image.convert("RGBA" if image.mode in {"RGBA", "P"} else "RGB")
            stream = io.BytesIO()
            image.save(stream, format="PNG")
            stream.seek(0)
            return stream
    except (OSError, ValueError) as exc:
        raise ValueError("Cannot decode the supplied image") from exc


MAX_NOTES = 20000


def rotation_degrees(value: object) -> float:
    """Degrees clockwise in [0, 360); anything that is not a real number is 0."""
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value != value or abs(value) == float("inf"):
        return 0.0
    return round(value % 360, 3) % 360


def valid_crop(value: object) -> dict | None:
    """Fractions per side: 0..1 crop or -9..0 bleed (picture inset, matching the editor model), with at least 1% of each axis left; otherwise None (no crop)."""
    if not isinstance(value, dict):
        return None
    out = {}
    for side in ("left", "right", "top", "bottom"):
        v = value.get(side)
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not -9 <= v <= 1:
            return None
        out[side] = float(v)
    if not (-9 <= out["left"] + out["right"] <= 0.99) or not (-9 <= out["top"] + out["bottom"] <= 0.99):
        return None
    return out


def style_line_breaks(prs) -> int:
    """Give each bare <a:br> the run properties of the nearest styled run before it in the same paragraph.

    A bare <a:br/> has no run properties, so a reader that styles the break itself (the PPTX import lab) uses its own default
    font and size for it, which shifts line height. Consecutive breaks reuse the same run. A break after a run without copyable properties, or with no styled run before it
    in its paragraph, or one that already has children, is left as it is. Hyperlink children are not copied. Returns the number of breaks changed."""
    import copy
    changed = 0
    ns = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
    for slide in prs.slides:
        for para in slide._element.iter(ns + "p"):
            last = None
            for child in para:
                if child.tag == ns + "r":
                    rpr = child.find(ns + "rPr")
                    last = rpr if (rpr is not None and len(rpr)) else None  # a run without copyable props clears the style
                elif child.tag == ns + "br" and len(child) == 0 and last is not None:
                    clone = copy.deepcopy(last)
                    for link in [c for c in clone if c.tag in (ns + "hlinkClick", ns + "hlinkMouseOver")]:
                        clone.remove(link)  # a break must never become part of a hyperlink
                    child.append(clone)
                    changed += 1
    return changed


def make_pptx(document: object) -> bytes:
    """Create independently editable native text/shapes with embedded images."""
    if not isinstance(document, dict):
        raise ValueError("Expected a deck JSON object")
    slides = document.get("slides")
    if not isinstance(slides, list) or not 1 <= len(slides) <= MAX_SLIDES:
        raise ValueError("Deck must contain between 1 and 100 slides")
    locale = document.get("locale", "he-IL")
    if locale not in ("he-IL", "en-US"):
        raise ValueError("Unsupported locale")
    prs = Presentation()
    prs.slide_width = px(SLIDE_WIDTH)
    prs.slide_height = px(SLIDE_HEIGHT)
    prs.core_properties.title = str(document.get("title", "AI Studio"))[:160]
    prs.core_properties.author = "AI Studio Presentation Studio"

    for slide_info in slides:
        if not isinstance(slide_info, dict):
            raise ValueError("Slide must be a JSON object")
        objects = slide_info.get("objects")
        if not isinstance(objects, list) or len(objects) > MAX_OBJECTS:
            raise ValueError("Invalid slide object count")
        slide = prs.slides.add_slide(prs.slide_layouts[6])
        notes = slide_info.get("notes")
        if isinstance(notes, str) and notes:
            slide.notes_slide.notes_text_frame.text = notes[:MAX_NOTES]
        fill = slide.background.fill
        fill.solid()
        fill.fore_color.rgb = hex_rgb(slide_info.get("background"), "#FFFFFF")
        for obj in objects:
            if not isinstance(obj, dict):
                raise ValueError("Slide item must be a JSON object")
            if isinstance(obj.get("box"), dict):
                raise ValueError(
                    "Slide item carries box (normalized fraction geometry); this export route reads flat x/y/w/h pixels only. "
                    "Import the document through the editor (which normalizes box to pixels) before exporting."
                )
            typ = obj.get("type")
            if typ not in ("text", "shape", "image"):
                continue
            x = bounded_number(obj.get("x"), 0, SLIDE_WIDTH, 0)
            y = bounded_number(obj.get("y"), 0, SLIDE_HEIGHT, 0)
            w = bounded_number(obj.get("w"), 1, SLIDE_WIDTH, 100)
            h = bounded_number(obj.get("h"), 1, SLIDE_HEIGHT, 50)
            w, h = min(w, SLIDE_WIDTH - x), min(h, SLIDE_HEIGHT - y)
            if w <= 0 or h <= 0:
                continue
            w_px, h_px = w, h
            x, y, w, h = px(x), px(y), px(w), px(h)
            rotation = rotation_degrees(obj.get("rotation"))
            if typ == "text":
                textbox = slide.shapes.add_textbox(x, y, w, h)
                if rotation:
                    textbox.rotation = rotation
                tf = textbox.text_frame
                tf.clear()
                tf.word_wrap = True
                tf.vertical_anchor = MSO_ANCHOR.TOP
                tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
                ins = obj.get("insets")
                if isinstance(ins, dict) and all(type(ins.get(k)) in (int, float) and math.isfinite(ins[k]) and 0 <= ins[k] <= 600 for k in ("l", "t", "r", "b")):
                    tf.margin_left, tf.margin_top, tf.margin_right, tf.margin_bottom = [Inches(ins[k] / 96) for k in ("l", "t", "r", "b")]

                rich = rich_paragraphs(obj.get("paragraphs"))
                if rich is not None:
                    write_rich_text(tf, obj, rich, locale)
                    continue_text = True
                else:
                    continue_text = False
                if not continue_text:
                    paragraph = tf.paragraphs[0]
                    # Newlines are preserved as native line breaks within one editable text box.
                    paragraph.text = str(obj.get("text", ""))[:8000]
                    paragraph.alignment = {
                        "left": PP_ALIGN.LEFT, "center": PP_ALIGN.CENTER, "right": PP_ALIGN.RIGHT
                    }.get(obj.get("align"), PP_ALIGN.RIGHT if locale == "he-IL" else PP_ALIGN.LEFT)
                    rtl = resolve_text_rtl(obj.get("dir"), paragraph.text, locale)
                    set_text_rtl(paragraph, rtl)
                    paragraph.space_after = Pt(0)
                    for run in paragraph.runs:
                        font = run.font
                        font.size = Pt(object_font_px(obj.get("fontSize"), object_font_default(obj)) * .75)
                        font.bold = bool(obj.get("bold", False))
                        font.color.rgb = hex_rgb(obj.get("color"))
                        family = obj.get("fontFamily", "Arial")
                        font.name = family if family in ("Arial", "Calibri", "Aptos", "David", "Tahoma", "Segoe UI") else "Arial"
            elif typ == "shape":
                name = obj.get("shape", "rect")
                radius_px = model_radius(obj.get("radius"))
                shape_type = MSO_SHAPE.OVAL if name == "ellipse" else MSO_SHAPE.ROUNDED_RECTANGLE if radius_px > 5 else MSO_SHAPE.RECTANGLE
                shape = slide.shapes.add_shape(shape_type, x, y, w, h)
                if rotation:
                    shape.rotation = rotation
                shape.fill.solid()
                shape.fill.fore_color.rgb = hex_rgb(obj.get("color"), "#6E63DA")
                opacity = model_opacity(obj.get("opacity", 1))
                if opacity < 1:
                    # Native DrawingML alpha preserves translucent elements as editable shapes.
                    alpha = OxmlElement("a:alpha")
                    alpha.set("val", str(round(opacity * 100000)))
                    shape._element.spPr.solidFill.srgbClr.append(alpha)
                if isinstance(obj.get("stroke"), str) and COLOR_RE.fullmatch(obj["stroke"]):
                    shape.line.color.rgb = hex_rgb(obj["stroke"])
                    # Effective width as the editor canvas and PNG export draw it: clamp(Number(v)||0, 0, 20) || 2. Never an absent w (that inherits the theme width).
                    shape.line.width = Pt((stroke_width_px(obj.get("strokeWidth")) or 2) * .75)
                else:
                    shape.line.fill.background()
                if shape_type == MSO_SHAPE.ROUNDED_RECTANGLE:
                    # DrawingML adj: ss=min(w_px,h_px), round-half-up to 50000; +0.5 offset beats python-pptx int truncation.
                    try:
                        r = radius_px  # same normalized radius as the preset choice above
                        ss = max(1.0, min(w_px, h_px))
                        adj_int = int(min(0.5, r / ss) * 100000 + 0.5)
                        shape.adjustments[0] = (adj_int + 0.5) / 100000.0
                    except (ValueError, TypeError, IndexError):
                        pass
            else:
                stream = decode_local_image(obj.get("src", ""))
                picture = slide.shapes.add_picture(stream, x, y, w, h)
                crop = valid_crop(obj.get("crop"))
                if crop:
                    picture.crop_left, picture.crop_right = crop["left"], crop["right"]
                    picture.crop_top, picture.crop_bottom = crop["top"], crop["bottom"]
                opacity = model_opacity(obj.get("opacity", 1))
                if opacity < 1:
                    # Write DrawingML a:alphaModFix on the blip, matching the browser exporter.
                    blip = picture._element.blipFill.blip
                    alpha = OxmlElement("a:alphaModFix")
                    alpha.set("amt", str(round(opacity * 100000)))
                    blip.insert(0, alpha)
                if rotation:
                    picture.rotation = rotation
    style_line_breaks(prs)
    output = io.BytesIO()
    prs.save(output)
    return output.getvalue()


class Handler(_original_assets.ObsFoldGuard, BaseHTTPRequestHandler):
    server_version = "AIStudioLocal/0.1"
    timeout = REQUEST_TIMEOUT_SECONDS

    def send_bytes(self, content: bytes, mimetype: str, status: int = 200, filename: str | None = None):
        self.send_response(status)
        self.send_header("Content-Type", mimetype)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        runner = self.path.split("?")[0] == "/vendor/pptx-import/runner.html"
        if self.path.split("?")[0] == "/vendor/pptx-import/runner.js":
            # The parser frame has an opaque origin, so its integrity-checked script fetch needs CORS. Public, non-secret code.
            self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("X-Frame-Options", "SAMEORIGIN" if runner else "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        bare = self.path.split("?")[0]
        if bare in HOME_PAGES or bare.startswith("/invite/"):
            # Home shell and mock invite flow: no inline code or style, no network, no forms, no framing.
            self.send_header("Content-Security-Policy", HOME_CSP)
            self.send_header("Cross-Origin-Opener-Policy", "same-origin")
            self.send_header("Cross-Origin-Resource-Policy", "same-origin")
            self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()")
        elif runner:
            # The disposable parser frame: scripts from this folder only, nothing else, and only this app may embed it.
            self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'sha256-" + RUNNER_JS_SHA256 + "'; connect-src 'none'; img-src 'none'; media-src 'none'; font-src 'none'; style-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'")
        else:
            self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'" + AI_DIRECT_CONNECT + "; object-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
        if filename:
            self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
        self.end_headers()
        self.wfile.write(content)

    def send_original(self, method):
        path = urlsplit(self.path).path
        if not _original_assets.owns_path(path):
            return False
        has_body = _original_assets.request_has_framing(self.headers, self.obs_fold)
        status, body, mime, headers = _original_assets.asset_response(ROOT, path, method, has_body)
        self.send_response(status)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(body)))
        for key, value in headers.items():
            self.send_header(key, value)
        if headers.get('Connection') == 'close':
            self.close_connection = True
        self.end_headers()
        if method != 'HEAD':
            self.wfile.write(body)
        return True

    def do_original_method(self):
        if not self.send_original(self.command):
            self.send_error(501, 'Unsupported method')

    do_HEAD = do_original_method
    do_OPTIONS = do_original_method
    do_PUT = do_original_method
    do_PATCH = do_original_method
    do_DELETE = do_original_method

    def do_GET(self):
        if self.send_original('GET'):
            return
        path = urlsplit(self.path).path
        if path == "/api/v1/ai/status":
            return self.send_bytes(json.dumps({"available": AI_PROXY_ENABLED, "maxRequestBytes": _ai_proxy.MAX_REQUEST_BYTES, "maxTokens": _ai_proxy.MAX_TOKENS_CAP}).encode(), "application/json")
        if path == "/api/health":
            return self.send_bytes(b'{"status":"ok","cloud_calls":0}', "application/json")
        if path.startswith("/invite/") and len(path) <= 40:
            # Mock invite link: always the same static page; the code is read by the page, never reflected by the server.
            return self.send_bytes((ROOT / "home.html").read_bytes(), MIMES[".html"])
        if path not in STATIC:
            return self.send_bytes(b"Not found", "text/plain", 404)
        if path in RUNNER_FILES and not runner_hash_ok():
            return self.send_bytes(b"Parser bundle does not match its pinned hash", "text/plain", 404)
        file = ROOT / STATIC[path]
        self.send_bytes(file.read_bytes(), MIMES[file.suffix])

    def do_POST(self):
        if self.send_original('POST'):
            return
        if urlsplit(self.path).path == "/api/v1/ai/chat":
            return self.handle_ai_chat()
        if self.path != "/api/export/pptx":
            return self.send_bytes(b'{"error":"Not found"}', "application/json", 404)
        origin = self.headers.get("Origin", "")
        if origin and origin not in (f"http://{HOST}:{PORT}", f"http://localhost:{PORT}"):
            return self.send_bytes(b'{"error":"Origin not allowed"}', "application/json", 403)
        if self.headers.get("Content-Type", "").split(";")[0].lower() != "application/json":
            return self.send_bytes(b'{"error":"JSON required"}', "application/json", 415)
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size <= 0 or size > MAX_UPLOAD:
                raise ValueError("Invalid or oversized request")
            request = json.loads(self.rfile.read(size))
            pptx_data = make_pptx(request)
            self.send_bytes(pptx_data, "application/vnd.openxmlformats-officedocument.presentationml.presentation", filename="presentation.pptx")
        except (ValueError, TypeError, json.JSONDecodeError) as exc:
            self.send_bytes(json.dumps({"error": str(exc)[:220]}).encode(), "application/json", 400)
        except Exception as exc:
            print(f"Export failed: {type(exc).__name__}: {exc}", file=sys.stderr)
            self.send_bytes(b'{"error":"Export failed"}', "application/json", 500)

    def handle_ai_chat(self):
        # User-initiated only. The key is read from a header for this one call; it is never stored or logged.
        def reply(status, obj):
            self.send_bytes(json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json", status)
        if not AI_PROXY_ENABLED:
            return reply(404, {"error": "Not found"})
        origin = self.headers.get("Origin", "")
        if origin not in (f"http://{HOST}:{PORT}", f"http://localhost:{PORT}"):
            return reply(403, {"error": "Origin not allowed"})
        if self.headers.get("Content-Type", "").split(";")[0].lower() != "application/json":
            return reply(415, {"error": "JSON required"})
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            size = 0
        if size <= 0 or size > _ai_proxy.MAX_REQUEST_BYTES + 2048:
            return reply(413, {"error": "Invalid or oversized request", "code": "too-large"})
        try:
            request = json.loads(self.rfile.read(size))
            if not isinstance(request, dict):
                raise _ai_proxy.AiProxyError("bad-request", "Request must be a JSON object")
            result = _ai_proxy.relay(request.get("baseUrl"), self.headers.get("X-AI-Key", ""), {k: request.get(k) for k in ("model", "messages", "max_tokens") if k in request})
            reply(200, result)
        except _ai_proxy.AiProxyError as exc:
            reply(exc.status, {"error": exc.message, "code": exc.code})
        except (ValueError, UnicodeDecodeError):
            reply(400, {"error": "Request is not valid JSON", "code": "bad-request"})
        except Exception as exc:
            print(f"AI relay failed: {type(exc).__name__}", file=sys.stderr)
            reply(500, {"error": "AI relay failed", "code": "internal"})

    def log_message(self, fmt, *args):
        print("local:", fmt % args, file=sys.stderr)


def main():
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print("\n  AI Studio Presentation Studio — local only")
    print(f"  Open: http://{HOST}:{PORT}")
    print("  No automatic network calls. Optional Ask AI sends only when you press Send, with your own key. Press Ctrl+C to stop.\n")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()