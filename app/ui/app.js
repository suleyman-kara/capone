'use strict';
const { invoke: tauriInvoke, Channel } = window.__TAURI__.core;
const { listen, emit } = window.__TAURI__.event;
const $ = (id) => document.getElementById(id);

// Aynı sayfa iki pencerede açılır: ana pencere ("main") ve telefon ekranını tek başına
// gösteren ayrı pencere ("goruntu"). Görüntü kipinde yalnızca ekran ve kayıt rozeti kalır.
const PENCERE = window.__TAURI__.window.getCurrentWindow();
const GORUNTU_KIP = PENCERE.label === 'goruntu';
if (GORUNTU_KIP) { document.body.classList.add('k-goruntu'); document.title = 'Capone · Görüntü'; }

// ------------------------------------------------------------- ayarlar (kalıcı)
const ayar = {
  al(k, v) { try { const x = localStorage.getItem('capone.' + k); return x == null ? v : JSON.parse(x); } catch { return v; } },
  koy(k, v) { localStorage.setItem('capone.' + k, JSON.stringify(v)); },
};

// ------------------------------------------------------------- sekmeler
function sekmeAc(ad) {
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x.dataset.tab === ad));
  document.querySelectorAll('.page').forEach((p) => p.classList.toggle('active', p.id === 'p-' + ad));
  if (!GORUNTU_KIP) ayar.koy('sekme', ad);
  if (ad === 'kayitlar') setTimeout(() => hazirMi() && kayitYenile(), 0);
  if (ad === 'bakim') setTimeout(() => { bakimAc(); grafikleriCiz(); }, 0);
}
document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => sekmeAc(b.dataset.tab)));
sekmeAc(GORUNTU_KIP ? 'canli' : ayar.al('sekme', 'canli'));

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

// ------------------------------------------------------------- günlük
// Her komut çağrısı ve hatası buraya düşer (Konsol sekmesinin sağında görünür).
const gunlukler = [];
const SESSIZ = new Set(['goruntu_penceresi_kapat', 'bilgi', 'cihazlar', 'telefon_durumu', 'dokun', 'tus', 'kayit_listesi', 'bakim_durumu', 'pil_raporu',
  'klasor_ac', 'aktarim_iptal', 'konsol_calistir', 'konsol_durdur']);
const KOMUT_AD = {
  yayin_baslat: () => 'Canlı görüntü başladı',
  yayin_durdur: () => 'Canlı görüntü durdu',
  goruntu_penceresi_ac: () => 'Görüntü ayrı pencerede açıldı',
  ekran_gucu: (a) => (a.acik ? 'Telefon ekranı açıldı' : 'Telefon ekranı kapatıldı'),
  kamera_ac: (a) => (a.kip === 'video' ? 'Kamera video modunda açıldı' : 'Kamera fotoğraf modunda açıldı'),
  kayit_aktar: (a, r) => r ? (r.iptal ? 'Aktarım iptal edildi' : `Aktarım bitti: ${r.kopyalanan} dosya kopyalandı`) + (r.silinen ? `, ${r.silinen} telefondan silindi` : '') : 'Aktarım',
  kayit_sil: (a, r) => r ? `${r.silinen} kayıt telefondan silindi` : 'Kayıt silme',
  wifi_hazirla: (a, r) => r ? (r.durum === 'baglandi' ? `Wi-Fi'ye geçildi (${r.adres})` : 'Wi-Fi: telefon bir ağa bağlı değil') : "Wi-Fi'ye geçiş",
  wifi_baglan: (a) => `Wi-Fi ile bağlanıldı (${a.adres})`,
  wifi_kapat: () => "Wi-Fi kapatıldı, USB'ye dönüldü",
  wifi_ayarlari: () => "Telefonun Wi-Fi ayarları açıldı",
  paket_islem: (a, r) => (a.kaldir ? 'Paket kaldırma' : 'Paket geri yükleme') + (r ? `: ${r.basarili} başarılı` + (r.devre_disi.length ? `, ${r.devre_disi.length} devre dışı` : '') + (r.hatalar.length ? `, ${r.hatalar.length} hata` : '') : ''),
  ayarlari_uygula: (a) => (a.temiz ? 'Kamera ayarları uygulandı' : 'Ayarlar varsayılana döndü'),
  ana_ekrani_sifirla: () => 'Ana ekran sıfırlandı',
  pil_sifirla: () => 'Pil istatistikleri sıfırlandı',
  yeniden_baslat: () => 'Telefon yeniden başlatılıyor',
};
const komutAdi = (cmd, a, r) => { try { return KOMUT_AD[cmd] ? KOMUT_AD[cmd](a || {}, r) : cmd; } catch { return cmd; } };

async function invoke(cmd, args) {
  try {
    const r = await tauriInvoke(cmd, args);
    if (!SESSIZ.has(cmd)) gunluk('bilgi', komutAdi(cmd, args, r));
    return r;
  } catch (e) {
    if (cmd !== 'telefon_durumu') gunluk('hata', `${komutAdi(cmd, args)}: ${e}`);
    throw e;
  }
}

function gunluk(seviye, metin) {
  const g = { zaman: new Date(), seviye, metin: String(metin) };
  gunlukler.push(g);
  if (gunlukler.length > 500) gunlukler.shift();
  const l = document.getElementById('gListe');
  if (!l) return;
  l.querySelector('.g-bos')?.remove();
  const altta = l.scrollHeight - l.scrollTop - l.clientHeight < 30;
  l.append(gunlukSatiri(g));
  while (l.childElementCount > 500) l.firstElementChild.remove();
  if (altta) l.scrollTop = l.scrollHeight;
}
function gunlukSatiri(g) {
  const d = document.createElement('div'); d.className = 'g-satir ' + g.seviye;
  const t = document.createElement('time'); t.textContent = g.zaman.toLocaleTimeString('tr-TR');
  const s = document.createElement('span'); s.textContent = g.metin;
  d.append(t, s); return d;
}

// ------------------------------------------------------------- bağlantı ve durum
let cihazListesi = [];
let sonBaglanti = null;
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
  if (metin !== sonBaglanti) { gunluk(sinif === 'bad' ? 'uyari' : 'bilgi', metin); sonBaglanti = metin; }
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
  if (!hazir.length) bakimYuklendi = false;
  else if ($('p-bakim').classList.contains('active')) setTimeout(bakimAc, 0);
  if (!hazir.length) {
    $('bosBaslik').textContent = izinBekleyen ? 'Telefonda izin ver' : 'Telefon bekleniyor';
    $('bosMetin').textContent = izinBekleyen
      ? 'Telefonun ekranında "USB hata ayıklamaya izin verilsin mi?" sorusuna "Her zaman izin ver" kutusunu işaretleyip onay ver.'
      : 'Telefonu USB kablosuyla bağla. USB hata ayıklama açık olmalı.';
    ['cBatarya', 'cSicaklik', 'cAlan', 'cModel'].forEach((id) => chip($(id), null));
    $('bant').hidden = true; kayitBas = null; kayitSayaci();
  } else if (!yayinIsteniyor && !yayinAcik && !ayriPencere && (GORUNTU_KIP || $('autoStart').checked)) {
    yayinBaslat();
  }
  clearTimeout(durumZamanlayici);
  // telefon durumunu yalnızca ana pencere okur; ayrı pencereye olayla gönderir
  if (hazir.length && !GORUNTU_KIP) durumYenile();
  wifiGuncelle();
  if (typeof konsolGuncelle === 'function') konsolGuncelle();
}

async function durumYenile() {
  try { const d = await invoke('telefon_durumu'); if (d) durumGoster(d); } catch (e) { console.warn('durum', e); }
  clearTimeout(durumZamanlayici);
  if (hazirMi()) durumZamanlayici = setTimeout(durumYenile, 5000);
}

function durumGoster(d) {
  const b = d.batarya;
  chip($('cBatarya'), b.seviye != null ? `Pil %${b.seviye}${b.sarj_oluyor ? ' · şarjda' : ''}` : null);
  chip($('cSicaklik'), b.sicaklik != null ? `${b.sicaklik.toFixed(1)} °C` : null, 't-' + sicaklikSinifi(b.sicaklik));
  chip($('cAlan'), d.bos_alan ? `${d.bos_alan} boş` + (d.kalan_kayit_sn != null ? ` · ≈ ${kalanYaz(d.kalan_kayit_sn)} video` : '') : null);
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
  standGuncelle(d);
  if (ayriPencere) emit('durum', { kayit: d.kayit || {} }).catch(() => {});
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
  $('overlay').hidden = false; $('overlay').classList.toggle('ayrik', ayriPencere); $('ovText').textContent = metin;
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
        $('screen').style.setProperty('--arw', videoW); $('screen').style.setProperty('--arh', videoH);
        if (GORUNTU_KIP) setTimeout(oranaOtur, 0);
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
  if (ayriPencere) { geriDonunceBaslat = false; await invoke('goruntu_penceresi_kapat').catch(() => {}); }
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
$('btnShutter').onclick = () => { tus(25); kayitSonrasiYenile(); }; // ses kısma = deklanşör / kayıt
$('kBack').onclick = () => tus(4);
$('kHome').onclick = () => tus(3);
$('kWake').onclick = () => (yayinAcik ? invoke('ekran_gucu', { acik: true }) : tus(224)).catch((e) => mesaj(String(e), true));
$('btnPhoto').onclick = () => invoke('kamera_ac', { kip: 'foto' }).catch((e) => mesaj(String(e), true));
$('btnVideo').onclick = () => invoke('kamera_ac', { kip: 'video' }).catch((e) => mesaj(String(e), true));
$('btnStart').onclick = $('ovStart').onclick = () => (ayriPencere ? geriGetir() : yayinBaslat());
$('btnStop').onclick = yayinDurdur;

for (const [id, anahtar] of [['quality', 'kalite'], ['screenOff', 'ekranKapat'], ['autoStart', 'otoBaslat']]) {
  const el = $(id);
  const v = ayar.al(anahtar, null);
  if (v != null) { if (el.type === 'checkbox') el.checked = v; else el.value = v; }
  el.addEventListener('change', () => ayar.koy(anahtar, el.type === 'checkbox' ? el.checked : el.value));
}
$('quality').addEventListener('change', () => {
  if (ayriPencere) emit('kalite', $('quality').value).catch(() => {});
  else if (yayinIsteniyor) yayinBaslat();
});
$('screenOff').addEventListener('change', () => { if (yayinAcik || ayriPencere) invoke('ekran_gucu', { acik: !$('screenOff').checked }).catch(() => {}); });

document.addEventListener('keydown', (e) => {
  if (!document.getElementById('p-canli').classList.contains('active')) return;
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  if (e.code === 'Space') { e.preventDefault(); tus(25); kayitSonrasiYenile(); }
  if (e.code === 'Escape') tus(4);
});

// ------------------------------------------------------------- ayrı görüntü penceresi
// scrcpy tek oturum açar: ayrı pencere açılınca ana pencere yayını bırakır, o pencere kendi
// kanalıyla yeniden başlatır. Ayrı pencere kapanınca görüntü ana pencereye döner.
let ayriPencere = false, geriDonunceBaslat = true;

async function ayriPencereAc() {
  if (ayriPencere) { invoke('goruntu_penceresi_ac', { konum: null, ustte: false }).catch(() => {}); return; } // öne getir
  ayriPencere = true; geriDonunceBaslat = true; ayriDurum();
  yayinIsteniyor = false; yayinAcik = false; oturumNo++;
  clearTimeout(yenidenDeneme);
  $('live').classList.remove('on'); $('fps').classList.remove('on');
  ortu('Görüntü ayrı pencerede', true, 'Geri getir');
  await invoke('yayin_durdur').catch(() => {});
  try {
    await invoke('goruntu_penceresi_ac', { konum: ayar.al('goruntuKonum', null), ustte: ayar.al('goruntuUstte', false) });
  } catch (e) {
    ayriPencere = false; ayriDurum(); mesaj(String(e), true);
    yayinBaslat();
  }
}
const geriGetir = () => invoke('goruntu_penceresi_kapat').catch(() => {});
function ayriDurum() {
  $('btnAyir').hidden = ayriPencere;
  $('btnStart').textContent = ayriPencere ? 'Geri getir' : 'Başlat';
}
$('btnAyir').onclick = ayriPencereAc;

if (!GORUNTU_KIP) {
  listen('goruntu_kapandi', () => {
    if (!ayriPencere) return;
    ayriPencere = false; ayriDurum();
    gunluk('bilgi', 'Görüntü ana pencereye döndü');
    if (geriDonunceBaslat && hazirMi()) yayinBaslat(); else ortu('Canlı görüntü kapalı');
    geriDonunceBaslat = true;
  });
  listen('durum_iste', () => hazirMi() && durumYenile());
} else {
  listen('durum', (e) => {
    const k = e.payload.kayit;
    kayitBas = k.suruyor && k.sure_sn != null ? Date.now() - k.sure_sn * 1000 : null;
    kayitSayaci();
  });
  listen('kalite', (e) => { $('quality').value = e.payload; if (yayinIsteniyor) yayinBaslat(); });
  emit('durum_iste').catch(() => {});

  // ince şerit: fare oynayınca görünür, biraz sonra çekilir
  const serit = $('gSerit');
  let gizle = null;
  const seritGoster = () => {
    serit.classList.add('gorunur'); clearTimeout(gizle);
    gizle = setTimeout(() => serit.matches(':hover') || serit.classList.remove('gorunur'), 1800);
  };
  document.addEventListener('pointermove', seritGoster);
  serit.addEventListener('pointerleave', seritGoster);
  seritGoster();

  let ustte = ayar.al('goruntuUstte', false);
  const ustteGoster = () => {
    $('gUstte').classList.toggle('on', ustte);
    $('gUstte').title = ustte ? 'Her zaman üstte: açık' : 'Her zaman üstte: kapalı';
  };
  ustteGoster();
  $('gUstte').onclick = async () => {
    try { await PENCERE.setAlwaysOnTop(!ustte); ustte = !ustte; ayar.koy('goruntuUstte', ustte); ustteGoster(); }
    catch (e) { console.warn('üstte', e); }
  };
  $('gGeri').onclick = geriGetir;

  // konum ve boyut hatırlansın (fiziksel piksel; Rust açarken aynen geri koyar)
  let kaydetZ = null;
  const konumKaydet = () => {
    clearTimeout(kaydetZ);
    kaydetZ = setTimeout(async () => {
      try {
        if (await PENCERE.isMinimized()) return;
        const p = await PENCERE.outerPosition(), b = await PENCERE.innerSize();
        if (b.width >= 100 && b.height >= 100) ayar.koy('goruntuKonum', { x: p.x, y: p.y, w: b.width, h: b.height });
      } catch (e) { console.warn('konum', e); }
    }, 400);
  };
  PENCERE.onMoved(konumKaydet);
  let oranZ = null;
  PENCERE.onResized(() => { konumKaydet(); clearTimeout(oranZ); oranZ = setTimeout(oranaOtur, 250); });
}

// Boyutlandırma bitince pencereyi telefonun en-boy oranına oturtur. Kullanıcı hangi kenarı
// daha çok çektiyse o ölçü korunur; ekrana sığmazsa küçültülür. (Boyutlandırma sürerken
// görüntü siyah kenarlarla doğru oranda kalır.)
let sonBoyut = null;
async function oranaOtur() {
  try {
    if (await PENCERE.isMinimized() || await PENCERE.isMaximized()) return;
    const b = await PENCERE.innerSize();
    const w = b.width, h = b.height, ar = videoW / videoH;
    if (w < 50 || h < 50) return;
    let yw, yh;
    const dw = sonBoyut ? Math.abs(w - sonBoyut.w) / sonBoyut.w : 0;
    const dh = sonBoyut ? Math.abs(h - sonBoyut.h) / sonBoyut.h : 0;
    if (!sonBoyut) { const o = Math.min(w / ar, h); yh = o; yw = o * ar; } // ilk açılış/dönme: kutuya sığdır
    else if (dw >= dh) { yw = w; yh = w / ar; }
    else { yh = h; yw = h * ar; }
    const dpr = window.devicePixelRatio || 1;
    const azW = screen.availWidth * dpr, azH = screen.availHeight * dpr;
    const k = Math.min(1, azW / yw, azH / yh);
    yw = Math.round(yw * k); yh = Math.round(yh * k);
    sonBoyut = { w: yw, h: yh };
    if (Math.abs(yw - w) > 2 || Math.abs(yh - h) > 2) await PENCERE.setSize(new window.__TAURI__.dpi.PhysicalSize(yw, yh));
  } catch (e) { console.warn('oran', e); }
}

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
const insan = (b) => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : b > 0 ? Math.max(1, Math.round(b / 1e3)) + ' KB' : '0 KB';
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

// ------------------------------------------------------------- bakım
let bakim = null, bakimYuklendi = false, bakimMesgul = false;
const acikGruplar = new Set();
const bmsg = (id, t, hata) => { const m = $(id); m.textContent = t || ''; m.classList.toggle('err', !!hata); };
const DURUM_AD = { kaldirildi: 'Kaldırıldı', devre_disi: 'Devre dışı', yuklu: 'Yüklü', yok: 'Bu telefonda yok' };
const temiz = (p) => p.durum === 'kaldirildi' || p.durum === 'devre_disi';

function bakimDugmeleri() {
  document.querySelectorAll('#kartlar .bolum button, #kartlar .ikili button').forEach((b) => { b.disabled = bakimMesgul; });
}
async function bakimIs(fn) {
  if (bakimMesgul) return;
  bakimMesgul = true; bakimDugmeleri();
  try { await fn(); } finally { bakimMesgul = false; bakimDugmeleri(); }
}

async function bakimYenile() {
  try {
    bakim = await invoke('bakim_durumu');
    bakimYuklendi = true;
    bakimCiz();
  } catch (e) { bmsg('bMsg', String(e), true); }
}

function grupSayaci(g) {
  const var_ = g.paketler.filter((p) => p.durum !== 'yok');
  return { k: var_.filter(temiz).length, n: var_.length };
}

function bakimCiz() {
  if (!bakim) return;
  // temizlik
  const tum = bakim.gruplar.flatMap((g) => g.paketler);
  const kd = tum.filter((p) => p.durum === 'devre_disi').length;
  const k = tum.filter(temiz).length, y = tum.filter((p) => p.durum === 'yuklu').length;
  const yok = tum.length - k - y;
  $('tOzet').textContent = `${k - kd} kaldırıldı` + (kd ? ` · ${kd} devre dışı` : '') + ` · ${y} yüklü` + (yok ? ` · ${yok} bu telefonda yok` : '');
  const kap = $('gruplar');
  kap.textContent = '';
  for (const g of bakim.gruplar) {
    const s = grupSayaci(g);
    const d = document.createElement('details');
    d.className = 'grup'; d.open = acikGruplar.has(g.ad);
    d.addEventListener('toggle', () => (d.open ? acikGruplar.add(g.ad) : acikGruplar.delete(g.ad)));
    const sum = document.createElement('summary');
    const ad = document.createElement('span'); ad.className = 'gad'; ad.textContent = g.ad;
    const say = document.createElement('span'); say.className = 'say';
    say.textContent = s.n ? `${s.k} / ${s.n} temiz` : 'bu telefonda yok';
    say.classList.toggle('ok', s.n > 0 && s.k === s.n);
    sum.append(ad, say);
    const kalan = g.paketler.filter((p) => p.durum === 'yuklu').map((p) => p.ad);
    const geri = g.paketler.filter(temiz).map((p) => p.ad);
    const gb = document.createElement('button');
    gb.className = 'btn kucuk';
    gb.textContent = kalan.length ? 'Grubu kaldır' : 'Grubu geri yükle';
    gb.disabled = bakimMesgul || (!kalan.length && !geri.length);
    gb.onclick = (e) => { e.preventDefault(); paketIslem(kalan.length ? kalan : geri, kalan.length > 0, g.ad); };
    sum.append(gb);
    const liste = document.createElement('div'); liste.className = 'paketler';
    for (const p of g.paketler) {
      const r = document.createElement('div'); r.className = 'pk';
      const c = document.createElement('code'); c.textContent = p.ad; c.title = p.ad;
      const pill = document.createElement('span'); pill.className = 'pill ' + p.durum; pill.textContent = DURUM_AD[p.durum];
      r.append(c, pill);
      if (p.durum !== 'yok') {
        const b = document.createElement('button'); b.className = 'link';
        b.textContent = p.durum === 'yuklu' ? 'Kaldır' : 'Geri yükle';
        b.disabled = bakimMesgul;
        b.onclick = () => paketIslem([p.ad], p.durum === 'yuklu');
        r.append(b);
      }
      liste.append(r);
    }
    d.append(sum, liste);
    kap.append(d);
  }
  $('btnHepsiKaldir').hidden = y === 0;
  $('btnHepsiGeri').hidden = k === 0;

  // ayarlar
  const govde = $('ayarGovde');
  govde.textContent = '';
  let uygun = 0, toplam = 0;
  const satir = (ad, simdi, kamera, varsayilan) => {
    const tr = document.createElement('tr');
    const tds = [ad, simdi ?? '?', kamera, varsayilan].map((t) => { const td = document.createElement('td'); td.textContent = t; return td; });
    tds[1].className = simdi === kamera ? 'uygun' : 'farkli';
    tds[2].className = tds[3].className = 'soluk';
    tr.append(...tds); govde.append(tr);
    toplam++; if (simdi === kamera) uygun++;
  };
  const ac = (v) => (v == null ? null : v ? 'Açık' : 'Kapalı');
  const o = bakim.ozel;
  satir('Uçak modu', ac(o.ucak), 'Açık', 'Kapalı');
  satir('Wi-Fi', ac(o.wifi), 'Kapalı', 'Açık');
  satir('Bluetooth', ac(o.bluetooth), 'Kapalı', 'Açık');
  satir('Karanlık mod', ac(o.gece), 'Açık', 'Kapalı');
  satir('Kameranın konum izni', o.kamera_konum == null ? 'Kapalı' : ac(o.kamera_konum), 'Kapalı', 'Sorar');
  for (const a of bakim.ayarlar) {
    const say = /scale$/.test(a.anahtar);
    const yaz = (v) => (v == null ? null : say ? v.replace(/\.0$/, '') + '×' : v === '0' ? 'Kapalı' : 'Açık');
    satir(a.aciklama, yaz(a.deger), yaz(a.temiz), yaz(a.varsayilan));
  }
  $('aOzet').textContent = `${uygun} / ${toplam} kamera ayarında`;
  bakimDugmeleri();
}

async function paketIslem(paketler, kaldir, grupAdi) {
  if (!paketler.length) return;
  if (paketler.length > 1) {
    const ne = grupAdi ? `"${grupAdi}" grubundaki ${paketler.length} paket` : `${paketler.length} paket`;
    const ok = await onayla(kaldir ? 'Paketler kaldırılsın mı?' : 'Paketler geri yüklensin mi?',
      kaldir ? `${ne} bu kullanıcı için kaldırılacak. İstediğin an geri yükleyebilirsin.`
             : `${ne} geri yüklenecek. Telefon internete çıkarsa bunlar yeniden güncelleme ve bildirim gönderebilir.`,
      kaldir ? 'Kaldır' : 'Geri yükle');
    if (!ok) return;
  }
  await bakimIs(async () => {
    bmsg('bMsg', '');
    $('bIlerleme').hidden = false; $('bBar').style.width = '0%';
    $('bPaket').textContent = kaldir ? 'Kaldırılıyor…' : 'Geri yükleniyor…'; $('bSayi').textContent = `0 / ${paketler.length}`;
    try {
      const r = await invoke('paket_islem', { paketler, kaldir });
      bmsg('bMsg', `${r.basarili} / ${paketler.length} paket ${kaldir ? 'kaldırıldı' : 'geri yüklendi'}` +
        (r.devre_disi.length ? `\n${r.devre_disi.length} paket korumalı olduğu için kaldırılamadı, devre dışı bırakıldı (çalışmaz): ${r.devre_disi.join(', ')}` : '') +
        (r.hatalar.length ? '\n' + r.hatalar.join('\n') : ''), r.hatalar.length > 0);
    } catch (e) { bmsg('bMsg', String(e), true); }
    $('bIlerleme').hidden = true;
    await bakimYenile();
  });
}

listen('bakim', (e) => {
  const p = e.payload;
  $('bBar').style.width = (p.n ? 100 * p.i / p.n : 0) + '%';
  $('bSayi').textContent = `${p.i} / ${p.n}`;
  if (p.paket) $('bPaket').textContent = p.paket;
});

$('btnBYenile').onclick = () => bakimIs(bakimYenile);
$('btnHepsiKaldir').onclick = () => paketIslem(bakim.gruplar.flatMap((g) => g.paketler).filter((p) => p.durum === 'yuklu').map((p) => p.ad), true);
$('btnHepsiGeri').onclick = () => paketIslem(bakim.gruplar.flatMap((g) => g.paketler).filter(temiz).map((p) => p.ad), false);

$('btnKameraAyar').onclick = async () => {
  const ok = await onayla('Kamera ayarları uygulansın mı?',
    'Uçak modu açılır; Wi-Fi, Bluetooth, mobil veri ve konum kapanır; karanlık mod açılır, animasyonlar hızlanır, titreşim kapanır, otomatik saat kapanır ve kameranın konum izni alınır.\n\nWi-Fi ile bağlıysan bağlantı kopar.', 'Uygula');
  if (!ok) return;
  bakimIs(async () => {
    try { await invoke('ayarlari_uygula', { temiz: true }); bmsg('aMsg', 'Kamera ayarları uygulandı. Saati telefonda bir kez kontrol et (otomatik saat kapalı).'); }
    catch (e) { bmsg('aMsg', String(e), true); }
    await bakimYenile(); durumYenile();
  });
};
$('btnVarsayilan').onclick = async () => {
  const ok = await onayla('Ayarlar varsayılana dönsün mü?',
    'Uçak modu kapanır; Wi-Fi ve Bluetooth açılır, animasyonlar ve titreşim eski haline döner.\n\nTelefon kayıtlı bir Wi-Fi ağına ya da SIM ile mobil veriye bağlanabilir, yani internete çıkabilir.', 'Varsayılana dön');
  if (!ok) return;
  bakimIs(async () => {
    try { await invoke('ayarlari_uygula', { temiz: false }); bmsg('aMsg', 'Ayarlar varsayılana döndü.'); }
    catch (e) { bmsg('aMsg', String(e), true); }
    await bakimYenile(); durumYenile();
  });
};
$('btnAnaEkran').onclick = async () => {
  const ok = await onayla('Ana ekran sıfırlansın mı?',
    'Boş kalan uygulama simgeleri (TikTok, Lazada…) temizlenir. Ana ekrandaki simge düzeni ve klasörler de varsayılana döner.', 'Sıfırla');
  if (!ok) return;
  bakimIs(async () => {
    try { await invoke('ana_ekrani_sifirla'); bmsg('aMsg', 'Ana ekran sıfırlandı.'); }
    catch (e) { bmsg('aMsg', String(e), true); }
  });
};
$('btnYenidenBaslat').onclick = async () => {
  const ok = await onayla('Telefon yeniden başlatılsın mı?',
    'Canlı görüntü durur. Telefon açılınca Capone onu kendiliğinden yeniden bulur (Wi-Fi bağlantısı için bir kez USB gerekir).', 'Yeniden başlat');
  if (!ok) return;
  bakimIs(async () => {
    try { await invoke('yeniden_baslat'); bmsg('aMsg', 'Telefon yeniden başlatılıyor…'); }
    catch (e) { bmsg('aMsg', String(e), true); }
  });
};

// pil
async function pilRaporu() {
  bmsg('pMsg', 'Rapor okunuyor…');
  try {
    const r = await invoke('pil_raporu');
    const s = r.saglik;
    $('pSaglik').textContent = s.asoc != null ? s.asoc + '%' : s.seviye != null ? s.seviye + '%' : '–';
    $('pSaglikAlt').textContent = s.asoc != null ? 'pil sağlığı (Samsung tahmini)' : 'şarj seviyesi';
    $('pDurum').textContent = s.durum || '–';
    $('pVoltaj').textContent = s.voltaj != null ? (s.voltaj / 1000).toFixed(2) + ' V' : '–';
    $('pKapasite').textContent = r.kapasite ? r.kapasite + ' mAh' : '–';
    $('pOgrenilen').textContent = s.ogrenilen_max ? (s.ogrenilen_min && s.ogrenilen_min !== s.ogrenilen_max ? `${s.ogrenilen_min}–${s.ogrenilen_max}` : s.ogrenilen_max) + ' mAh' : '–';
    $('pSure').textContent = r.pilde || '–';
    $('pEkranKapali').textContent = r.ekran_kapali || '–';
    $('pHarcanan').textContent = r.bosalma != null
      ? `${r.bosalma} mAh` + (r.ekran_kapali_bosalma != null ? ` (ekran kapalı ${r.ekran_kapali_bosalma}, açık ${r.ekran_acik_bosalma ?? '?'})` : '')
      : '–';
    const t = $('tuketim'); t.textContent = '';
    const liste = r.uygulamalar.filter((k) => k.mah >= 0.1).slice(0, 8);
    const max = Math.max(...liste.map((k) => k.mah), 1);
    if (!liste.length) { const p = document.createElement('div'); p.className = 'bos-not'; p.textContent = 'Henüz veri yok. Telefon hep şarjdaysa istatistik birikmez.'; t.append(p); }
    for (const k of liste) {
      const d = document.createElement('div'); d.className = 'tk';
      const a = document.createElement('span'); a.textContent = k.ad; a.title = k.ad;
      const b = document.createElement('b'); b.textContent = (k.mah >= 10 ? Math.round(k.mah) : k.mah.toFixed(1)) + ' mAh';
      const i = document.createElement('i'); i.style.width = Math.max(2, 100 * k.mah / max) + '%';
      d.append(a, b, i); t.append(d);
    }
    bmsg('pMsg', '');
  } catch (e) { bmsg('pMsg', String(e), true); }
}
$('btnPilRapor').onclick = () => bakimIs(pilRaporu);
$('btnPilTest').onclick = async () => {
  const ok = await onayla('Pil testi başlasın mı?',
    'Pil istatistikleri sıfırlanır, şimdiye kadarki tüketim kaydı silinir.\n\nSonra kabloyu çıkar, telefonu kilitle ve bir gece kendi haline bırak. Ertesi gün bağlayıp "Raporu yenile"ye bas.', 'Sıfırla ve başlat');
  if (!ok) return;
  bakimIs(async () => {
    try { await invoke('pil_sifirla'); await pilRaporu(); bmsg('pMsg', 'Pil istatistikleri sıfırlandı. Şimdi kabloyu çıkarabilirsin.'); }
    catch (e) { bmsg('pMsg', String(e), true); }
  });
};

function bakimAc() {
  if (!hazirMi() || bakimYuklendi || bakimMesgul) return;
  bakimIs(async () => { await bakimYenile(); await pilRaporu(); });
}

// ------------------------------------------------------------- konsol
const HAZIR = [
  ['Batarya', 'dumpsys battery'],
  ['Sıcaklıklar', 'dumpsys thermalservice | grep -A12 "Current temperatures"'],
  ['Depolama', 'df -h /data /sdcard'],
  ['Son kayıtlar', 'ls -lt /sdcard/DCIM/Camera | head -15'],
  ['Ön plandaki uygulama', 'dumpsys activity activities | grep -m1 ResumedActivity'],
  ['En çok CPU', 'top -b -n 1 -m 12'],
  ['Bellek', 'cat /proc/meminfo | head -6'],
  ['Çökmeler', 'logcat -d -b crash | tail -40'],
  ['Canlı log', 'logcat -v time -T 30'],
  ['Sürüm', 'getprop ro.build.display.id'],
];
const TEHLIKELI = /(^|[;&|]\s*)(rm|reboot|wipe|dd|mkfs|format|kill|am\s+force-stop)\b|pm\s+(uninstall|clear|disable|hide|suspend)|settings\s+(put|delete)|svc\s+(wifi|data|bluetooth|power)|cmd\s+connectivity/;
let konsolCalisiyor = false;
let gecmis = ayar.al('konsolGecmis', []), gecmisNo = -1;
const kc = $('kCikti');

function konsolGuncelle() {
  const hazir = hazirMi();
  $('kGirdi').disabled = $('kCalistir').disabled = !hazir || konsolCalisiyor;
  $('kCalistir').hidden = konsolCalisiyor; $('kDurdur').hidden = !konsolCalisiyor;
  document.querySelectorAll('#hazirKomutlar .btn').forEach((b) => { b.disabled = !hazir || konsolCalisiyor; });
  if (!hazir) $('kDurum').textContent = 'Telefon bağlı değil';
  else if ($('kDurum').textContent === 'Telefon bağlı değil') $('kDurum').textContent = '';
}
function ciktiyaEkle(metin, sinif) {
  const altta = kc.scrollHeight - kc.scrollTop - kc.clientHeight < 40;
  if (sinif) { const s = document.createElement('span'); s.className = sinif; s.textContent = metin; kc.append(s); }
  else kc.append(document.createTextNode(metin));
  // çok uzarsa baştan kırp
  while (kc.childNodes.length > 4000) kc.firstChild.remove();
  if (altta) kc.scrollTop = kc.scrollHeight;
}

async function konsolCalistir(komut) {
  komut = komut.trim();
  if (!komut || konsolCalisiyor || !hazirMi()) return;
  if (TEHLIKELI.test(komut)) {
    const ok = await onayla('Bu komut telefonu değiştirebilir', `$ ${komut}\n\nSilme, kaldırma, ayar değiştirme ya da yeniden başlatma içeriyor. Yine de çalıştırılsın mı?`, 'Çalıştır');
    if (!ok) return;
  }
  gecmis = [komut, ...gecmis.filter((g) => g !== komut)].slice(0, 50); ayar.koy('konsolGecmis', gecmis); gecmisNo = -1;
  $('kGirdi').value = '';
  konsolCalisiyor = true; konsolGuncelle();
  $('kDurum').textContent = 'Çalışıyor…';
  ciktiyaEkle(`$ ${komut}\n`, 'k-komut');
  kc.scrollTop = kc.scrollHeight;
  let sonKarakter = '\n';
  const kanal = new Channel();
  kanal.onmessage = (t) => { if (t) { ciktiyaEkle(t); sonKarakter = t.slice(-1); } };
  try {
    const b = await invoke('konsol_calistir', { komut, kanal });
    if (sonKarakter !== '\n') ciktiyaEkle('\n');
    const sure = b.sure_ms >= 1000 ? (b.sure_ms / 1000).toFixed(1) + ' sn' : b.sure_ms + ' ms';
    const metin = b.neden === 'durduruldu' ? `durduruldu · ${sure}` : b.neden === 'sinir' ? `çıktı 2 MB'ı aştı, durduruldu · ${sure}` : `çıkış kodu ${b.kod ?? '?'} · ${sure}`;
    ciktiyaEkle(metin + '\n\n', 'k-son' + (b.kod && b.kod !== 0 ? ' err' : ''));
    $('kDurum').textContent = metin;
    gunluk(b.kod && b.kod !== 0 ? 'uyari' : 'bilgi', `Konsol: ${komut} (${metin})`);
  } catch (e) {
    ciktiyaEkle(String(e) + '\n\n', 'k-son err');
    $('kDurum').textContent = '';
  }
  konsolCalisiyor = false; konsolGuncelle();
  $('kGirdi').focus();
}

for (const [ad, komut] of HAZIR) {
  const b = document.createElement('button'); b.className = 'btn'; b.type = 'button'; b.textContent = ad; b.title = komut;
  b.onclick = () => konsolCalistir(komut);
  $('hazirKomutlar').append(b);
}
$('kForm').onsubmit = (e) => { e.preventDefault(); konsolCalistir($('kGirdi').value); };
$('kDurdur').onclick = () => tauriInvoke('konsol_durdur');
$('kGirdi').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    if (!gecmis.length) return;
    e.preventDefault();
    gecmisNo = Math.max(-1, Math.min(gecmis.length - 1, gecmisNo + (e.key === 'ArrowUp' ? 1 : -1)));
    $('kGirdi').value = gecmisNo < 0 ? '' : gecmis[gecmisNo];
  } else if (e.key === 'c' && e.ctrlKey && konsolCalisiyor && !$('kGirdi').selectionEnd) {
    tauriInvoke('konsol_durdur');
  }
});
$('kTemizle').onclick = () => { kc.textContent = ''; $('kDurum').textContent = ''; };
$('kKopyala').onclick = () => navigator.clipboard.writeText(kc.innerText).then(() => { $('kDurum').textContent = 'Çıktı panoya kopyalandı'; });
$('gTemizle').onclick = () => { gunlukler.length = 0; $('gListe').textContent = ''; };
$('gKopyala').onclick = () => navigator.clipboard.writeText(gunlukler.map((g) => `${g.zaman.toLocaleTimeString('tr-TR')}  ${g.metin}`).join('\n'));
{
  // sayfa açılmadan önce yazılan günlükleri göster
  const l = $('gListe');
  if (!gunlukler.length) { const d = document.createElement('div'); d.className = 'g-bos'; d.textContent = 'Henüz bir şey olmadı.'; l.append(d); }
  for (const g of gunlukler) l.append(gunlukSatiri(g));
}
konsolGuncelle();

// ------------------------------------------------------------- stand ekleri
// Kayıt sayacı, kalan kayıt süresi, ısı/yer uyarıları ve pil-sıcaklık geçmişi.
let kayitBas = null, sonDurum = null;
const saatYaz = (sn) => { sn = Math.max(0, Math.floor(sn)); const h = Math.floor(sn / 3600), m = Math.floor(sn % 3600 / 60), s = sn % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
const kalanYaz = (sn) => sn >= 86400 * 2 ? Math.round(sn / 86400) + ' gün' : sn >= 3600 ? Math.floor(sn / 3600) + ' sa' + (sn < 36000 ? ' ' + Math.round(sn % 3600 / 60) + ' dk' : '') : Math.round(sn / 60) + ' dk';

function kayitSayaci() {
  const acik = kayitBas != null && hazirMi();
  $('cKayit').hidden = !acik; $('rec').hidden = !acik;
  if (!acik) return;
  const t = saatYaz((Date.now() - kayitBas) / 1000);
  $('cKayit').querySelector('span').textContent = 'Kayıt ' + t;
  $('recSure').textContent = t;
}
setInterval(kayitSayaci, 1000);

function standGuncelle(d) {
  sonDurum = d;
  const k = d.kayit || {};
  const onceki = kayitBas != null;
  kayitBas = k.suruyor && k.sure_sn != null ? Date.now() - k.sure_sn * 1000 : null;
  if (k.suruyor && !onceki) gunluk('bilgi', 'Telefon video kaydetmeye başladı');
  if (!k.suruyor && onceki) gunluk('bilgi', 'Video kaydı durdu');
  $('cKayit').title = k.parca > 1 ? `Telefon video kaydediyor (${k.parca} dosyaya bölündü)` : 'Telefon video kaydediyor';
  kayitSayaci();
  $('kKapasite').textContent = d.kalan_kayit_sn != null ? '≈ ' + kalanYaz(d.kalan_kayit_sn) : '–';
  uyarilariDenetle(d);
  ornekle(d);
}

// tetikleyiciye basınca kaydın başladığını beklemeden görelim
function kayitSonrasiYenile() {
  [1500, 4000].forEach((ms) => setTimeout(() => hazirMi() && (GORUNTU_KIP ? emit('durum_iste').catch(() => {}) : durumYenile()), ms));
}

// ---- uyarı bandı
let bantSeviye = null, bantGizli = null;
function uyarilariDenetle(d) {
  const t = d.batarya.sicaklik, kalan = d.kalan_kayit_sn, kayit = d.kayit && d.kayit.suruyor;
  // eşikler arasında küçük bir boşluk bırak ki sınırda gidip gelmesin
  const sicak = t == null ? 0 : t >= 43 || (bantSeviye === 'isi2' && t >= 42) ? 2 : t >= 40 || (bantSeviye === 'isi1' && t >= 39) ? 1 : 0;
  let yeni = null;
  if (sicak === 2) yeni = { id: 'isi2', alarm: true, baslik: `Telefon çok ısındı: ${t.toFixed(1)} °C.`,
    metin: 'Kılıfı çıkar, telefonu güneşten uzak ve havadar bir yere al; düzelmezse kaydı durdur.' };
  else if (kayit && kalan != null && kalan < 600) yeni = { id: 'yer2', alarm: true, baslik: `Kayıt yeri bitmek üzere: ≈ ${kalanYaz(kalan)}.`,
    metin: 'Kayıtları PC\'ye aktarıp telefondan sil.' };
  else if (sicak === 1) yeni = { id: 'isi1', alarm: false, baslik: `Telefon ısınıyor: ${t.toFixed(1)} °C.`, metin: '43 °C\'yi geçerse alarm verilecek.' };
  else if (kayit && kalan != null && kalan < 3600) yeni = { id: 'yer1', alarm: false, baslik: `Kayıt yeri azaldı: ≈ ${kalanYaz(kalan)}.`, metin: '' };
  const id = yeni ? yeni.id : null;
  if (id !== bantSeviye) {
    if (yeni) {
      gunluk(yeni.alarm ? 'hata' : 'uyari', yeni.baslik);
      if (yeni.alarm) window.__TAURI__.window?.getCurrentWindow().requestUserAttention(1).catch(() => {});
    }
    bantSeviye = id; bantGizli = null;
  }
  const b = $('bant');
  b.hidden = !yeni || bantGizli === id;
  if (yeni) {
    b.classList.toggle('alarm', yeni.alarm);
    $('bantBaslik').textContent = yeni.baslik; $('bantMetin').textContent = yeni.metin;
  }
}
$('bantKapat').onclick = () => { bantGizli = bantSeviye; $('bant').hidden = true; };

// ---- pil ve sıcaklık geçmişi (dakikada bir, 24 saat saklanır)
let olcumler = ayar.al('olcumler', []);
function ornekle(d) {
  const b = d.batarya, simdi = Date.now();
  if (b.seviye == null) return;
  const son = olcumler[olcumler.length - 1];
  if (son && simdi - son.t < 60000) return;
  olcumler.push({ t: simdi, s: b.seviye, c: b.sicaklik, j: b.sarj_oluyor ? 1 : 0 });
  olcumler = olcumler.filter((o) => simdi - o.t < 24 * 3600e3);
  ayar.koy('olcumler', olcumler);
  if ($('p-bakim').classList.contains('active')) grafikleriCiz();
}

const SVGNS = 'http://www.w3.org/2000/svg';
function svgEl(ad, oz) { const e = document.createElementNS(SVGNS, ad); for (const k in oz) e.setAttribute(k, oz[k]); return e; }
const saatDk = (t) => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

function grafikCiz(kap, { deger, alan, cizgiler, birim, bicim }) {
  const svg = kap.querySelector('svg'), ip = kap.querySelector('.ipucu');
  const W = svg.clientWidth || 400, H = 120, sol = 34, sag = 8, ust = 8, alt = 18;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.textContent = '';
  const simdi = Date.now(), bas = simdi - 12 * 3600e3;
  const veri = olcumler.filter((o) => o.t >= bas && deger(o) != null);
  const [y0, y1] = alan(veri.map(deger));
  const x = (t) => sol + (t - bas) / (simdi - bas) * (W - sol - sag);
  const y = (v) => ust + (1 - (v - y0) / (y1 - y0)) * (H - ust - alt);
  // ızgara ve eksen yazıları
  // yakın çizgilerin etiketleri üst üste binmesin: aralarında en az 11 px kalsın
  const ety = cizgiler.map((c) => y(c.v)).sort((a, b) => b - a), kayik = new Map();
  for (let i = 1; i < ety.length; i++) {
    const fark = ety[i - 1] - ety[i];
    if (fark < 11) { kayik.set(ety[i - 1], (11 - fark) / 2); kayik.set(ety[i], -(11 - fark) / 2); }
  }
  for (const c of cizgiler) {
    svg.append(svgEl('line', { x1: sol, x2: W - sag, y1: y(c.v), y2: y(c.v), stroke: c.renk || 'var(--line)', 'stroke-width': 1, 'stroke-dasharray': c.renk ? '4 4' : '' }));
    const tx = svgEl('text', { x: sol - 6, y: y(c.v) + 4 + (kayik.get(y(c.v)) || 0), 'text-anchor': 'end', 'font-size': 10.5, fill: 'var(--muted)' }); tx.textContent = c.etiket; svg.append(tx);
  }
  for (let h = Math.ceil(bas / 3 / 3600e3) * 3 * 3600e3; h <= simdi; h += 3 * 3600e3) {
    const tx = svgEl('text', { x: x(h), y: H - 3, 'text-anchor': 'middle', 'font-size': 10.5, fill: 'var(--muted)' }); tx.textContent = saatDk(h); svg.append(tx);
  }
  kap.querySelector('figcaption b').textContent = veri.length ? bicim(deger(veri[veri.length - 1])) : '';
  if (!veri.length) {
    const tx = svgEl('text', { x: (W + sol) / 2, y: H / 2, 'text-anchor': 'middle', 'font-size': 12, fill: 'var(--muted)' });
    tx.textContent = 'Henüz ölçüm yok'; svg.append(tx); return;
  }
  // 3 dakikadan uzun boşlukta çizgiyi kes (telefon bağlı değildi)
  let yol = '';
  veri.forEach((o, i) => { yol += (i && o.t - veri[i - 1].t < 180e3 ? 'L' : 'M') + x(o.t).toFixed(1) + ' ' + y(deger(o)).toFixed(1); });
  svg.append(svgEl('path', { d: yol, fill: 'none', stroke: 'var(--tung)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  const son = veri[veri.length - 1];
  svg.append(svgEl('circle', { cx: x(son.t), cy: y(deger(son)), r: 4, fill: 'var(--tung)', stroke: 'var(--ink2)', 'stroke-width': 2 }));
  // fareyle üzerine gelince en yakın ölçüm
  const cizgi = svgEl('line', { y1: ust, y2: H - alt, stroke: 'var(--line2)', 'stroke-width': 1, visibility: 'hidden' });
  const nokta = svgEl('circle', { r: 4, fill: 'var(--tung)', stroke: 'var(--ink2)', 'stroke-width': 2, visibility: 'hidden' });
  svg.append(cizgi, nokta);
  svg.onmousemove = (e) => {
    const r = svg.getBoundingClientRect(), mx = (e.clientX - r.left) * W / r.width;
    let en = veri[0];
    for (const o of veri) if (Math.abs(x(o.t) - mx) < Math.abs(x(en.t) - mx)) en = o;
    const px = x(en.t), py = y(deger(en));
    cizgi.setAttribute('x1', px); cizgi.setAttribute('x2', px); cizgi.setAttribute('visibility', 'visible');
    nokta.setAttribute('cx', px); nokta.setAttribute('cy', py); nokta.setAttribute('visibility', 'visible');
    ip.hidden = false; ip.textContent = `${saatDk(en.t)} · ${bicim(deger(en))}${en.j ? ' · şarjda' : ''}`;
    ip.style.left = (px * r.width / W) + 'px'; ip.style.top = (py * r.height / H) + 'px';
  };
  svg.onmouseleave = () => { cizgi.setAttribute('visibility', 'hidden'); nokta.setAttribute('visibility', 'hidden'); ip.hidden = true; };
}

function grafikleriCiz() {
  grafikCiz($('grafikPil'), {
    deger: (o) => o.s, alan: () => [0, 100], bicim: (v) => v + '%',
    cizgiler: [{ v: 0, etiket: '0' }, { v: 50, etiket: '50' }, { v: 100, etiket: '100' }],
  });
  grafikCiz($('grafikIsi'), {
    deger: (o) => o.c, bicim: (v) => v.toFixed(1) + ' °C',
    alan: (l) => [Math.min(25, ...l.map((v) => v - 2)), Math.max(46, ...l.map((v) => v + 2))],
    cizgiler: [{ v: 30, etiket: '30°' }, { v: 40, etiket: '40°', renk: 'var(--warn)' }, { v: 43, etiket: '43°', renk: 'var(--bad)' }],
  });
}
window.addEventListener('resize', () => $('p-bakim').classList.contains('active') && grafikleriCiz());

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
  if (!GORUNTU_KIP && !hazirMi() && wifiAdres()) setTimeout(() => !hazirMi() && wifiBaglan(true), 1500);
})();
