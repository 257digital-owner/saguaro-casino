// Small WebSocket server (RFC 6455), so the casino runs with no npm packages to install.
'use strict';
const crypto = require('crypto');
const MAX = 8192;

function frame(op, body) {
  const n = body.length; let head;
  if (n < 126) head = Buffer.from([0x80 | op, n]);
  else if (n < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(n, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([head, body]);
}

function accept(req, socket, head, { onText, onClose }) {
  const key = req.headers['sec-websocket-key'];
  if (!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket') { socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return null; }
  const hash = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + hash + '\r\n\r\n');
  socket.setNoDelay(true); socket.setTimeout(0);

  let buf = Buffer.alloc(0), parts = [], size = 0, op0 = 0, open = true, heard = true;
  const send = (op, body) => {
    if (!open || socket.destroyed) return;
    if (socket.writableLength > 1 << 20) return socket.destroy(); // reader has stalled
    socket.write(frame(op, body));
  };
  const beat = setInterval(() => { if (!heard) return socket.destroy(); heard = false; send(9, Buffer.alloc(0)); }, 25000);
  const done = () => { if (!open) return; open = false; clearInterval(beat); onClose(); };
  const close = (code = 1000) => { const b = Buffer.alloc(2); b.writeUInt16BE(code); send(8, b); socket.end(); };

  function read(chunk) {
    heard = true; buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    while (open && buf.length >= 2) {
      const fin = buf[0] & 0x80, op = buf[0] & 15, masked = buf[1] & 0x80; let len = buf[1] & 127, at = 2;
      if (!masked || buf[0] & 0x70) return close(1002);
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); at = 4; }
      else if (len === 127) return close(1009);
      if (len > MAX) return close(1009);
      if (buf.length < at + 4 + len) return;
      const mask = buf.subarray(at, at + 4), body = Buffer.from(buf.subarray(at + 4, at + 4 + len));
      for (let i = 0; i < len; i++) body[i] ^= mask[i & 3];
      buf = buf.subarray(at + 4 + len);
      if (op === 8) { close(); return done(); }
      if (op === 9) { send(10, body); continue; }
      if (op === 10) continue;
      if (op === 1 || op === 2) { op0 = op; parts = [body]; size = len; }
      else if (op === 0 && parts.length) { parts.push(body); size += len; if (size > MAX) return close(1009); }
      else return close(1002);
      if (fin) { const all = Buffer.concat(parts); parts = []; if (op0) onText(all.toString('utf8')); }
    }
  }
  socket.on('data', read); socket.on('close', done); socket.on('error', done);
  if (head && head.length) setImmediate(read, head);
  return { send: (text) => send(1, Buffer.from(text)), close };
}
module.exports = { accept };
