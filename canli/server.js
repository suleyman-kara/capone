// Kamera telefonu canlı izleme sitesi
// Çalıştırma: node server.js   ->  http://127.0.0.1:8765
// Bağımlılık yok: sadece Node.js + ../platform-tools/adb.exe + vendor/scrcpy-server (v5.1)
'use strict';

const http = require('http');
const net = require('net');
const fs = require('fs');
const path = require('path');
const { execFile, spawn } = require('child_process');

const PORT = Number(process.env.PORT) || 8765;
const ROOT = path.resolve(__dirname, '..');
const ADB = path.join(ROOT, 'platform-tools', 'adb.exe');
const SERVER_JAR = path.join(__dirname, 'vendor', 'scrcpy-server');
const SERVER_VERSION = '5.1';
const DEVICE_JAR = '/data/local/tmp/scrcpy-server.jar';
const KAYIT_DIR = path.join(ROOT, 'Kayitlar');
const PHONE_DIR = '/sdcard/DCIM/Camera';

const QUALITY = {
  dusuk: { fps: 15, bitrate: 1500000, maxSize: 1024 },
  normal: { fps: 30, bitrate: 4000000, maxSize: 0 },
};

// ---------------------------------------------------------------- adb helpers
function adb(args, { serial, timeout = 30000, encoding = 'utf8' } = {}) {
  const full = serial ? ['-s', serial, ...args] : args;
  return new Promise((resolve, reject) => {
    execFile(ADB, full, { timeout, encoding, maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      if (err) { err.message += ' ' + (stderr || ''); return reject(err); }
      resolve(typeof stdout === 'string' ? stdout.replace(/\r/g, '') : stdout);
    });
  });
}
const shell = (serial, cmd, opts = {}) => adb(['shell', cmd], { serial, ...opts });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function listDevices() {
  const out = await adb(['devices']);
  return out.split('\n').slice(1).map((l) => l.trim().split(/\s+/)).filter((p) => p.length === 2)
    .map(([serial, state]) => ({ serial, state, wifi: /:\d+$/.test(serial) }));
}

// USB varsa USB, yoksa Wi-Fi bağlantısını seç
async function pickDevice() {
  const devs = (await listDevices()).filter((d) => d.state === 'device');
  return devs.find((d) => !d.wifi) || devs.find((d) => d.wifi) || null;
}

// ---------------------------------------------------------------- stream session
let session = null; // { serial, proc, video, control, width, height, res }

function stopSession(reason) {
  const s = session;
  if (!s) return;
  session = null;
  console.log('Yayın durdu:', reason || '');
  try { s.control && s.control.destroy(); } catch {}
  try { s.video && s.video.destroy(); } catch {}
  try { s.proc && s.proc.kill(); } catch {}
  try { if (!s.res.writableEnded) s.res.end(); } catch {}
  if (s.port) adb(['forward', '--remove', `tcp:${s.port}`], { serial: s.serial }).catch(() => {});
}

function connectOnce(port, expectDummy) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(port, '127.0.0.1');
    let done = false;
    const fail = (e) => { if (!done) { done = true; sock.destroy(); reject(e || new Error('kapandı')); } };
    sock.once('error', fail);
    sock.once('close', () => fail());
    if (!expectDummy) {
      sock.once('connect', () => { done = true; sock.removeAllListeners(); resolve({ sock, rest: null }); });
      return;
    }
    const t = setTimeout(() => fail(new Error('zaman aşımı')), 1500);
    sock.once('data', (buf) => {
      clearTimeout(t);
      if (done) return;
      done = true;
      sock.removeAllListeners();
      sock.pause();
      resolve({ sock, rest: buf.length > 1 ? buf.subarray(1) : null });
    });
  });
}

async function startSession(res, quality, force) {
  if (session && !force) {
    const e = new Error('Canlı görüntü başka bir sekmede açık');
    e.code = 409;
    throw e;
  }
  stopSession('yayın bu sekmeye alındı');
  const dev = await pickDevice();
  if (!dev) throw new Error('Telefon bağlı değil');
  const serial = dev.serial;
  const q = QUALITY[quality] || QUALITY.normal;

  // Sunucu dosyasını telefona gönder (boyut farklıysa)
  const localSize = fs.statSync(SERVER_JAR).size;
  const remoteSize = (await shell(serial, `stat -c %s ${DEVICE_JAR} 2>/dev/null`).catch(() => '')).trim();
  if (String(localSize) !== remoteSize) await adb(['push', SERVER_JAR, DEVICE_JAR], { serial, timeout: 60000 });

  const scid = (Math.floor(Math.random() * 0x7fffffff)).toString(16).padStart(8, '0');
  // adb boş bir PC portu seçer (tcp:0), böylece başka bir oturumla çakışmaz
  const port = Number((await adb(['forward', 'tcp:0', `localabstract:scrcpy_${scid}`], { serial })).trim());

  const args = [
    `scid=${scid}`, 'log_level=warn', 'tunnel_forward=true', 'audio=false', 'control=true',
    'send_device_meta=false', `video_bit_rate=${q.bitrate}`, `max_fps=${q.fps}`,
    'cleanup=true', 'power_off_on_close=false',
  ];
  if (q.maxSize) args.push(`max_size=${q.maxSize}`);
  const proc = spawn(ADB, ['-s', serial, 'shell',
    `CLASSPATH=${DEVICE_JAR} app_process / com.genymobile.scrcpy.Server ${SERVER_VERSION} ${args.join(' ')}`],
    { windowsHide: true });
  proc.stdout.on('data', (d) => process.stdout.write('[telefon] ' + d));
  proc.stderr.on('data', (d) => process.stdout.write('[telefon] ' + d));

  const s = { serial, proc, port, video: null, control: null, width: 0, height: 0, res, wifi: dev.wifi };
  session = s;
  proc.on('exit', () => { if (session === s) stopSession('telefon tarafı kapandı'); });

  // Video soketi (ilk soket, dummy byte ile hazır olduğunu anlarız)
  let first = null;
  for (let i = 0; i < 40 && session === s; i++) {
    try { first = await connectOnce(port, true); break; } catch { await sleep(150); }
  }
  if (!first || session !== s) { stopSession('bağlanamadı'); throw new Error('Telefondaki yayın sunucusu başlamadı'); }
  s.video = first.sock;
  const ctl = await connectOnce(port, false);
  s.control = ctl.sock;
  s.control.on('data', () => {}); // cihaz mesajları (pano vb.) yok sayılır
  s.control.on('error', () => {});

  res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Serial': serial });
  if (first.rest) res.write(first.rest);
  // Video boyutunu kontrol mesajları için takip et (oturum paketi: MSB=1, 12 bayt)
  let headerParsed = 0; // codec id okunup okunmadığı
  s.video.on('data', (buf) => {
    if (!res.write(buf)) { s.video.pause(); res.once('drain', () => s.video && s.video.resume()); }
    sniff(buf);
  });
  // Basit bir ayrıştırıcı: sadece boyutu yakalamak için akışı takip eder
  let pending = Buffer.alloc(0);
  function sniff(buf) {
    pending = pending.length ? Buffer.concat([pending, buf]) : buf;
    if (!headerParsed) { if (pending.length < 4) return; pending = pending.subarray(4); headerParsed = 1; }
    while (pending.length >= 12) {
      if (pending[0] & 0x80) {
        s.width = pending.readUInt32BE(4); s.height = pending.readUInt32BE(8);
        pending = pending.subarray(12);
      } else {
        const size = pending.readUInt32BE(8);
        if (pending.length < 12 + size) break;
        pending = pending.subarray(12 + size);
      }
    }
    if (pending.length) pending = Buffer.from(pending); // büyük tamponları serbest bırak
  }
  if (first.rest) sniff(first.rest);
  s.video.resume();
  s.video.on('close', () => { if (session === s) stopSession('video soketi kapandı'); });
  s.video.on('error', () => {});
  res.on('close', () => { if (session === s) stopSession('tarayıcı ayrıldı'); });
}

// ---------------------------------------------------------------- control messages
function sendControl(buf) {
  if (!session || !session.control) throw new Error('Yayın açık değil');
  session.control.write(buf);
}
function keyMsg(action, keycode) {
  const b = Buffer.alloc(14);
  b[0] = 0; b[1] = action; b.writeUInt32BE(keycode, 2); b.writeUInt32BE(0, 6); b.writeUInt32BE(0, 10);
  return b;
}
function touchMsg(action, x, y) {
  const b = Buffer.alloc(32);
  b[0] = 2; b[1] = action;
  b.writeBigUInt64BE(0xfffffffffffffffen, 2); // POINTER_ID_GENERIC_FINGER (-2)
  b.writeInt32BE(Math.round(x), 10); b.writeInt32BE(Math.round(y), 14);
  b.writeUInt16BE(session.width, 18); b.writeUInt16BE(session.height, 20);
  b.writeUInt16BE(action === 1 ? 0 : 0xffff, 22); // basınç
  b.writeUInt32BE(0, 24); b.writeUInt32BE(0, 28); // parmak: buton yok
  return b;
}

// ---------------------------------------------------------------- phone info
async function status() {
  const devices = await listDevices().catch(() => []);
  const dev = devices.find((d) => d.state === 'device' && !d.wifi) || devices.find((d) => d.state === 'device');
  const out = { devices, serial: dev ? dev.serial : null, streaming: !!session, streamSerial: session ? session.serial : null };
  if (!dev) return out;
  try {
    const txt = await shell(dev.serial, [
      'dumpsys battery | grep -E "^  (level|status|temperature|USB powered|AC powered):"',
      'echo "protect: $(settings get global protect_battery)"',
      'echo "wifi_on: $(settings get global wifi_on)"',
      'echo "airplane: $(settings get global airplane_mode_on)"',
      'echo "ip: $(ip -f inet addr show wlan0 2>/dev/null | grep -o "inet [0-9.]*" | cut -d" " -f2)"',
      'echo "free: $(df -h /data | tail -1 | awk \'{print $4}\')"',
      'echo "screen: $(dumpsys power | grep -m1 -o "mWakefulness=[A-Za-z]*")"',
    ].join('; '), { serial: dev.serial, timeout: 10000 });
    const g = (re) => { const m = txt.match(re); return m ? m[1].trim() : null; };
    out.battery = {
      level: Number(g(/level: (\d+)/)), temp: Number(g(/temperature: (\d+)/)) / 10,
      charging: g(/status: (\d+)/) === '2', usbPower: g(/USB powered: (\w+)/) === 'true',
      protect: g(/protect: (\d+)/) === '1',
    };
    out.wifiOn = g(/wifi_on: (\d+)/) === '1';
    out.airplane = g(/airplane: (\d+)/) === '1';
    out.ip = g(/ip: ([0-9.]*)/) || null;
    out.free = g(/free: (\S+)/);
    out.screen = g(/mWakefulness=(\w+)/);
  } catch (e) { out.error = e.message; }
  return out;
}

async function listPhoneFiles(serial) {
  const txt = await shell(serial, `cd ${PHONE_DIR} 2>/dev/null && for f in *; do [ -f "$f" ] && stat -c "%n|%s|%Y" "$f"; done`);
  return txt.split('\n').filter(Boolean).map((l) => {
    const [name, size, mtime] = l.split('|');
    const d = new Date(Number(mtime) * 1000);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const local = path.join(KAYIT_DIR, day, name);
    let copied = false;
    try { copied = fs.statSync(local).size === Number(size); } catch {}
    return { name, size: Number(size), mtime: Number(mtime), day, copied };
  }).sort((a, b) => b.mtime - a.mtime);
}

let transfer = null; // { done, total, current, errors, deleted }
async function runTransfer(serial, deleteAfter) {
  transfer = { done: 0, total: 0, current: 'liste okunuyor…', errors: [], deleted: 0, finished: false };
  const files = (await listPhoneFiles(serial)).filter((f) => !f.copied || deleteAfter);
  transfer.total = files.length;
  for (const f of files) {
    transfer.current = f.name;
    const dir = path.join(KAYIT_DIR, f.day);
    const local = path.join(dir, f.name);
    try {
      fs.mkdirSync(dir, { recursive: true });
      let ok = false;
      try { ok = fs.statSync(local).size === f.size; } catch {}
      if (!ok) {
        await adb(['pull', '-a', `${PHONE_DIR}/${f.name}`, local], { serial, timeout: 30 * 60 * 1000 });
        ok = fs.statSync(local).size === f.size;
        if (!ok) throw new Error('boyut tutmadı');
      }
      if (deleteAfter && ok) {
        const p = `${PHONE_DIR}/${f.name}`;
        await shell(serial, `rm "${p}" && content delete --uri content://media/external/file --where "_data='${p}'"`).catch(() => {});
        transfer.deleted++;
      }
    } catch (e) { transfer.errors.push(`${f.name}: ${e.message}`); }
    transfer.done++;
  }
  transfer.current = null;
  transfer.finished = true;
}

// ---------------------------------------------------------------- Wi-Fi
async function wifiOn() {
  const devs = (await listDevices()).filter((d) => d.state === 'device');
  const usb = devs.find((d) => !d.wifi);
  if (!usb) {
    const w = devs.find((d) => d.wifi);
    if (w) return { ok: true, message: `Zaten Wi-Fi ile bağlı: ${w.serial}` };
    throw new Error('Wi-Fi bağlantısını kurmak için telefon önce USB ile bağlı olmalı');
  }
  await shell(usb.serial, 'svc wifi enable');
  let ip = null;
  for (let i = 0; i < 20 && !ip; i++) {
    const t = await shell(usb.serial, 'ip -f inet addr show wlan0 2>/dev/null | grep -o "inet [0-9.]*" | cut -d" " -f2').catch(() => '');
    ip = t.trim() || null;
    if (!ip) await sleep(1000);
  }
  if (!ip) throw new Error('Telefon bir Wi-Fi ağına bağlanmadı. Telefonda Wi-Fi ayarlarından bilgisayarla aynı ağa bir kez bağlan (uçak modu açık kalabilir), sonra tekrar dene.');
  await adb(['tcpip', '5555'], { serial: usb.serial });
  await sleep(2500);
  let msg = '';
  for (let i = 0; i < 5; i++) {
    msg = (await adb(['connect', `${ip}:5555`]).catch((e) => e.message)).trim();
    if (/connected/.test(msg) && !/cannot|failed/.test(msg)) return { ok: true, message: `Wi-Fi hazır: ${ip}:5555. Artık kabloyu çıkarabilirsin.` };
    await sleep(1500);
  }
  throw new Error('Wi-Fi bağlantısı kurulamadı: ' + msg);
}

async function wifiOff() {
  const devs = await listDevices();
  for (const d of devs.filter((x) => x.wifi)) await adb(['disconnect', d.serial]).catch(() => {});
  const usb = devs.find((d) => !d.wifi && d.state === 'device');
  if (usb) {
    await shell(usb.serial, 'svc wifi disable').catch(() => {});
    await adb(['usb'], { serial: usb.serial }).catch(() => {});
    return { ok: true, message: 'Wi-Fi kapatıldı, telefon yalnızca USB modunda.' };
  }
  return { ok: true, message: 'Wi-Fi bağlantısı koparıldı. Telefondaki Wi-Fi\'yi kapatmak için USB ile bağlayıp tekrar bas.' };
}

// ---------------------------------------------------------------- HTTP
function readJson(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 1e5) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(body || '{}')); } catch { resolve({}); } });
  });
}
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;
  try {
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return fs.createReadStream(path.join(__dirname, 'index.html')).pipe(res);
    }
    if (req.method === 'GET' && p === '/stream') {
      return await startSession(res, url.searchParams.get('q'), url.searchParams.get('force') === '1').catch((e) => {
        if (!res.headersSent) json(res, e.code === 409 ? 409 : 503, { error: e.message, busy: e.code === 409 });
      });
    }
    if (req.method === 'GET' && p === '/api/status') return json(res, 200, await status());
    if (req.method === 'POST' && p === '/api/stop') { stopSession('kullanıcı durdurdu'); return json(res, 200, { ok: true }); }

    if (req.method === 'POST' && p === '/api/touch') {
      const { action, x, y } = await readJson(req);
      sendControl(touchMsg(action, x, y));
      return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && p === '/api/key') {
      const { keycode } = await readJson(req);
      sendControl(Buffer.concat([keyMsg(0, keycode), keyMsg(1, keycode)]));
      return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && p === '/api/display') {
      const { on } = await readJson(req);
      if (on) sendControl(Buffer.concat([keyMsg(0, 224), keyMsg(1, 224)])); // KEYCODE_WAKEUP
      sendControl(Buffer.from([10, on ? 1 : 0]));
      return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && p === '/api/camera') {
      const { mode } = await readJson(req);
      const dev = await pickDevice();
      if (!dev) throw new Error('Telefon bağlı değil');
      // Samsung kamera VIDEO_CAMERA intent'ini yok sayıyor: önce fotoğraf modunda aç,
      // video için ekrandaki "VIDEO" sekmesine dokun (720x1600 dikey düzen)
      await shell(dev.serial, 'input keyevent KEYCODE_WAKEUP; am start -a android.media.action.STILL_IMAGE_CAMERA');
      if (mode === 'video') { await sleep(1500); await shell(dev.serial, 'input tap 517 1200'); }
      return json(res, 200, { ok: true });
    }

    if (req.method === 'GET' && p === '/api/files') {
      const dev = await pickDevice();
      if (!dev) throw new Error('Telefon bağlı değil');
      return json(res, 200, { files: await listPhoneFiles(dev.serial), folder: KAYIT_DIR });
    }
    if (req.method === 'POST' && p === '/api/transfer') {
      const { deleteAfter } = await readJson(req);
      if (transfer && !transfer.finished) throw new Error('Aktarım zaten sürüyor');
      const dev = await pickDevice();
      if (!dev) throw new Error('Telefon bağlı değil');
      runTransfer(dev.serial, !!deleteAfter).catch((e) => { transfer = { ...(transfer || {}), current: null, finished: true, errors: [e.message] }; });
      return json(res, 200, { ok: true });
    }
    if (req.method === 'GET' && p === '/api/transfer') return json(res, 200, transfer || { finished: true, total: 0, done: 0, errors: [] });
    if (req.method === 'POST' && p === '/api/open-folder') {
      fs.mkdirSync(KAYIT_DIR, { recursive: true });
      spawn('explorer.exe', [KAYIT_DIR], { detached: true, stdio: 'ignore' }).unref();
      return json(res, 200, { ok: true });
    }

    if (req.method === 'POST' && p === '/api/wifi/on') return json(res, 200, await wifiOn());
    if (req.method === 'POST' && p === '/api/wifi/off') { stopSession('Wi-Fi kapatılıyor'); return json(res, 200, await wifiOff()); }

    json(res, 404, { error: 'bulunamadı' });
  } catch (e) {
    if (!res.headersSent) json(res, 400, { error: e.message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Canlı izleme: http://127.0.0.1:${PORT}`);
  if (process.argv.includes('--open')) spawn('cmd', ['/c', 'start', '', `http://127.0.0.1:${PORT}`], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
});
process.on('SIGINT', () => { stopSession('kapanış'); process.exit(0); });
