# Échauffement : charge les 2 modèles en mémoire (la 1re requête est lente sur CPU). Lance-le 2 minutes avant la démo.
import time
from ollama_util import embed, generer
t = time.time(); embed("échauffement"); print(f"embeddings prêts ({time.time() - t:.1f} s)")
t = time.time(); generer("Réponds juste : ok"); print(f"modèle de réponse prêt ({time.time() - t:.1f} s)")
print("Astuce : 'ollama ps' montre les modèles chargés. keep_alive = 30 min.")
