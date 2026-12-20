#!/usr/bin/env python3
"""Edge TTS helper for the admin app's /api/tts route.

Requires: pip install edge-tts
Usage:
  python3 scripts/tts_edge.py --text "Xin chào" --voice vi-VN-NamMinhNeural --out out.mp3
"""
import argparse
import sys


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate Vietnamese MP3 with Edge TTS")
    parser.add_argument("--text", required=True)
    parser.add_argument("--voice", default="vi-VN-NamMinhNeural")
    parser.add_argument("--out", required=True)
    parser.add_argument("--rate", default="+0%")
    args = parser.parse_args()

    try:
        import edge_tts  # type: ignore
    except ImportError:
        print("edge-tts is not installed. Run: pip install edge-tts", file=sys.stderr)
        return 2

    communicate = edge_tts.Communicate(args.text, args.voice, rate=args.rate)
    communicate.save(args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
