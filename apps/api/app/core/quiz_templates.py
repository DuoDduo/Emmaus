"""Ready-made Bible quizzes a leader can add to a session in one tap, then run as they
are. Each answer was checked against the passage named in the question (or the book
named in the description); the quiz is copied, so a church can edit its own copy."""

from typing import TypedDict


class _Question(TypedDict):
    prompt: str
    options: list[str]
    correct_index: int


class Template(TypedDict):
    id: str
    title: str
    description: str
    questions: list[_Question]


TEMPLATES: list[Template] = [
    {
        "id": "road-to-emmaus",
        "title": "The road to Emmaus",
        "description": "Eight questions on Luke 24:13-35.",
        "questions": [
            {
                "prompt": "How many disciples were walking to Emmaus? (Luke 24:13)",
                "options": ["One", "Two", "Three", "Twelve"],
                "correct_index": 1,
            },
            {
                "prompt": "About how far was Emmaus from Jerusalem? (Luke 24:13)",
                "options": ["About 2 miles", "About 7 miles", "About 20 miles", "About 50 miles"],
                "correct_index": 1,
            },
            {
                "prompt": "What was the name of one of the two disciples? (Luke 24:18)",
                "options": ["Cleopas", "Thomas", "Nathanael", "Barnabas"],
                "correct_index": 0,
            },
            {
                "prompt": "Why did they not recognise Jesus at first? (Luke 24:16)",
                "options": [
                    "It was too dark",
                    "Their eyes were kept from recognising him",
                    "He wore a disguise",
                    "They never looked at him",
                ],
                "correct_index": 1,
            },
            {
                "prompt": "Beginning with Moses and all the Prophets, what did Jesus explain "
                "to them? (Luke 24:27)",
                "options": [
                    "The law of the Sabbath",
                    "What the Scriptures said about himself",
                    "How to pray",
                    "The history of Israel's kings",
                ],
                "correct_index": 1,
            },
            {
                "prompt": "When were their eyes opened? (Luke 24:30-31)",
                "options": [
                    "When he blessed and broke the bread",
                    "When he called their names",
                    "When they reached the village",
                    "When he showed his hands",
                ],
                "correct_index": 0,
            },
            {
                "prompt": "What did they say about their hearts? (Luke 24:32)",
                "options": [
                    "They were heavy",
                    "They were burning within them",
                    "They were afraid",
                    "They were at peace",
                ],
                "correct_index": 1,
            },
            {
                "prompt": "What did the two do straight after Jesus vanished? (Luke 24:33)",
                "options": [
                    "Went to sleep",
                    "Returned to Jerusalem",
                    "Went on to Galilee",
                    "Stayed in Emmaus",
                ],
                "correct_index": 1,
            },
        ],
    },
    {
        "id": "life-of-jesus",
        "title": "The life of Jesus",
        "description": "Eight questions from the Gospels.",
        "questions": [
            {
                "prompt": "In which town was Jesus born? (Matthew 2:1)",
                "options": ["Nazareth", "Bethlehem", "Jerusalem", "Capernaum"],
                "correct_index": 1,
            },
            {
                "prompt": "Who baptised Jesus in the Jordan? (Mark 1:9)",
                "options": ["Peter", "John the Baptist", "Andrew", "Elijah"],
                "correct_index": 1,
            },
            {
                "prompt": "At which event did Jesus turn water into wine? (John 2:1-11)",
                "options": ["A funeral", "A wedding in Cana", "The Passover", "A harvest feast"],
                "correct_index": 1,
            },
            {
                "prompt": "How many loaves fed the five thousand? (John 6:9)",
                "options": ["Two", "Five", "Seven", "Twelve"],
                "correct_index": 1,
            },
            {
                "prompt": "Whom did Jesus raise from the dead at Bethany? (John 11)",
                "options": ["Lazarus", "Jairus", "Zacchaeus", "Bartimaeus"],
                "correct_index": 0,
            },
            {
                "prompt": "Which disciple walked on the water towards Jesus? (Matthew 14:29)",
                "options": ["John", "James", "Peter", "Philip"],
                "correct_index": 2,
            },
            {
                "prompt": "Who climbed a sycamore tree to see Jesus? (Luke 19:4)",
                "options": ["Nicodemus", "Zacchaeus", "Matthew", "Simon"],
                "correct_index": 1,
            },
            {
                "prompt": "On which day did Jesus rise from the dead? (Mark 16:2)",
                "options": [
                    "The first day of the week",
                    "The Sabbath",
                    "The day of Passover",
                    "The fortieth day",
                ],
                "correct_index": 0,
            },
        ],
    },
    {
        "id": "heroes-of-faith",
        "title": "Heroes of faith",
        "description": "Eight questions on people of the Old Testament.",
        "questions": [
            {
                "prompt": "Who built the ark? (Genesis 6)",
                "options": ["Abraham", "Noah", "Moses", "Jacob"],
                "correct_index": 1,
            },
            {
                "prompt": "Whom did God call to leave his country for a land he would show him? "
                "(Genesis 12:1)",
                "options": ["Isaac", "Abram", "Lot", "Joseph"],
                "correct_index": 1,
            },
            {
                "prompt": "Who was sold into Egypt by his brothers? (Genesis 37)",
                "options": ["Benjamin", "Joseph", "Reuben", "Judah"],
                "correct_index": 1,
            },
            {
                "prompt": "Who led Israel out of Egypt? (Exodus 3-14)",
                "options": ["Aaron", "Joshua", "Moses", "Caleb"],
                "correct_index": 2,
            },
            {
                "prompt": "Whose army marched around Jericho? (Joshua 6)",
                "options": ["Gideon", "Joshua", "Samson", "Saul"],
                "correct_index": 1,
            },
            {
                "prompt": "Who was a prophet and judge of Israel in the days of Barak? (Judges 4)",
                "options": ["Ruth", "Deborah", "Esther", "Hannah"],
                "correct_index": 1,
            },
            {
                "prompt": "With what did David defeat Goliath? (1 Samuel 17)",
                "options": ["A sword", "A sling and a stone", "A spear", "His bare hands"],
                "correct_index": 1,
            },
            {
                "prompt": "Who was kept safe in the lions' den? (Daniel 6)",
                "options": ["Daniel", "Elijah", "Jonah", "Nehemiah"],
                "correct_index": 0,
            },
        ],
    },
]

BY_ID: dict[str, Template] = {template["id"]: template for template in TEMPLATES}
