import time
from llm import ask
t = time.time()
try:
    print(ask("Be brief.", "Say hi in 3 words."))
except Exception as e:
    print(type(e).__name__, "-", str(e)[:600])
print(f"total: {time.time() - t:.1f}s")
