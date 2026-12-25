"""Stand-ins for every outside service, so tests never touch the network."""

from types import SimpleNamespace
from typing import Any

from app.clients.bible import BibleError, Passage, Translation
from app.clients.email import EmailError, EmailMessage
from app.clients.payments import (
    CheckoutRequest,
    CheckoutStart,
    PaymentCheck,
    PaymentError,
    WebhookEvent,
)


class FakeEmail:
    """Records sent emails. `fail_with` makes the next sends fail."""

    name = "fake"

    def __init__(self) -> None:
        self.sent: list[EmailMessage] = []
        self.fail_with: EmailError | None = None

    async def send(self, message: EmailMessage) -> str:
        if self.fail_with:
            raise self.fail_with
        self.sent.append(message)
        return f"<msg-{len(self.sent)}@fake>"


class FakePush:
    """Records what would reach phones. Tokens in `gone` have removed the app."""

    def __init__(self) -> None:
        self.sent: list[dict[str, Any]] = []
        self.gone: set[str] = set()
        self.answers: dict[str, dict[str, Any]] = {}
        self.fail_with: Exception | None = None

    async def send(self, messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
        if self.fail_with:
            raise self.fail_with
        tickets = []
        for message in messages:
            if message["to"] in self.gone:
                error = {"error": "DeviceNotRegistered"}
                tickets.append({"status": "error", "details": error})
                continue
            self.sent.append(message)
            tickets.append({"status": "ok", "id": f"ticket-{message['to']}"})
        return tickets

    async def receipts(self, ticket_ids: list[str]) -> dict[str, dict[str, Any]]:
        return {key: self.answers[key] for key in ticket_ids if key in self.answers}


class FakeBible:
    name = "fake"
    bible_id = "fake-bible"

    def __init__(self) -> None:
        self.calls: list[str] = []
        self.verses: dict[str, str] = {"LUK.24.13-LUK.24.15": "[13] Two of them were going..."}

    translations = [
        Translation("fake-bible", "Test Version", "TST", "English"),
        Translation("fake-yor", "Bibeli Mimo", "YBM", "Yoruba"),
        Translation("fake-asv", "American Standard", "ASV", "English"),
    ]

    async def list_verse_ids(self, bible_id: str, chapter_id: str) -> list[str]:
        chapters = {"JHN.3": 36, "JHN.4": 54, "LUK.24": 53}
        if chapter_id not in chapters:
            raise BibleError("That chapter was not found in this translation", 404)
        return [f"{chapter_id}.{n}" for n in range(1, chapters[chapter_id] + 1)]

    async def list_translations(self) -> list[Translation]:
        self.listed = getattr(self, "listed", 0) + 1
        return list(self.translations)

    async def get_passage(self, passage_id: str, bible_id: str | None = None) -> Passage:
        bible_id = bible_id or self.bible_id
        self.calls.append(passage_id if bible_id == self.bible_id else f"{bible_id}:{passage_id}")
        if passage_id not in self.verses:
            raise BibleError("That passage was not found in this translation", 404)
        return Passage(
            passage_id=passage_id,
            reference="Luke 24:13-15",
            text=self.verses[passage_id],
            copyright="Test translation, public domain",
            bible_id=bible_id,
        )


class FakePayments:
    """A payment provider whose answers the test controls."""

    def __init__(self, name: str = "paystack") -> None:
        self.name = name
        self.checkouts: list[CheckoutRequest] = []
        self.paid: dict[str, PaymentCheck] = {}
        self.events: dict[str, WebhookEvent] = {}
        self.renewals: list[tuple[str, bool]] = []
        self.ended: list[str] = []
        self.broken = False

    async def start_checkout(self, request: CheckoutRequest) -> CheckoutStart:
        self.checkouts.append(request)
        return CheckoutStart(
            url=f"https://pay.example/{request.reference}", provider_ref=request.reference
        )

    async def verify(self, provider_ref: str) -> PaymentCheck:
        return self.paid.get(provider_ref, PaymentCheck(paid=False, amount_minor=0, currency=""))

    async def set_renewal(self, subscription_id: str, renew: bool) -> None:
        if self.broken:
            raise PaymentError("The payment provider could not be reached. Try again.")
        self.renewals.append((subscription_id, renew))

    async def end_subscription(self, subscription_id: str) -> None:
        if self.broken:
            raise PaymentError("The payment provider could not be reached. Try again.")
        self.ended.append(subscription_id)

    def parse_webhook(self, body: bytes, headers: dict[str, str]) -> WebhookEvent:
        signature = headers.get("x-test-signature", "")
        if signature not in self.events:
            raise PaymentError("Invalid signature", 401)
        return self.events[signature]


class FakeLiveKit:
    """Records server API calls (mute, remove, end room, permissions)."""

    def __init__(self) -> None:
        self.calls: list[tuple[str, Any]] = []
        self.room = self
        self.tracks: list[Any] = []
        # What get_participant's person may publish now (empty means anything).
        self.sources: list[int] = []
        # People in the room, for list_participants (identity, metadata, tracks).
        self.participants: list[Any] = []

    async def mute_published_track(self, request: Any) -> None:
        self.calls.append(("mute", request))

    async def remove_participant(self, request: Any) -> None:
        self.calls.append(("remove", request))

    async def delete_room(self, request: Any) -> None:
        self.calls.append(("delete_room", request))

    async def update_participant(self, request: Any) -> None:
        self.calls.append(("update_participant", request))

    async def get_participant(self, request: Any) -> Any:
        self.calls.append(("get_participant", request))
        return _Participant(self.tracks, self.sources, getattr(request, "identity", ""))

    async def list_participants(self, request: Any) -> Any:
        self.calls.append(("list_participants", request))
        return _ParticipantList(self.participants)

    async def send_data(self, request: Any) -> None:
        self.calls.append(("send_data", request))


class _Participant:
    def __init__(self, tracks: list[Any], sources: list[int], identity: str) -> None:
        self.tracks = tracks
        self.identity = identity
        self.metadata = '{"role": "member"}'
        self.permission = SimpleNamespace(can_publish_sources=list(sources))


class _ParticipantList:
    def __init__(self, participants: list[Any]) -> None:
        self.participants = participants


class FakeR2:
    """Cloudflare R2 (S3 API): signs links locally and keeps uploaded sizes in a dict."""

    def __init__(self) -> None:
        self.files: dict[str, int] = {}
        self.objects: dict[str, bytes] = {}
        self.deleted: list[str] = []
        self.fail_delete = False

    def generate_presigned_url(
        self,
        operation: str,
        Params: dict,  # noqa: N803 - boto3's argument names
        ExpiresIn: int,  # noqa: N803
    ) -> str:
        url = f"https://r2.example/{operation}/{Params['Key']}?expires={ExpiresIn}"
        if "ResponseContentDisposition" in Params:
            url += f"&disposition={Params['ResponseContentDisposition']}"
        if "ResponseContentType" in Params:
            url += f"&type={Params['ResponseContentType']}"
        return url

    def head_object(self, Bucket: str, Key: str) -> dict:  # noqa: N803
        from botocore.exceptions import ClientError

        if Key not in self.files:
            raise ClientError({"Error": {"Code": "404"}}, "HeadObject")
        return {"ContentLength": self.files[Key]}

    def put_object(self, Bucket: str, Key: str, Body: bytes, ContentType: str) -> None:  # noqa: N803
        self.objects[Key] = Body

    def get_object(self, Bucket: str, Key: str) -> dict:  # noqa: N803
        from io import BytesIO

        from botocore.exceptions import ClientError

        if Key not in self.objects:
            raise ClientError({"Error": {"Code": "NoSuchKey"}}, "GetObject")
        return {"Body": BytesIO(self.objects[Key])}

    def delete_object(self, Bucket: str, Key: str) -> None:  # noqa: N803
        if self.fail_delete:
            raise OSError("network down")
        self.deleted.append(Key)
        self.files.pop(Key, None)
        self.objects.pop(Key, None)
