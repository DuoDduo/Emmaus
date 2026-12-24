"""Reading lists that can be longer than one answer from the database.

Supabase returns at most 1,000 rows per request and does not say that it left some out.
Lists that grow with a church (members, attendance, quiz answers) are read with `all_rows`.
"""

from collections.abc import Callable, Iterator, Sequence
from typing import Any

PAGE_SIZE = 1000
# Ids are sent in the web address, which has a length limit of its own.
IDS_PER_REQUEST = 100


async def all_rows(query: Callable[[], Any], *order_by: str) -> list[dict[str, Any]]:
    """Every row of a query, page by page.

    `query` builds the select afresh for each page. `order_by` must name columns that
    together are unique, or a row could be missed or read twice between pages.
    """
    rows: list[dict[str, Any]] = []
    while True:
        page = query()
        for column in order_by:
            page = page.order(column)
        found = (await page.range(len(rows), len(rows) + PAGE_SIZE - 1).execute()).data
        rows.extend(found)
        if len(found) < PAGE_SIZE:
            return rows


def chunks[T](items: Sequence[T], size: int = IDS_PER_REQUEST) -> Iterator[Sequence[T]]:
    for start in range(0, len(items), size):
        yield items[start : start + size]
