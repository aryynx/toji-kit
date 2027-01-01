// A tiny local test mailbox, so password reset works without Docker. It keeps mail in memory only.
// SMTP on 127.0.0.1:1025, web page on http://127.0.0.1:8025 with the same two API paths as Mailpit.
import { createServer as createHttp } from "node:http";
import { createServer as createSmtp } from "node:net";

const mail = [];

/** Undoes the quoted-printable encoding mail libraries use for long lines. */
const decode = (text) =>
  text.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));

createSmtp((socket) => {
  let buffer = "";
  let data = false;
  let to = "";
  const say = (line) => socket.write(`${line}\r\n`);
  say("220 tojikit mailbox");
  socket.on("error", () => {});
  socket.on("data", (chunk) => {
    buffer += chunk.toString("latin1");
    if (buffer.length > 100_000) return socket.destroy();
    for (;;) {
      if (data) {
        const end = buffer.indexOf("\r\n.\r\n");
        if (end < 0) return;
        const message = buffer.slice(0, end);
        buffer = buffer.slice(end + 5);
        data = false;
        const body = message.slice(message.indexOf("\r\n\r\n") + 4);
        mail.unshift({ ID: String(mail.length + 1), To: to, Text: decode(body) });
        mail.splice(50);
        say("250 saved");
        continue;
      }
      const end = buffer.indexOf("\r\n");
      if (end < 0) return;
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const command = line.slice(0, 4).toUpperCase();
      if (command === "DATA") {
        data = true;
        say("354 go on");
      } else if (command === "QUIT") {
        socket.end("221 bye\r\n");
        return;
      } else {
        if (command === "RCPT") to = (/<([^>]*)>/.exec(line)?.[1] ?? "").toLowerCase();
        say("250 ok");
      }
    }
  });
}).listen(1025, "127.0.0.1", () => console.log("SMTP on 127.0.0.1:1025"));

createHttp((request, response) => {
  // Only this computer's own name, so another website cannot read the mail by DNS rebinding.
  if (!/^(127\.0\.0\.1|localhost):8025$/.test(request.headers.host ?? "")) return response.writeHead(421).end();
  const url = new URL(request.url, "http://127.0.0.1");
  const json = (value) => response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(value));
  if (url.pathname === "/api/v1/search") {
    const wanted = (url.searchParams.get("query") ?? "").replace(/^to:/, "").toLowerCase();
    return json({ messages: mail.filter((item) => item.To === wanted) });
  }
  const id = /^\/api\/v1\/message\/(\d+)$/.exec(url.pathname)?.[1];
  if (id) return json(mail.find((item) => item.ID === id) ?? {});
  response.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
  response.end(mail.map((item) => `To: ${item.To}\n\n${item.Text}`).join("\n\n----------\n\n") || "No mail yet.");
}).listen(8025, "127.0.0.1", () => console.log("Mail on http://127.0.0.1:8025"));
