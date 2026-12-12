"""review.py CODE Q,Q,...  -> renders the questions in chunks of 6 and prints the draft text."""
import sys, subprocess, os
code, qs = sys.argv[1], [q for q in sys.argv[2].split(",") if q]
S = "C:/Users/paggy/AppData/Local/Temp/claude/s/055698805500/scratchpad/f100"
num, yr = code.split("-"); pid = next((p for m in "METK" for p in [f"{int(num)}-{yr}-{m}"] if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), "drafts", p + ".json"))), f"{int(num)}-{yr}-M")
for i in range(0, len(qs), 6):
    out = f"{S}/rv_{code}_{i//6}.png"
    subprocess.run([sys.executable, "-W", "ignore", "crop_q.py", out, f"{code}:{','.join(qs[i:i+6])}"], capture_output=True)
    print("IMAGE", out)
subprocess.run([sys.executable, "showq.py", f"{pid}:{','.join(qs)}"])
