"""Generate the original, anonymous sample clips used by the demo."""
from pathlib import Path
import math

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
MEDIA = ROOT / "media"
MEDIA.mkdir(exist_ok=True)
W, H, FPS, DURATION = 640, 360, 20, 6


def ease(t, a, b):
    v = min(1, max(0, (t - a) / (b - a)))
    return v * v * (3 - 2 * v)


def draw(t, mode, overhead):
    frame = np.empty((H, W, 3), dtype=np.uint8)
    for y in range(H):
        frame[y] = (26 + y // 15, 33 + y // 17, 38 + y // 24)
    if overhead:
        cv2.rectangle(frame, (42, 48), (598, 313), (74, 82, 90), -1)
        scale_y, center = 1, 200
    else:
        cv2.rectangle(frame, (0, 225), (640, 360), (64, 73, 82), -1)
        cv2.line(frame, (0, 225), (640, 225), (86, 94, 105), 2)
        scale_y, center = 0.56, 253
    for i in range(6):
        cv2.line(frame, (55, int(center - 80 + i * 31 * scale_y)),
                 (585, int(center - 80 + i * 31 * scale_y)), (78, 86, 96), 1)

    tray_x = 466
    tray_y = center + (34 if overhead else 4)
    cv2.ellipse(frame, (tray_x, tray_y + 4), (71, 44 if overhead else 17),
                0, 0, 360, (47, 50, 56), -1, cv2.LINE_AA)
    cv2.ellipse(frame, (tray_x, tray_y), (67, 41 if overhead else 15),
                0, 0, 360, (122, 154, 82), -1, cv2.LINE_AA)
    cv2.ellipse(frame, (tray_x, tray_y), (57, 31 if overhead else 10),
                0, 0, 360, (89, 117, 63), -1, cv2.LINE_AA)

    gx = 118 + 99 * ease(t, 0.15, 1.55) + 248 * ease(t, 2.2, 4.15)
    gz = 78 * (1 - ease(t, 1.05, 1.85)) + 65 * ease(t, 2.0, 2.7)
    gz -= 65 * ease(t, 3.9, 4.75)
    gz += 70 * ease(t, 5.02, 5.7)
    if mode == "idle":
        gx, gz = 118, 78
    if mode == "fail":
        gx = 118 + 99 * ease(t, 0.15, 1.55) - 77 * ease(t, 2.3, 3.4)
        gz = 78 * (1 - ease(t, 1.05, 1.85)) + 60 * ease(t, 2.08, 3.0)
    moving = mode in ("success", "jump", "wrong")
    cx = gx if moving and 2.0 <= t < 4.75 else (465 if moving and t >= 4.75 else 217)
    cz = max(0, gz) if moving and 2.0 <= t < 4.75 else 0
    if mode == "jump" and 3.08 <= t < 3.78:
        cx, cz = 468, 0
    if overhead:
        gy = center - 34 + 65 * ease(t, 2.0, 4.2)
        if mode in ("idle", "fail"):
            gy = center - 34
        cy = gy if moving and 2.0 <= t < 4.75 and not (mode == "jump" and 3.08 <= t < 3.78) else (tray_y if cx >= 455 else center - 34)
    else:
        gy = center - 15 - gz
        cy = (tray_y if cx >= 455 else center) - 8 - cz

    gripper = (int(gx), int(gy))
    root, elbow = (84, 74 if overhead else 139), (154, 102 if overhead else 109)
    for a, b in [(root, elbow), (elbow, gripper)]:
        cv2.line(frame, a, b, (38, 42, 48), 33, cv2.LINE_AA)
        cv2.line(frame, a, b, (153, 164, 174), 22, cv2.LINE_AA)
        cv2.line(frame, a, b, (213, 220, 226), 7, cv2.LINE_AA)
    for center_point in (root, elbow, gripper):
        cv2.circle(frame, center_point, 15, (79, 98, 117), -1, cv2.LINE_AA)
        cv2.circle(frame, center_point, 6, (196, 207, 214), -1, cv2.LINE_AA)
    opening = 13 if 1.8 < t < 4.95 and mode != "idle" else 23
    for side in (-1, 1):
        x = int(gx + opening * side)
        cv2.line(frame, (x, int(gy + 5)), (x, int(gy + 19)), (169, 186, 196), 6, cv2.LINE_AA)
    # Render an original illustration of a tabletop robot. Both views share the same simulated clock.
    def block(x, y, color, highlight):
        x, y = int(x), int(y)
        cv2.rectangle(frame, (x - 13, y - 13), (x + 13, y + 12), color, -1)
        cv2.line(frame, (x - 12, y - 12), (x + 12, y - 12), highlight, 3)
    red = ((84, 99, 225), (126, 149, 252))
    blue = ((210, 160, 80), (239, 192, 110))
    if mode == "wrong":
        block(268, center - 27 if overhead else center + 18, *red)
        block(cx, cy, *blue)
    else:
        block(cx, cy, *red)
        block(287, center + 45 if overhead else center + 18, *blue)
    cv2.putText(frame, "OVERHEAD" if overhead else "FRONT", (22, 31),
                cv2.FONT_HERSHEY_SIMPLEX, .53, (214, 225, 228), 1, cv2.LINE_AA)
    return frame


for name, mode, top in (
    ("s01", "success", False), ("s02", "wrong", False),
    ("s03", "jump", False), ("s04", "fail", False),
    ("s05", "idle", False), ("s06", "success", True), ("s07", "fail", True),
):
    destination = MEDIA / f"{name}.webm"
    writer = cv2.VideoWriter(str(destination), cv2.VideoWriter_fourcc(*"VP80"), FPS, (W, H))
    if not writer.isOpened():
        raise RuntimeError("OpenCV must support VP8 video encoding")
    for frame in range(FPS * DURATION):
        writer.write(draw(frame / FPS, mode, top))
    writer.release()
    cv2.imwrite(str(MEDIA / f"{name}.jpg"), draw(0, mode, top))
    print(destination.name, destination.stat().st_size)
