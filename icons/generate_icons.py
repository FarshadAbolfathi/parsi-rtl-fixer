#!/usr/bin/env python3
"""
Pure Python PNG icon generator for RastChin extension.
No external dependencies required - uses only stdlib struct and zlib.
"""
import struct
import zlib
import math

def make_png_chunk(chunk_type, data):
    chunk_len = len(data)
    chunk_data = chunk_type + data
    crc = zlib.crc32(chunk_data) & 0xffffffff
    return struct.pack('>I', chunk_len) + chunk_data + struct.pack('>I', crc)

def create_png(pixels, width, height):
    """Create PNG from RGBA pixel list (row-major)."""
    raw_rows = []
    for y in range(height):
        row_bytes = bytearray()
        for x in range(width):
            r, g, b, a = pixels[y][x]
            row_bytes.extend([r, g, b, a])
        raw_rows.append(b'\x00' + bytes(row_bytes))  # filter type 0 per row

    compressed = zlib.compress(b''.join(raw_rows), 9)

    signature = b'\x89PNG\r\n\x1a\n'
    ihdr = make_png_chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0))
    idat = make_png_chunk(b'IDAT', compressed)
    iend = make_png_chunk(b'IEND', b'')

    return signature + ihdr + idat + iend

def lerp(a, b, t):
    return a + (b - a) * t

def clamp(v, lo=0, hi=255):
    return max(lo, min(hi, int(v)))

def blend(bg, fg):
    """Alpha-composite fg over bg."""
    alpha = fg[3] / 255.0
    r = clamp(fg[0] * alpha + bg[0] * (1 - alpha))
    g = clamp(fg[1] * alpha + bg[1] * (1 - alpha))
    b = clamp(fg[2] * alpha + bg[2] * (1 - alpha))
    a = clamp(bg[3] + (255 - bg[3]) * alpha)
    return (r, g, b, a)

def draw_rounded_rect(pixels, width, height, x0, y0, x1, y1, rx, color):
    """Fill a rounded rectangle."""
    for y in range(height):
        for x in range(width):
            # Check if inside rounded rect
            cx = max(x0 + rx, min(x1 - rx, x))
            cy = max(y0 + rx, min(y1 - rx, y))
            dist = math.sqrt((x - cx)**2 + (y - cy)**2)
            if x >= x0 and x <= x1 and y >= y0 and y <= y1:
                # Anti-aliasing at corners
                aa = clamp(int((rx - dist + 0.5) * 255), 0, 255)
                alpha = min(color[3], aa) if dist > rx - 1 else color[3]
                c = (color[0], color[1], color[2], alpha)
                pixels[y][x] = blend(pixels[y][x], c)

def draw_rect_bar(pixels, width, height, x0, y0, bar_w, bar_h, rx, color):
    """Draw a rounded bar."""
    draw_rounded_rect(pixels, width, height, x0, y0, x0 + bar_w, y0 + bar_h, rx, color)

def draw_circle_aa(pixels, width, height, cx, cy, r, color):
    """Draw anti-aliased filled circle."""
    for y in range(max(0, int(cy - r - 1)), min(height, int(cy + r + 2))):
        for x in range(max(0, int(cx - r - 1)), min(width, int(cx + r + 2))):
            dist = math.sqrt((x - cx)**2 + (y - cy)**2)
            if dist <= r + 1:
                aa = clamp(int((r - dist + 1) * 255), 0, 255)
                alpha = min(color[3], aa)
                c = (color[0], color[1], color[2], alpha)
                pixels[y][x] = blend(pixels[y][x], c)

def draw_line_aa(pixels, width, height, x0, y0, x1, y1, thickness, color):
    """Draw anti-aliased thick line."""
    dx = x1 - x0
    dy = y1 - y0
    length = math.sqrt(dx**2 + dy**2)
    if length == 0:
        return
    nx = -dy / length  # normal
    ny = dx / length

    steps = max(int(length * 2), 1)
    for i in range(steps + 1):
        t = i / steps
        px = x0 + dx * t
        py = y0 + dy * t
        # Draw thick point
        for dy2 in range(-int(thickness) - 1, int(thickness) + 2):
            for dx2 in range(-int(thickness) - 1, int(thickness) + 2):
                dist = math.sqrt(dx2**2 + dy2**2)
                if dist <= thickness / 2 + 1:
                    gx = int(px + dx2)
                    gy = int(py + dy2)
                    if 0 <= gx < width and 0 <= gy < height:
                        aa = clamp(int((thickness / 2 + 1 - dist) * 255), 0, 255)
                        alpha = min(color[3], aa)
                        c = (color[0], color[1], color[2], alpha)
                        pixels[gy][gx] = blend(pixels[gy][gx], c)

def draw_curve(pixels, width, height, points, thickness, color, steps=80):
    """Draw a quadratic bezier curve."""
    if len(points) == 3:
        p0, p1, p2 = points
        prev = p0
        for i in range(1, steps + 1):
            t = i / steps
            # Quadratic bezier
            x = (1-t)**2 * p0[0] + 2*(1-t)*t * p1[0] + t**2 * p2[0]
            y = (1-t)**2 * p0[1] + 2*(1-t)*t * p1[1] + t**2 * p2[1]
            draw_line_aa(pixels, width, height, prev[0], prev[1], x, y, thickness, color)
            prev = (x, y)

def generate_icon(size):
    """Generate the RastChin icon at given size."""
    s = size
    pixels = [[(0, 0, 0, 0)] * s for _ in range(s)]

    # Scale factor
    f = s / 128.0

    # Background gradient (blue)
    radius = int(24 * f)
    for y in range(s):
        for x in range(s):
            # Gradient: top-left lighter blue → bottom-right darker blue
            t = (x + y) / (2 * s)
            r_bg = clamp(lerp(79, 26, t))
            g_bg = clamp(lerp(142, 86, t))
            b_bg = clamp(lerp(247, 219, t))

            # Rounded rect check
            cx = max(radius, min(s - radius, x))
            cy = max(radius, min(s - radius, y))
            dist = math.sqrt((x - cx)**2 + (y - cy)**2)

            if dist <= radius:
                aa = clamp(int((radius - dist + 0.5) * 255))
                pixels[y][x] = (r_bg, g_bg, b_bg, aa)
            elif x >= radius and x < s - radius and y >= radius and y < s - radius:
                pixels[y][x] = (r_bg, g_bg, b_bg, 255)

    white = (255, 255, 255, 220)
    white_faint = (255, 255, 255, 70)

    # --- Draw RTL text lines (right-aligned bars) ---
    bar_h = max(3, int(7 * f))
    bar_rx = max(2, int(bar_h / 2))

    if s >= 32:
        # Line 1 full
        draw_rect_bar(pixels, s, s, int(16*f), int(22*f), int(88*f), bar_h, bar_rx, white_faint)
        # Line 2 right-aligned shorter
        draw_rect_bar(pixels, s, s, int(32*f), int(36*f), int(72*f), bar_h, bar_rx, white_faint)
        # Line 3 right-aligned shorter still
        draw_rect_bar(pixels, s, s, int(48*f), int(50*f), int(56*f), bar_h, bar_rx, white_faint)

    # --- Draw ر (Ra) letter shape ---
    # Using bezier curves to draw a stylized Persian Ra

    cx_base = int(40 * f)
    cy_base = int(72 * f)
    thick = max(2.5, 7 * f)

    # Top arc of ر: goes right and curves down
    draw_curve(pixels, s, s, [
        (cx_base, cy_base - int(20*f)),
        (cx_base + int(32*f), cy_base - int(20*f)),
        (cx_base + int(32*f), cy_base)
    ], thick, white)

    # Vertical right side going down
    draw_line_aa(pixels, s, s,
        cx_base + int(32*f), cy_base - int(10*f),
        cx_base + int(32*f), cy_base + int(8*f),
        thick, white)

    # Bottom curve/tail of ر sweeping down-right
    draw_curve(pixels, s, s, [
        (cx_base, cy_base + int(2*f)),
        (cx_base - int(8*f), cy_base + int(18*f)),
        (cx_base - int(18*f), cy_base + int(20*f))
    ], thick, white)

    # --- Draw RTL arrow at bottom right ---
    ax = int(72 * f)
    ay = int(98 * f)
    arr_thick = max(1.5, 4 * f)
    arrow_color = (255, 255, 255, 230)

    # Arrow shaft (pointing left = RTL)
    draw_line_aa(pixels, s, s, ax + int(36*f), ay, ax + int(4*f), ay, arr_thick, arrow_color)
    # Arrow head
    draw_line_aa(pixels, s, s, ax + int(4*f), ay, ax + int(12*f), ay - int(7*f), arr_thick, arrow_color)
    draw_line_aa(pixels, s, s, ax + int(4*f), ay, ax + int(12*f), ay + int(7*f), arr_thick, arrow_color)

    return pixels

def save_icon(filename, size):
    pixels = generate_icon(size)
    png_data = create_png(pixels, size, size)
    with open(filename, 'wb') as f:
        f.write(png_data)
    print(f"Created {filename} ({size}x{size}, {len(png_data)} bytes)")

if __name__ == '__main__':
    import os
    os.chdir(os.path.dirname(os.path.abspath(__file__)))

    for size in [16, 32, 48, 128]:
        save_icon(f'icon{size}.png', size)
    print("All icons generated!")
