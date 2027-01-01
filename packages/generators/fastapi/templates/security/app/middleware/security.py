"""Security headers, CSRF protection and a request size limit."""

from app.middleware.errors import error

MAX_BODY_BYTES = 10 * 1024
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
HEADERS = [
    (b"x-content-type-options", b"nosniff"),
    (b"x-frame-options", b"DENY"),
    (b"referrer-policy", b"no-referrer"),
    (b"content-security-policy", b"default-src 'none'; frame-ancestors 'none'"),
    (b"cache-control", b"no-store"),
]


class SecurityMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        async def send_with_headers(message):
            if message["type"] == "http.response.start":
                message = {**message, "headers": [*message.get("headers", []), *HEADERS]}
            await send(message)

        # Other websites cannot add a custom header without a CORS preflight, which is never allowed.
        if scope["method"] not in SAFE_METHODS and dict(scope["headers"]).get(b"x-csrf-protection") != b"1":
            response = error(403, "Missing the x-csrf-protection header.")
            return await response(scope, receive, send_with_headers)

        # Read at most the limit, so a huge upload is never held in memory.
        body, more = b"", True
        while more:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            body += message.get("body", b"")
            more = message.get("more_body", False)
            if len(body) > MAX_BODY_BYTES:
                return await error(413, "Invalid request.")(scope, receive, send_with_headers)

        replayed = False

        async def replay():
            nonlocal replayed
            if replayed:
                return await receive()
            replayed = True
            return {"type": "http.request", "body": body, "more_body": False}

        await self.app(scope, replay, send_with_headers)
