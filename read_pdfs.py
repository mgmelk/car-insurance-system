import sys
import glob
import os
import pypdf

files = glob.glob("*.pdf")
print(f"Found PDF files: {files}")

for f in files:
    try:
        reader = pypdf.PdfReader(f)
        text = ""
        for page in reader.pages:
            text += page.extract_text() + "\n"
        
        out_name = f + ".txt"
        with open(out_name, "w", encoding="utf-8") as out:
            out.write(text)
        print(f"Saved {out_name} (Length: {len(text)} chars)")
    except Exception as e:
        print(f"Error reading {f} with pypdf: {e}")
