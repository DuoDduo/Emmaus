from app.schemas.common import ApiModel


class BiblePassage(ApiModel):
    """Passage text exactly as the Bible provider returned it, with its copyright line."""

    reference: str
    passage_id: str
    text: str
    copyright: str
    cached: bool = False
    # The translation the text is from.
    bible_id: str = ""


class BibleTranslation(ApiModel):
    id: str
    name: str
    abbreviation: str
    language: str


class BibleTranslations(ApiModel):
    """Every translation the deployment's API.Bible key can use, and the default one."""

    default_id: str
    translations: list[BibleTranslation]


class BibleVerseNumbers(ApiModel):
    """Available numbered verses in this translation's chapter."""

    verses: list[int]
