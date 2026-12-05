"""Make the game folder importable (the game modules use top-level imports, like the SDK sample games)."""

import os
import sys

GAME_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if GAME_DIR not in sys.path:
    sys.path.insert(0, GAME_DIR)

# The game config loads its reel strips with paths relative to the math-sdk folder
os.chdir(os.path.dirname(os.path.dirname(GAME_DIR)))
