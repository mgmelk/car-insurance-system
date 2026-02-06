import pypdf
import os

files = [
    "workmenocos-accident-notification-form.pdf",
    "vehicle-accident-notification-form.pdf",
    "cpm-and-car-accident-notification-form.pdf",
    "carriers-liability-accident-notification-form-1.pdf"
]

for f in files:
    if not os.path.exists(f):
        print(f"Skipping {f}, not found.")
        continue
    try:
        reader = pypdf.PdfReader(f)
        text = ""
        for page in reader.pages:
            text += page.extract_text() + "\n"
        
        out_name = f + ".txt"
        with open(out_name, "w", encoding="utf-8") as out:
            out.write(text)
        print(f"Extracted {f} -> {out_name}")
    except Exception as e:
        print(f"Error reading {f}: {e}")
