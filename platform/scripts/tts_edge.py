#!/usr/bin/env python3
"""Edge TTS helper used by lib/tts.ts.

Requires: pip install edge-tts
Usage:
  python3 scripts/tts_edge.py --text "Xin chào" --voice vi-VN-NamMinhNeural --out out.mp3
"""

import argparse
import asyncio
import sys


async def main() -> int:
    parser = argparse.ArgumentParser(description="Generate Vietnamese speech with Edge TTS")
    parser.add_argument("--text", required=True)
    parser.add_argument("--voice", default="vi-VN-NamMinhNeural")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    try:
        import edge_tts  # type: ignore
    except ImportError:
        print("edge-tts is not installed. Run: pip install edge-tts", file=sys.stderr)
        return 2

    communicate = edge_tts.Communicate(args.text, args.voice)
    await communicate.save(args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
