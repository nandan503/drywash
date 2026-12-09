"""Pure-Python minimal QR Code (Model 2, Level L, Versions 1-6 Byte mode) SVG generator."""

from typing import List

# GF(256) with primitive polynomial 0x11D
_EXP = [0] * 512
_LOG = [0] * 256
_x = 1
for _i in range(255):
    _EXP[_i] = _x
    _LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11D
for _i in range(255, 512):
    _EXP[_i] = _EXP[_i - 255]


def _gf_mul(a: int, b: int) -> int:
    if a == 0 or b == 0:
        return 0
    return _EXP[_LOG[a] + _LOG[b]]


def _rs_gen_poly(degree: int) -> List[int]:
    poly = [1]
    for i in range(degree):
        nxt = [0] * (len(poly) + 1)
        factor = _EXP[i]
        for j, coeff in enumerate(poly):
            nxt[j] ^= coeff
            nxt[j + 1] ^= _gf_mul(coeff, factor)
        poly = nxt
    return poly


def _rs_encode(data: List[int], ec_len: int) -> List[int]:
    gen = _rs_gen_poly(ec_len)
    buf = list(data) + [0] * ec_len
    for i in range(len(data)):
        coef = buf[i]
        if coef != 0:
            for j in range(1, len(gen)):
                buf[i + j] ^= _gf_mul(gen[j], coef)
    return buf[len(data):]


# (version, total_data_codewords, ec_codewords_per_block, blocks) for Level L
_VERSIONS = [
    (1, 19, 7, 1),
    (2, 34, 10, 1),
    (3, 55, 15, 1),
    (4, 80, 20, 1),
    (5, 108, 26, 1),
    (6, 136, 18, 2),
]

_ALIGN_POS = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
}


def _choose_version(byte_len: int):
    # 4 bits mode + 8 bits length + byte_len*8 + 4 bits terminator
    needed_bits = 12 + byte_len * 8
    for ver, data_cw, ec_cw, blocks in _VERSIONS:
        if needed_bits <= data_cw * 8:
            return ver, data_cw, ec_cw, blocks
    return None


def _build_codewords(payload: bytes, ver: int, data_cw: int, ec_cw: int, blocks: int) -> List[int]:
    bits: List[int] = []

    def push(val: int, width: int):
        for shift in range(width - 1, -1, -1):
            bits.append((val >> shift) & 1)

    push(0b0100, 4)  # Byte mode
    push(len(payload), 8)
    for b in payload:
        push(b, 8)

    cap_bits = data_cw * 8
    term = min(4, cap_bits - len(bits))
    push(0, term)
    while len(bits) % 8 != 0:
        bits.append(0)

    codewords = []
    for i in range(0, len(bits), 8):
        val = 0
        for j in range(8):
            val = (val << 1) | bits[i + j]
        codewords.append(val)

    pad_bytes = [0xEC, 0x11]
    idx = 0
    while len(codewords) < data_cw:
        codewords.append(pad_bytes[idx % 2])
        idx += 1

    # Split into blocks and interleave
    per_block = data_cw // blocks
    data_blocks = [codewords[i * per_block:(i + 1) * per_block] for i in range(blocks)]
    ec_blocks = [_rs_encode(blk, ec_cw) for blk in data_blocks]

    interleaved: List[int] = []
    for i in range(per_block):
        for blk in data_blocks:
            interleaved.append(blk[i])
    for i in range(ec_cw):
        for blk in ec_blocks:
            interleaved.append(blk[i])
    return interleaved


def _place_patterns(size: int, ver: int):
    grid = [[None for _ in range(size)] for _ in range(size)]
    reserved = [[False for _ in range(size)] for _ in range(size)]

    def set_mod(r: int, c: int, val: int):
        grid[r][c] = val
        reserved[r][c] = True

    def add_finder(r0: int, c0: int):
        for dr in range(-1, 8):
            for dc in range(-1, 8):
                r, c = r0 + dr, c0 + dc
                if 0 <= r < size and 0 <= c < size:
                    if dr in (-1, 7) or dc in (-1, 7):
                        set_mod(r, c, 0)
                    elif dr in (0, 6) or dc in (0, 6) or (2 <= dr <= 4 and 2 <= dc <= 4):
                        set_mod(r, c, 1)
                    else:
                        set_mod(r, c, 0)

    add_finder(0, 0)
    add_finder(0, size - 7)
    add_finder(size - 7, 0)

    # Timing patterns
    for i in range(8, size - 8):
        bit = 1 if i % 2 == 0 else 0
        if not reserved[6][i]:
            set_mod(6, i, bit)
        if not reserved[i][6]:
            set_mod(i, 6, bit)

    # Alignment patterns
    centers = _ALIGN_POS[ver]
    for r in centers:
        for c in centers:
            if reserved[r][c]:
                continue
            for dr in range(-2, 3):
                for dc in range(-2, 3):
                    val = 1 if (abs(dr) == 2 or abs(dc) == 2 or (dr == 0 and dc == 0)) else 0
                    set_mod(r + dr, c + dc, val)

    # Reserve format info + dark module
    set_mod(size - 8, 8, 1)
    for i in range(9):
        if not reserved[8][i]:
            reserved[8][i] = True
            grid[8][i] = 0
        if not reserved[i][8]:
            reserved[i][8] = True
            grid[i][8] = 0
    for i in range(8):
        reserved[8][size - 1 - i] = True
        grid[8][size - 1 - i] = 0
    for i in range(7):
        reserved[size - 1 - i][8] = True
        grid[size - 1 - i][8] = 0

    return grid, reserved


def _apply_format_info(grid, size: int, mask_id: int):
    # Level L (01) + mask_id (3 bits) -> 15-bit BCH(15,5) ^ 0x5412
    data = (0b01 << 3) | mask_id
    rem = data << 10
    gen = 0b10100110111
    for shift in range(4, -1, -1):
        if rem & (1 << (shift + 10)):
            rem ^= gen << shift
    fmt = ((data << 10) | rem) ^ 0b101010000010010

    bits = [(fmt >> i) & 1 for i in range(15)]
    coords_a = [
        (8, 0), (8, 1), (8, 2), (8, 3), (8, 4), (8, 5), (8, 7), (8, 8),
        (7, 8), (5, 8), (4, 8), (3, 8), (2, 8), (1, 8), (0, 8),
    ]
    coords_b = [
        (size - 1, 8), (size - 2, 8), (size - 3, 8), (size - 4, 8),
        (size - 5, 8), (size - 6, 8), (size - 7, 8),
        (8, size - 8), (8, size - 7), (8, size - 6), (8, size - 5),
        (8, size - 4), (8, size - 3), (8, size - 2), (8, size - 1),
    ]
    for idx in range(15):
        bit = bits[14 - idx]
        ra, ca = coords_a[idx]
        rb, cb = coords_b[idx]
        grid[ra][ca] = bit
        grid[rb][cb] = bit


def generate_qr_svg(text: str, module_px: int = 5, fg: str = "#0A192F", bg: str = "#FFFFFF") -> str:
    """Render an ISO QR Code SVG for short strings (up to ~134 UTF-8 bytes)."""
    payload = text.encode("utf-8")
    chosen = _choose_version(len(payload))
    if not chosen:
        payload = payload[:130]
        chosen = _choose_version(len(payload))
    ver, data_cw, ec_cw, blocks = chosen
    size = 17 + 4 * ver

    codewords = _build_codewords(payload, ver, data_cw, ec_cw, blocks)
    bit_stream = []
    for cw in codewords:
        for s in range(7, -1, -1):
            bit_stream.append((cw >> s) & 1)

    grid, reserved = _place_patterns(size, ver)

    # Place data bits in zig-zag with mask 0 ((r + c) % 2 == 0)
    mask_id = 0
    bit_idx = 0
    col = size - 1
    upward = True
    while col > 0:
        if col == 6:
            col -= 1
        rows = range(size - 1, -1, -1) if upward else range(size)
        for r in rows:
            for dc in (0, -1):
                c = col + dc
                if not reserved[r][c]:
                    bit = bit_stream[bit_idx] if bit_idx < len(bit_stream) else 0
                    bit_idx += 1
                    if (r + c) % 2 == 0:
                        bit ^= 1
                    grid[r][c] = bit
        col -= 2
        upward = not upward

    _apply_format_info(grid, size, mask_id)

    quiet = 3
    dim = (size + quiet * 2) * module_px
    rects = []
    for r in range(size):
        for c in range(size):
            if grid[r][c] == 1:
                x = (c + quiet) * module_px
                y = (r + quiet) * module_px
                rects.append(f'<rect x="{x}" y="{y}" width="{module_px}" height="{module_px}"/>')

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {dim} {dim}" '
        f'width="{dim}" height="{dim}" role="img" aria-label="UPI Payment QR Code">'
        f'<rect width="{dim}" height="{dim}" fill="{bg}" rx="8"/>'
        f'<g fill="{fg}">{"".join(rects)}</g></svg>'
    )
