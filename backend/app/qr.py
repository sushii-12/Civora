import re
from io import BytesIO

import qrcode
from qrcode.image.svg import SvgPathImage


def point_code(point_id: int) -> str:
    return f"CIVORA-CP-{point_id}"


def point_code_id(code: str) -> int | None:
    match = re.fullmatch(r"CIVORA-CP-([1-9][0-9]{0,9})", code, flags=re.IGNORECASE | re.ASCII)
    if match:
        point_id = int(match[1])
        if point_id <= 2_147_483_647:
            return point_id
    return None


def point_qr_svg(point_id: int) -> bytes:
    image = qrcode.make(point_code(point_id), image_factory=SvgPathImage)
    with BytesIO() as buffer:
        image.save(buffer)
        return buffer.getvalue()
