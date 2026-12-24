import re
import fitz

def extract_pages(raw: bytes) -> list[tuple[int, str]]:
    doc = fitz.open(stream=raw, filetype="pdf")
    try:
        out = []
        for i, page in enumerate(doc):
            text = re.sub(r"\s+", " ", page.get_text("text")).strip()
            if text:
                out.append((i + 1, text))
        return out
    finally:
        doc.close()

def chunks(text: str, size: int = 1400, overlap: int = 180) -> list[str]:
    result, start = [], 0
    while start < len(text):
        end = min(len(text), start + size)
        if end < len(text):
            boundary = text.rfind(" ", start + size // 2, end)
            if boundary > start:
                end = boundary
        part = text[start:end].strip()
        if part:
            result.append(part)
        if end >= len(text):
            break
        start = max(start + 1, end - overlap)
    return result

def title_guess(filename: str, pages: list[tuple[int, str]]) -> str:
    if pages:
        candidate = pages[0][1][:180].split(". ")[0].strip()
        if len(candidate) >= 12:
            return candidate
    return filename.rsplit(".", 1)[0].replace("_", " ").replace("-", " ")
