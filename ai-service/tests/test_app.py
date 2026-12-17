from fastapi.testclient import TestClient
from trovui_ai import app as module

ROOMS = [
    {"id": 1, "status": "available", "district": "Thủ Đức", "price": 2800000, "type": "Phòng trọ", "amenities": ["Ban công"]},
    {"id": 2, "status": "available", "district": "Bình Thạnh", "price": 4200000, "type": "Studio", "amenities": ["Nội thất"]},
    {"id": 3, "status": "occupied", "district": "Thủ Đức", "price": 2500000, "type": "Phòng trọ", "amenities": []},
]


def test_auth_required(monkeypatch):
    monkeypatch.setenv("AI_SERVICE_TOKEN", "test-token")
    client = TestClient(module.app)
    assert client.post("/chat", json={"message": "Tìm phòng", "role": "tenant", "rooms": [], "invoices": []}).status_code == 401


def test_real_candidates_and_price_filter(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    result = module.answer(module.ChatRequest(message="Phòng dưới 3 triệu ở Thủ Đức có ban công", role="tenant", rooms=ROOMS, invoices=[]))
    assert result["roomIds"] == [1]
    assert result["provider"] == "rules"


def test_type_filter_and_no_invented_room(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    result = module.answer(module.ChatRequest(message="Studio dưới 3 triệu", role="tenant", rooms=ROOMS, invoices=[]))
    assert result["roomIds"] == []


def test_invoice_uses_authorized_database_totals():
    result = module.answer(module.ChatRequest(message="Xem hóa đơn", role="tenant", rooms=[], invoices=[{"month": "2026-10", "room": "P201", "status": "unpaid", "total": 3477000}]))
    assert "3.477.000" in result["reply"]
    assert result["provider"] == "database"


def test_provider_failure_is_explicit_fallback(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-not-real")
    def unavailable(*args, **kwargs):
        raise TimeoutError("test")
    monkeypatch.setattr(module.httpx, "post", unavailable)
    _, provider = module.extract("dưới 3 triệu")
    assert provider == "rules_fallback"


def test_followup_uses_most_recent_budget_and_district(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    criteria, _ = module.extract("Dưới 3 triệu ở Thủ Đức\nĐổi sang Bình Thạnh, ngân sách 5 triệu")
    assert criteria.district == "Bình Thạnh"
    assert criteria.max_price == 5000000


def test_pending_rejected_and_hidden_rooms_are_never_recommended(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    for status in ["pending", "rejected", "hidden"]:
        rooms = [{**ROOMS[0], "reviewStatus": status}, {**ROOMS[1], "reviewStatus": "approved"}]
        result = module.answer(module.ChatRequest(message="Tìm phòng", role="tenant", rooms=rooms, invoices=[]))
        assert result["roomIds"] == [2]
        owner = module.answer(module.ChatRequest(message="Phòng trống", role="landlord", rooms=rooms, invoices=[]))
        assert owner["roomIds"] == [2]
