# #file email-password
import smtplib
import ssl
from email.message import EmailMessage
from typing import Protocol
from urllib.parse import unquote, urlsplit


class MailSender(Protocol):
    """All the app needs from a mailer."""

    def send(self, to: str, subject: str, text: str) -> None: ...


class Mailer:
    """Sends through the server in SMTP_URL: smtp://user:pass@host:587 or smtps://...:465."""

    def __init__(self, smtp_url: str, sender: str):
        self.url = urlsplit(smtp_url)
        self.sender = sender

    def send(self, to: str, subject: str, text: str) -> None:
        message = EmailMessage()
        message["From"], message["To"], message["Subject"] = self.sender, to, subject
        message.set_content(text)
        secure = self.url.scheme == "smtps"
        connect = smtplib.SMTP_SSL if secure else smtplib.SMTP
        with connect(self.url.hostname, self.url.port or (465 if secure else 587), timeout=10) as server:
            server.ehlo()
            if not secure and server.has_extn("starttls"):
                server.starttls(context=ssl.create_default_context())
                secure = True
            if self.url.username:
                if not secure:
                    raise RuntimeError("Refusing to send the mail password without TLS.")
                server.login(unquote(self.url.username), unquote(self.url.password or ""))
            server.send_message(message)
