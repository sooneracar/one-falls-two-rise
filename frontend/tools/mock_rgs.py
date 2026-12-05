"""Local mock of the Stake Engine RGS for testing the live path (no real money, no account).

Serves the frontend folder and answers like the RGS (docs/rgs_docs/RGS.md): /wallet/authenticate, /wallet/balance,
/wallet/play, /wallet/end-round, /bet/event and GET /bet/replay/{game}/{version}/{mode}/{event}, playing the demo
books. Amounts in millionths. A round that pays stays open until /wallet/end-round.

    python3 frontend/tools/mock_rgs.py [--port 8790] [--open-round]
    then open http://localhost:8790/index.html?sessionID=test&rgs_url=http://localhost:8790

--open-round starts with an unfinished paying round (tests resume).
"""
import argparse
import gzip
import json
import os
import random
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

FRONTEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COST = {"BASE": 1, "ANTE": 2, "BONUS": 200, "SUPER": 400}
LEVELS = [100000, 200000, 400000, 600000, 800000, 1000000, 2000000, 4000000, 10000000, 20000000, 100000000]


def load_books():
    books = {}
    for mode in ("base", "ante", "bonus", "super"):
        with gzip.open(os.path.join(FRONTEND, "demo", f"books_{mode}.json.gz"), "rt", encoding="utf-8") as f:
            data = json.load(f)
        books[mode.upper()] = data["random"]  # drawn with the lookup-table weights: real frequencies
    return books


class State:
    balance = 1000 * 1_000_000
    open_round = None
    events_seen = None


def make_round(book, amount, mode):
    payout = amount * book["payoutMultiplier"] // 100
    return {"betID": random.randrange(10**9), "amount": amount, "payout": payout,
            "payoutMultiplier": book["payoutMultiplier"] / 100, "costMultiplier": COST[mode],
            "active": payout > 0, "mode": mode, "event": None, "state": book["events"]}


class Handler(SimpleHTTPRequestHandler):
    books = None

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=FRONTEND, **kwargs)

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def reply(self, code, body):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def wallet(self):
        return {"amount": State.balance, "currency": "USD"}

    def do_GET(self):
        if self.path.startswith("/bet/replay/"):
            parts = self.path.split("/")
            mode = parts[5].upper() if len(parts) > 5 else "BASE"
            book = random.Random(parts[-1]).choice(self.books.get(mode, self.books["BASE"]))
            return self.reply(200, {"payoutMultiplier": book["payoutMultiplier"] / 100, "costMultiplier": COST.get(mode, 1),
                                    "state": book["events"]})
        return super().do_GET()

    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        body = json.loads(self.rfile.read(length) or b"{}")
        if not body.get("sessionID"):
            return self.reply(400, {"error": "ERR_IS", "message": "missing session"})
        if self.path == "/wallet/authenticate":
            return self.reply(200, {"balance": self.wallet(), "round": State.open_round,
                                    "config": {"minBet": LEVELS[0], "maxBet": LEVELS[-1], "stepBet": 100000,
                                               "defaultBetLevel": 1000000, "betLevels": LEVELS,
                                               "jurisdiction": {"socialCasino": False, "disabledTurbo": False}}})
        if self.path == "/wallet/balance":
            return self.reply(200, {"balance": self.wallet()})
        if self.path == "/wallet/play":
            if State.open_round:
                return self.reply(400, {"error": "ERR_VAL", "message": "round still open"})
            mode, amount = body.get("mode", "BASE").upper(), int(body.get("amount", 0))
            if mode not in COST or amount not in LEVELS:
                return self.reply(400, {"error": "ERR_VAL", "message": "bad mode or amount"})
            cost = amount * COST[mode]
            if cost > State.balance:
                return self.reply(400, {"error": "ERR_IPB", "message": "insufficient balance"})
            State.balance -= cost
            rnd = make_round(random.choice(self.books[mode]), amount, mode)
            State.open_round = rnd if rnd["active"] else None
            return self.reply(200, {"balance": self.wallet(), "round": rnd})
        if self.path == "/wallet/end-round":
            if State.open_round:
                State.balance += State.open_round["payout"]
                State.open_round = None
            return self.reply(200, {"balance": self.wallet()})
        if self.path == "/bet/event":
            State.events_seen = body.get("event")
            return self.reply(200, {"event": body.get("event")})
        return self.reply(404, {"error": "ERR_VAL"})

    def log_message(self, fmt, *args):
        if "/wallet/" in self.path or "/bet/" in self.path:
            super().log_message(fmt, *args)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8790)
    parser.add_argument("--open-round", action="store_true")
    args = parser.parse_args()
    Handler.books = load_books()
    if args.open_round:
        paying = [b for b in Handler.books["BASE"] if b["payoutMultiplier"] > 0]
        State.balance -= 1_000_000
        State.open_round = make_round(random.choice(paying), 1_000_000, "BASE")
    print(f"mock RGS on http://localhost:{args.port}/index.html?sessionID=test&rgs_url=http://localhost:{args.port}")
    ThreadingHTTPServer(("", args.port), Handler).serve_forever()


if __name__ == "__main__":
    main()
