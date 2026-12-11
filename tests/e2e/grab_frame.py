"""Save one frame of a video as a JPEG (for the photo test). Usage: python -I tests/e2e/grab_frame.py <video> <out.jpg> [second]"""
import sys

import av

src, out = sys.argv[1], sys.argv[2]
at = float(sys.argv[3]) if len(sys.argv) > 3 else 10.0
c = av.open(src)
for frame in c.decode(video=0):
    if frame.time is not None and frame.time >= at:
        img = frame.to_image()
        img.thumbnail((1024, 1024))
        img.save(out, quality=85)
        break
c.close()
