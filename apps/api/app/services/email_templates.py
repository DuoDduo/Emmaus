"""Plain, readable emails: one heading, a few lines, one button. Every value is escaped."""

from html import escape


def render(
    *,
    church: str,
    heading: str,
    lines: list[str],
    button: str | None = None,
    url: str | None = None,
) -> tuple[str, str]:
    """Returns (html, text) versions of the same message."""
    paragraphs = "".join(
        f'<p style="margin:0 0 12px;line-height:1.5">{escape(line)}</p>' for line in lines
    )
    action = ""
    if button and url:
        action = (
            f'<p style="margin:20px 0"><a href="{escape(url, quote=True)}" '
            'style="background:#1f5c3a;color:#ffffff;padding:10px 18px;border-radius:999px;'
            f'text-decoration:none;font-weight:600">{escape(button)}</a></p>'
        )
    html = (
        '<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#1b1f1c">'
        f'<p style="margin:0 0 8px;color:#55605a;font-size:13px">{escape(church)}</p>'
        f'<h1 style="font-size:20px;margin:0 0 16px">{escape(heading)}</h1>'
        f"{paragraphs}{action}"
        '<p style="margin:24px 0 0;color:#55605a;font-size:12px">'
        "You can change which emails you get in your notification settings.</p></div>"
    )
    text_parts = [church, "", heading, "", *lines]
    if button and url:
        text_parts += ["", f"{button}: {url}"]
    text_parts += ["", "You can change which emails you get in your notification settings."]
    return html, "\n".join(text_parts)
