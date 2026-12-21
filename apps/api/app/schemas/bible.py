from app.schemas.common import ApiModel


class BiblePassage(ApiModel):
    """Passage text exactly as the Bible provider returned it, with its copyright line."""

    reference: str
    passage_id: str
    text: str
    copyright: str
    cached: bool = False
