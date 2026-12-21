"""Plain, readable emails: one heading, a few lines, one button. Every value is escaped.

A church's emails can carry its logo, its brand colour on the button, a greeting
("Hi {name},") and a sign-off, all set on its Messages page.
"""

import re
from html import escape

EMMAUS_GREEN = "#1f5c3a"
HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")


def _readable_on(color: str) -> str:
    """White or near-black text, whichever reads better on the colour."""
    r, g, b = (int(color[i : i + 2], 16) / 255 for i in (1, 3, 5))

    def channel(c: float) -> float:
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    luminance = 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
    return "#ffffff" if luminance < 0.4 else "#1b1f1c"


def render(
    *,
    church: str,
    heading: str,
    lines: list[str],
    button: str | None = None,
    url: str | None = None,
    brand_color: str | None = None,
    logo_url: str | None = None,
    greeting: str | None = None,
    signature: str | None = None,
) -> tuple[str, str]:
    """Returns (html, text) versions of the same message."""
    color = brand_color if brand_color and HEX.match(brand_color) else EMMAUS_GREEN
    paragraph = '<p style="margin:0 0 12px;line-height:1.5">{}</p>'
    body_lines = ([greeting] if greeting else []) + lines
    paragraphs = "".join(paragraph.format(escape(line)) for line in body_lines)
    action = ""
    if button and url:
        action = (
            f'<p style="margin:20px 0"><a href="{escape(url, quote=True)}" '
            f'style="background:{color};color:{_readable_on(color)};padding:10px 18px;'
            'border-radius:999px;text-decoration:none;font-weight:600">'
            f"{escape(button)}</a></p>"
        )
    sign_off = ""
    if signature:
        signed = "<br>".join(escape(line) for line in signature.splitlines())
        sign_off = f'<p style="margin:16px 0 0;line-height:1.5">{signed}</p>'
    logo = ""
    if logo_url and logo_url.startswith("https://"):
        logo = (
            f'<img src="{escape(logo_url, quote=True)}" alt="" width="40" height="40" '
            'style="display:block;border-radius:8px;margin:0 0 12px">'
        )
    html = (
        '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#1b1f1c">'
        f'{logo}<p style="margin:0 0 8px;color:#55605a;font-size:13px">{escape(church)}</p>'
        f'<h1 style="font-size:20px;margin:0 0 16px">{escape(heading)}</h1>'
        f"{paragraphs}{action}{sign_off}"
        '<p style="margin:24px 0 0;color:#55605a;font-size:12px">'
        "You can change which emails you get in your notification settings.</p></div>"
    )
    text_parts = [church, "", heading, "", *body_lines]
    if button and url:
        text_parts += ["", f"{button}: {url}"]
    if signature:
        text_parts += ["", signature]
    text_parts += ["", "You can change which emails you get in your notification settings."]
    return html, "\n".join(text_parts)
