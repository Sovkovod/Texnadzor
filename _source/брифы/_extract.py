import docx, sys, os, glob
os.makedirs("_extract", exist_ok=True)
for f in glob.glob("*.docx"):
    d = docx.Document(f)
    parts = []
    for p in d.paragraphs:
        t = p.text.strip()
        if t:
            parts.append(("## " if p.style.name.startswith("Heading") else "") + t)
    for tb in d.tables:
        parts.append("[TABLE]")
        for r in tb.rows:
            parts.append(" | ".join(c.text.strip() for c in r.cells))
    out = os.path.join("_extract", os.path.splitext(f)[0] + ".txt")
    open(out, "w", encoding="utf-8").write("\n".join(parts))
    print(out, len(parts))
