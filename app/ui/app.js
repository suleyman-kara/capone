'use strict';
const { invoke, Channel } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;
const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------- ayarlar (kalıcı)
const ayar = {
  al(k, v) { try { const x = localStorage.getItem('capone.' + k); return x == null ? v : JSON.parse(x); } catch { return v; } },
  koy(k, v) { localStorage.setItem('capone.' + k, JSON.stringify(v)); },
};

// ------------------------------------------------------------- sekmeler
function sekmeAc(ad) {
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x.dataset.tab === ad));
  document.querySelectorAll('.page').forEach((p) => p.classList.toggle('active', p.id === 'p-' + ad));
  ayar.koy('sekme', ad);
  if (ad === 'kayitlar') setTimeout(() => hazirMi() && kayitYenile(), 0);
}
document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => sekmeAc(b.dataset.tab)));
sekmeAc(ayar.al('sekme', 'canli'));

// ------------------------------------------------------------- yardımcılar
function chip(el, text, cls) {
  el.hidden = text == null;
  if (text == null) return;
  el.className = 'chip ' + (cls || '');
  el.textContent = text;
}
function sicaklikSinifi(t) { return t >= 43 ? 'bad' : t >= 40 ? 'warn' : 'ok'; }
function evetHayir(v, evet = 'Açık', hayir = 'Kapalı') { return v ? evet : hayir; }
function mesaj(t, hata) { const m = $('msg'); m.textContent = t || ''; m.classList.toggle('err', !!hata); }

// ------------------------------------------------------------- bağlantı ve durum
let cihazListesi = [];
let durumZamanlayici = null;
const hazirMi = () => cihazListesi.some((c) => c.durum === 'device');

function baglantiGoster() {
  const hazir = cihazListesi.filter((c) => c.durum === 'device');
  const izinBekleyen = cihazListesi.find((c) => c.durum === 'unauthorized');
  const el = $('cBaglanti');
  let sinif, metin;
  if (hazir.length) { sinif = 'ok'; metin = hazir.map((c) => (c.wifi ? 'Wi-Fi' : 'USB')).join(' + ') + ' ile bağlı'; }
  else if (izinBekleyen) { sinif = 'warn'; metin = 'İzin bekleniyor'; }
  else if (cihazListesi.length) { sinif = 'warn'; metin = 'Bağlanıyor (' + cihazListesi[0].durum + ')'; }
  else { sinif = 'bad'; metin = 'Telefon bağlı değil'; }
  el.className = 'chip ' + sinif;
  el.innerHTML = '<i class="dot"></i><span></span>';
  el.querySelector('span').textContent = metin;

  $('bos').hidden = hazir.length > 0;
  $('canliAlan').hidden = hazir.length === 0;
  $('bakimBos').hidden = hazir.length > 0;
  $('kartlar').hidden = hazir.length === 0;
  $('kayitBos').hidden = hazir.length > 0;
  $('kayitAlan').hidden = hazir.length === 0;
  if (hazir.length && !kayitYuklendi && $('p-kayitlar').classList.contains('active')) kayitYenile();
  if (!hazir.length) kayitYuklendi = false;
  if (!hazir.length) {
    $('bosBaslik').textContent = izinBekleyen ? 'Telefonda izin ver' : 'Telefon bekleniyor';
    $('bosMetin').textContent = izinBekleyen
      ? 'Telefonun ekranında "USB hata ayıklamaya izin verilsin mi?" sorusuna "Her zaman izin ver" kutusunu işaretleyip onay ver.'
      : 'Telefonu USB kablosuyla bağla. USB hata ayıklama açık olmalı.';
    ['cBatarya', 'cSicaklik', 'cAlan', 'cModel'].forEach((id) => chip($(id), null));
  } else if (!yayinIsteniyor && !yayinAcik && $('autoStart').checked) {
    yayinBaslat();
  }
  clearTimeout(durumZamanlayici);
  if (hazir.length) durumYenile();
  wifiGuncelle();
}

async function durumYenile() {
  try { const d = await invoke('telefon_durumu'); if (d) durumGoster(d); } catch (e) { console.warn('durum', e); }
  clearTimeout(durumZamanlayici);
  if (hazirMi()) durumZamanlayici = setTimeout(durumYenile, 5000);
}

function durumGoster(d) {
  const b = d.batarya;
  chip($('cBatarya'), b.seviye != null ? `🔋 ${b.seviye}%${b.sarj_oluyor ? ' ⚡' : ''}` : null);
  chip($('cSicaklik'), b.sicaklik != null ? `${b.sicaklik.toFixed(1)} °C` : null, 't-' + sicaklikSinifi(b.sicaklik));
  chip($('cAlan'), d.bos_alan ? `${d.bos_alan} boş` : null);
  chip($('cModel'), d.model ? `${d.model} · Android ${d.android || '?'}` : null, 'muted');

  $('kBatarya').textContent = b.seviye != null ? b.seviye + '%' : '–';
  const bar = $('kBataryaBar');
  bar.style.width = (b.seviye || 0) + '%';
  bar.style.background = b.seviye <= 15 ? 'var(--bad)' : b.seviye <= 30 ? 'var(--warn)' : 'var(--ok)';
  $('kSarj').textContent = b.sarj_oluyor ? 'Şarj oluyor' : 'Pilden';
  $('kKoruma').textContent = evetHayir(b.koruma);
  const ks = $('kSicaklik');
  ks.textContent = b.sicaklik != null ? b.sicaklik.toFixed(1) + ' °C' : '–';
  ks.className = b.sicaklik != null ? sicaklikSinifi(b.sicaklik) : '';
  $('kModel').textContent = d.model || '–';
  $('kAndroid').textContent = d.android || '–';
  $('kSeri').textContent = d.seri;
  $('kBaglanti').textContent = d.baglanti === 'wifi' ? 'Wi-Fi' : 'USB';
  $('kEkran').textContent = d.ekran_acik == null ? '–' : evetHayir(d.ekran_acik);
  $('kAlan').textContent = d.bos_alan || '–';
  $('kUcak').textContent = evetHayir(d.ucak_modu);
  $('kWifi').textContent = evetHayir(d.wifi_acik);
  $('kIp').textContent = d.ip || '–';
  telefonWifi = !!d.wifi_acik; wifiGuncelle();
}

// ------------------------------------------------------------- canlı görüntü
const cv = $('cv'), ctx = cv.getContext('2d');
let decoder = null, videoW = 720, videoH = 1600, kareSayisi = 0, fpsZaman = performance.now();
let yayinIsteniyor = false, yayinAcik = false, yenidenDeneme = null, oturumNo = 0;

function codecSps(d) {
  for (let i = 0; i + 6 < d.length; i++) {
    if (d[i] === 0 && d[i + 1] === 0 && d[i + 2] === 1 && (d[i + 3] & 0x1f) === 7) {
      const h = (n) => n.toString(16).padStart(2, '0');
      return 'avc1.' + h(d[i + 4]) + h(d[i + 5]) + h(d[i + 6]);
    }
  }
  return 'avc1.42e01f';
}

function yeniDecoder() {
  if (decoder && decoder.state !== 'closed') try { decoder.close(); } catch {}
  decoder = new VideoDecoder({
    output: (f) => {
      if (cv.width !== f.displayWidth || cv.height !== f.displayHeight) { cv.width = f.displayWidth; cv.height = f.displayHeight; }
      ctx.drawImage(f, 0, 0); f.close(); kareSayisi++;
    },
    error: (e) => console.warn('decoder', e),
  });
}

function ortu(metin, buton = true, butonMetni = 'Canlı görüntüyü başlat') {
  $('overlay').hidden = false; $('ovText').textContent = metin;
  $('ovStart').hidden = !buton; $('ovStart').textContent = butonMetni;
}

async function yayinBaslat() {
  yayinIsteniyor = true;
  clearTimeout(yenidenDeneme);
  if (!('VideoDecoder' in window)) { ortu('Bu sistemde WebCodecs yok, görüntü çözülemiyor.', false); return; }
  const no = ++oturumNo;
  ortu('Bağlanıyor…', false);
  mesaj('');
  let config = null, kareBekle = true, hazir = false;
  const kanal = new Channel();
  kanal.onmessage = (ham) => {
    if (no !== oturumNo) return;
    const m = ham instanceof ArrayBuffer ? new Uint8Array(ham) : ArrayBuffer.isView(ham) ? new Uint8Array(ham.buffer, ham.byteOffset, ham.byteLength) : Uint8Array.from(ham);
    const dv = new DataView(m.buffer, m.byteOffset, m.byteLength);
    switch (m[0]) {
      case 1: // oturum
        videoW = dv.getUint32(1); videoH = dv.getUint32(5);
        $('screen').style.setProperty('--ar', videoW + ' / ' + videoH);
        hazir = false; kareBekle = true;
        break;
      case 2: // config (SPS/PPS)
        config = m.slice(1);
        yeniDecoder();
        decoder.configure({ codec: codecSps(config), optimizeForLatency: true });
        hazir = true; kareBekle = true;
        $('overlay').hidden = true;
        break;
      case 3: { // kare
        if (!hazir || decoder.state !== 'configured') return;
        const anahtar = m[1] === 1;
        if (kareBekle && !anahtar) return;
        if (decoder.decodeQueueSize > 8 && !anahtar) return; // gecikmeyi büyütme
        const pts = Number(dv.getBigUint64(2));
        let veri = m.subarray(10);
        if (anahtar && config) { const v = new Uint8Array(config.length + veri.length); v.set(config); v.set(veri, config.length); veri = v; }
        kareBekle = false;
        decoder.decode(new EncodedVideoChunk({ type: anahtar ? 'key' : 'delta', timestamp: pts, data: veri }));
        break;
      }
      case 4: // bitti
        yayinBitti(no, new TextDecoder().decode(m.subarray(1)));
        break;
    }
  };
  try {
    await invoke('yayin_baslat', { kalite: $('quality').value, kanal });
    if (no !== oturumNo) return;
    yayinAcik = true;
    $('live').classList.add('on'); $('fps').classList.add('on');
    if ($('screenOff').checked) setTimeout(() => invoke('ekran_gucu', { acik: false }).catch(() => {}), 1200);
  } catch (e) {
    if (no !== oturumNo) return;
    ortu('Başlatılamadı: ' + e + (hazirMi() ? '\nTekrar deneniyor…' : ''), !hazirMi());
    if (hazirMi()) yenidenDeneme = setTimeout(() => yayinIsteniyor && yayinBaslat(), 3000);
  }
}

async function yayinBitti(no, sebep) {
  if (no !== oturumNo) return;
  yayinAcik = false;
  $('live').classList.remove('on'); $('fps').classList.remove('on');
  await invoke('yayin_durdur').catch(() => {});
  if (yayinIsteniyor && hazirMi()) {
    ortu('Bağlantı koptu (' + sebep + '), yeniden bağlanıyor…', false);
    yenidenDeneme = setTimeout(() => yayinIsteniyor && yayinBaslat(), 2000);
  } else {
    ortu('Canlı görüntü kapalı');
  }
}

async function yayinDurdur() {
  yayinIsteniyor = false; yayinAcik = false; oturumNo++;
  clearTimeout(yenidenDeneme);
  $('live').classList.remove('on'); $('fps').classList.remove('on');
  await invoke('yayin_durdur').catch(() => {});
  ortu('Canlı görüntü kapalı');
}

setInterval(() => {
  const t = performance.now();
  $('fps').textContent = Math.round(kareSayisi * 1000 / (t - fpsZaman)) + ' fps · ' + videoW + '×' + videoH;
  kareSayisi = 0; fpsZaman = t;
}, 1000);

// ------------------------------------------------------------- dokunma
let basili = false, sonHareket = 0;
function videoKoord(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * videoW, y: (e.clientY - r.top) / r.height * videoH };
}
function dokunma(eylem, e) { const p = videoKoord(e); invoke('dokun', { eylem, x: p.x, y: p.y }).catch(() => {}); }
cv.addEventListener('pointerdown', (e) => { if (!yayinAcik) return; basili = true; cv.setPointerCapture(e.pointerId); dokunma(0, e); });
cv.addEventListener('pointermove', (e) => { if (!basili) return; const t = performance.now(); if (t - sonHareket < 16) return; sonHareket = t; dokunma(2, e); });
cv.addEventListener('pointerup', (e) => { if (!basili) return; basili = false; dokunma(1, e); });
cv.addEventListener('pointercancel', (e) => { if (!basili) return; basili = false; dokunma(1, e); });

// ------------------------------------------------------------- butonlar
const tus = (kod) => invoke('tus', { kod }).catch((e) => mesaj(String(e), true));
$('btnShutter').onclick = () => tus(25); // ses kısma = deklanşör / kayıt
$('kBack').onclick = () => tus(4);
$('kHome').onclick = () => tus(3);
$('kWake').onclick = () => (yayinAcik ? invoke('ekran_gucu', { acik: true }) : tus(224)).catch((e) => mesaj(String(e), true));
$('btnPhoto').onclick = () => invoke('kamera_ac', { kip: 'foto' }).catch((e) => mesaj(String(e), true));
$('btnVideo').onclick = () => invoke('kamera_ac', { kip: 'video' }).catch((e) => mesaj(String(e), true));
$('btnStart').onclick = $('ovStart').onclick = yayinBaslat;
$('btnStop').onclick = yayinDurdur;

for (const [id, anahtar] of [['quality', 'kalite'], ['screenOff', 'ekranKapat'], ['autoStart', 'otoBaslat']]) {
  const el = $(id);
  const v = ayar.al(anahtar, null);
  if (v != null) { if (el.type === 'checkbox') el.checked = v; else el.value = v; }
  el.addEventListener('change', () => ayar.koy(anahtar, el.type === 'checkbox' ? el.checked : el.value));
}
$('quality').addEventListener('change', () => { if (yayinIsteniyor) yayinBaslat(); });
$('screenOff').addEventListener('change', () => { if (yayinAcik) invoke('ekran_gucu', { acik: !$('screenOff').checked }).catch(() => {}); });

document.addEventListener('keydown', (e) => {
  if (!document.getElementById('p-canli').classList.contains('active')) return;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  if (e.code === 'Space') { e.preventDefault(); tus(25); }
  if (e.code === 'Escape') tus(4);
});

// ------------------------------------------------------------- Wi-Fi
let telefonWifi = false, wifiMesgul = false;
const wifiAdres = () => ayar.al('wifiAdres', null);

function wifiGuncelle() {
  const usb = cihazListesi.find((c) => c.durum === 'device' && !c.wifi);
  const kab = cihazListesi.find((c) => c.durum === 'device' && c.wifi);
  const d = $('bagDurum');
  d.classList.toggle('wifi', !!kab);
  d.textContent = usb && kab ? `USB + Wi-Fi (${kab.seri}) · kablo çıkarılabilir` : kab ? `Wi-Fi ile bağlı (${kab.seri})` : usb ? 'USB ile bağlı' : '';
  $('btnWifi').disabled = wifiMesgul || !usb || !!kab;
  $('btnWifiKapat').disabled = wifiMesgul || !(kab || telefonWifi);
  $('btnWifiAyar').disabled = wifiMesgul || !(usb || kab);
  const a = wifiAdres();
  $('btnWifiBaglan').hidden = hazirMi() || !a;
  $('btnWifiBaglan').disabled = wifiMesgul;
  if (a) $('btnWifiBaglan').textContent = `Wi-Fi ile bağlan (${a})`;
}

async function wifiIs(is) {
  wifiMesgul = true; wifiGuncelle();
  try { await is(); } finally { wifiMesgul = false; wifiGuncelle(); }
}

$('btnWifi').onclick = () => wifiIs(async () => {
  mesaj('Wi-Fi hazırlanıyor… (adb bir an kopup geri gelebilir)');
  try {
    const r = await invoke('wifi_hazirla');
    if (r.durum === 'baglandi') ayar.koy('wifiAdres', r.adres);
    mesaj(r.mesaj, r.durum !== 'baglandi');
  } catch (e) { mesaj(String(e), true); }
});

$('btnWifiKapat').onclick = () => wifiIs(async () => {
  mesaj('Wi-Fi kapatılıyor…');
  try { mesaj(await invoke('wifi_kapat')); ayar.koy('wifiAdres', null); telefonWifi = false; }
  catch (e) { mesaj(String(e), true); }
});

$('btnWifiAyar').onclick = () => invoke('wifi_ayarlari').catch((e) => mesaj(String(e), true));

async function wifiBaglan(sessiz) {
  const a = wifiAdres(); if (!a) return;
  const n = $('wifiNot'); n.classList.remove('err');
  if (!sessiz) n.textContent = 'Bağlanıyor…';
  await wifiIs(async () => {
    try { await invoke('wifi_baglan', { adres: a }); n.textContent = ''; }
    catch (e) { if (!sessiz) { n.textContent = String(e); n.classList.add('err'); } }
  });
}
$('btnWifiBaglan').onclick = () => wifiBaglan(false);

// ------------------------------------------------------------- onay penceresi
function onayla(baslik, metin, tamam = 'Tamam') {
  return new Promise((coz) => {
    $('mBaslik').textContent = baslik; $('mMetin').textContent = metin; $('mTamam').textContent = tamam;
    $('modal').hidden = false; $('mVazgec').focus();
    const bitir = (v) => { $('modal').hidden = true; $('mTamam').onclick = $('mVazgec').onclick = null; document.removeEventListener('keydown', tus); coz(v); };
    const tus = (e) => { if (e.key === 'Escape') { e.stopPropagation(); bitir(false); } };
    $('mTamam').onclick = () => bitir(true);
    $('mVazgec').onclick = () => bitir(false);
    document.addEventListener('keydown', tus, true);
  });
}

// ------------------------------------------------------------- kayıtlar
let kayitlar = [], secili = new Set(), kayitYuklendi = false, aktariliyor = false;
const insan = (b) => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
const sureYaz = (s) => s >= 3600 ? Math.floor(s / 3600) + ' sa ' + Math.round(s % 3600 / 60) + ' dk' : s >= 60 ? Math.floor(s / 60) + ' dk ' + Math.round(s % 60) + ' sn' : Math.round(s) + ' sn';
const kmsg = (t, hata) => { const m = $('kMsg'); m.textContent = t || ''; m.classList.toggle('err', !!hata); };
const gunAdi = (g) => { const d = new Date(g + 'T12:00:00'); return isNaN(d) ? g : d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' }); };

async function kayitYenile() {
  if (aktariliyor) return;
  try {
    const l = await invoke('kayit_listesi');
    kayitlar = l.kayitlar; kayitYuklendi = true;
    const adlar = new Set(kayitlar.map((k) => k.ad));
    for (const a of [...secili]) if (!adlar.has(a)) secili.delete(a);
    $('oKlasor').textContent = l.klasor; $('oKlasor').title = l.klasor;
    $('oPc').textContent = l.pc_bos != null ? insan(l.pc_bos) : '–';
    kayitCiz();
  } catch (e) { kmsg(String(e), true); }
}

function kayitCiz() {
  const top = (l) => l.reduce((s, k) => s + k.boyut, 0);
  const yeni = kayitlar.filter((k) => !k.aktarildi);
  const vid = kayitlar.filter((k) => k.video).length;
  $('oTel').textContent = kayitlar.length + ' dosya';
  $('oTelAlt').textContent = insan(top(kayitlar)) + ' · ' + vid + ' video, ' + (kayitlar.length - vid) + ' fotoğraf';
  $('oYeni').textContent = yeni.length ? yeni.length + ' dosya' : 'Hepsi PC\'de ✓';
  $('oYeniAlt').textContent = yeni.length ? insan(top(yeni)) : '';

  const g = $('kayitGovde'); g.textContent = '';
  let sonGun = null;
  for (const k of kayitlar) {
    if (k.gun !== sonGun) {
      sonGun = k.gun;
      const tr = g.insertRow(); tr.className = 'gun';
      const td = tr.insertCell(); td.colSpan = 6; td.textContent = gunAdi(k.gun);
    }
    const tr = g.insertRow();
    const c0 = tr.insertCell(); c0.className = 'c';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = secili.has(k.ad);
    cb.onchange = () => { cb.checked ? secili.add(k.ad) : secili.delete(k.ad); seciliGuncelle(); };
    c0.append(cb);
    const c1 = tr.insertCell(); const ad = document.createElement('div'); ad.className = 'ad';
    const tur = document.createElement('span'); tur.className = 'tur' + (k.video ? ' v' : ''); tur.textContent = k.video ? 'VİDEO' : 'FOTO';
    ad.append(tur, document.createTextNode(k.ad)); c1.append(ad);
    const c2 = tr.insertCell(); c2.className = 'r'; c2.textContent = insan(k.boyut);
    tr.insertCell().textContent = new Date(k.zaman * 1000).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    const c4 = tr.insertCell(); c4.className = k.aktarildi ? 'durum-ok' : 'durum-yok'; c4.textContent = k.aktarildi ? '✓ PC\'de' : 'Yalnız telefonda';
    const c5 = tr.insertCell();
    if (k.aktarildi) {
      const b = document.createElement('button'); b.className = 'link'; b.textContent = 'Göster';
      b.onclick = () => invoke('klasor_ac', { gun: k.gun, ad: k.ad }).catch((e) => kmsg(String(e), true));
      c5.append(b);
    }
  }
  $('kayitYok').hidden = kayitlar.length > 0;
  seciliGuncelle();
}

function seciliGuncelle() {
  const s = kayitlar.filter((k) => secili.has(k.ad));
  $('hepsi').checked = kayitlar.length > 0 && s.length === kayitlar.length;
  $('hepsi').indeterminate = s.length > 0 && s.length < kayitlar.length;
  const silinebilir = s.filter((k) => k.aktarildi);
  $('btnSil').disabled = aktariliyor || silinebilir.length === 0;
  $('btnSil').textContent = silinebilir.length ? `Seçilenleri telefondan sil (${silinebilir.length})` : 'Seçilenleri telefondan sil';
  const yeni = (s.length ? s : kayitlar).filter((k) => !k.aktarildi);
  $('btnAktar').textContent = s.length ? (yeni.length ? `Seçilenleri aktar (${yeni.length})` : 'Seçilenler zaten PC\'de') : 'Yenileri PC\'ye aktar';
  $('btnAktar').disabled = aktariliyor || (yeni.length === 0 && !(s.length && $('aktarSil').checked));
}

$('hepsi').onchange = () => { secili = new Set($('hepsi').checked ? kayitlar.map((k) => k.ad) : []); kayitCiz(); };
$('btnYenile').onclick = () => { kmsg(''); kayitYenile(); };
$('btnKokAc').onclick = $('kokAc0').onclick = (e) => { e.preventDefault?.(); invoke('klasor_ac', {}).catch((x) => kmsg(String(x), true)); };
$('aktarSil').checked = ayar.al('aktarSil', false);
$('aktarSil').onchange = () => { ayar.koy('aktarSil', $('aktarSil').checked); seciliGuncelle(); };

$('btnAktar').onclick = async () => {
  const s = kayitlar.filter((k) => secili.has(k.ad));
  const hedef = s.length ? s : kayitlar;
  const yeni = hedef.filter((k) => !k.aktarildi);
  const sil = $('aktarSil').checked;
  if (sil) {
    const tum = hedef.length;
    const ok = await onayla('Aktarıp telefondan silinsin mi?',
      `${yeni.length} dosya (${insan(yeni.reduce((a, k) => a + k.boyut, 0))}) PC'ye kopyalanacak.\n` +
      `Ardından PC'deki kopyasının boyutu doğrulanan ${tum} dosyaya kadar telefondan kalıcı olarak silinecek.\n` +
      `Kopyalanamayan ya da doğrulanamayan dosyalar telefonda kalır.`, 'Aktar ve sil');
    if (!ok) return;
  }
  aktariliyor = true; seciliGuncelle(); kmsg('');
  $('ilerleme').hidden = false; $('btnIptal').disabled = false;
  $('iDosya').textContent = 'Hazırlanıyor…'; $('iSayi').textContent = ''; $('iToplam').textContent = ''; $('iHiz').textContent = '';
  $('iBarDosya').style.width = '0'; $('iBarToplam').style.width = '0';
  try {
    const r = await invoke('kayit_aktar', { adlar: s.length ? s.map((k) => k.ad) : null, sil });
    const parca = [];
    if (r.kopyalanan) parca.push(`${r.kopyalanan} dosya kopyalandı (${insan(r.bayt)}, ${sureYaz(r.sure)})`);
    else if (!r.iptal) parca.push('Kopyalanacak yeni dosya yoktu');
    if (sil) parca.push(`${r.silinen} dosya telefondan silindi`);
    if (r.iptal) parca.push('Aktarım iptal edildi, yarım kalan dosya silindi');
    kmsg(parca.join(' · ') + (r.hatalar.length ? '\n' + r.hatalar.join('\n') : ''), r.hatalar.length > 0);
  } catch (e) { kmsg(String(e), true); }
  aktariliyor = false; $('ilerleme').hidden = true; secili.clear();
  kayitYenile(); durumYenile();
};

$('btnIptal').onclick = () => { $('btnIptal').disabled = true; $('iDosya').textContent = 'İptal ediliyor…'; invoke('aktarim_iptal'); };

$('btnSil').onclick = async () => {
  const l = kayitlar.filter((k) => secili.has(k.ad) && k.aktarildi);
  if (!l.length) return;
  const ok = await onayla('Telefondan silinsin mi?',
    `${l.length} dosya (${insan(l.reduce((a, k) => a + k.boyut, 0))}) telefondan kalıcı olarak silinecek. Bu geri alınamaz.\n\n` +
    `Silmeden hemen önce her dosyanın PC'deki kopyası boyutuyla yeniden doğrulanır; doğrulanamayan dosyaya dokunulmaz.`, 'Telefondan sil');
  if (!ok) return;
  try {
    const r = await invoke('kayit_sil', { adlar: l.map((k) => k.ad) });
    kmsg(`${r.silinen} dosya telefondan silindi` + (r.hatalar.length ? '\n' + r.hatalar.join('\n') : ''), r.hatalar.length > 0);
  } catch (e) { kmsg(String(e), true); }
  secili.clear(); kayitYenile(); durumYenile();
};

listen('aktarim', (e) => {
  const p = e.payload;
  $('iDosya').textContent = p.ad;
  $('iSayi').textContent = `${p.i} / ${p.n}`;
  $('iBarDosya').style.width = (p.dosya_boyut ? 100 * p.dosya_bayt / p.dosya_boyut : 0) + '%';
  $('iBarToplam').style.width = (p.toplam_boyut ? 100 * p.toplam_bayt / p.toplam_boyut : 0) + '%';
  $('iToplam').textContent = `${insan(p.toplam_bayt)} / ${insan(p.toplam_boyut)}`;
  const kalan = p.hiz > 0 ? (p.toplam_boyut - p.toplam_bayt) / p.hiz : 0;
  $('iHiz').textContent = p.hiz > 0 ? `${(p.hiz / 1e6).toFixed(1)} MB/sn · ${sureYaz(kalan)} kaldı` : '';
});

// ------------------------------------------------------------- başlangıç
(async () => {
  try {
    const b = await invoke('bilgi');
    $('surum').textContent = 'Sürüm ' + b.surum;
    $('adbBilgi').textContent = (b.adb_yolu ? `ADB ${b.adb_surumu || ''}` : 'ADB bulunamadı') +
      (b.scrcpy ? ` · scrcpy ${b.scrcpy}` : ' · scrcpy bulunamadı');
  } catch (e) { $('adbBilgi').textContent = String(e); }

  await listen('cihazlar', (e) => { cihazListesi = e.payload; baglantiGoster(); });
  cihazListesi = await invoke('cihazlar');
  baglantiGoster();
  if (!hazirMi() && wifiAdres()) setTimeout(() => !hazirMi() && wifiBaglan(true), 1500);
})();
