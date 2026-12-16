'use strict';
const { invoke: tauriInvoke, Channel } = window.__TAURI__.core;
const { listen, emit } = window.__TAURI__.event;
const $ = (id) => document.getElementById(id);
dilUygula();

// Aynı sayfa iki pencerede açılır: ana pencere ("main") ve telefon ekranını tek başına
// gösteren ayrı pencere ("goruntu"). Görüntü kipinde yalnızca ekran ve kayıt rozeti kalır.
const PENCERE = window.__TAURI__.window.getCurrentWindow();
const GORUNTU_KIP = PENCERE.label === 'goruntu';
if (GORUNTU_KIP) { document.body.classList.add('k-goruntu'); document.title = t('goruntu.baslik'); }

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
function evetHayir(v) { return t(v ? 'genel.acik' : 'genel.kapali'); }
function mesaj(t, hata) { const m = $('msg'); m.textContent = t || ''; m.classList.toggle('err', !!hata); }

// ------------------------------------------------------------- günlük
// Her komut çağrısı ve hatası buraya düşer (Konsol sekmesinin sağında görünür).
const gunlukler = [];
const SESSIZ = new Set(['goruntu_penceresi_kapat', 'bilgi', 'cihazlar', 'telefon_durumu', 'dokun', 'tus', 'kayit_listesi', 'bakim_durumu', 'pil_raporu',
  'klasor_ac', 'aktarim_iptal', 'konsol_calistir', 'konsol_durdur']);
const KOMUT_AD = {
  yayin_baslat: () => t('log.yayinBasladi'),
  yayin_durdur: () => t('log.yayinDurdu'),
  goruntu_penceresi_ac: () => t('log.ayriAcildi'),
  ekran_gucu: (a) => t(a.acik ? 'log.ekranAcildi' : 'log.ekranKapandi'),
  kamera_ac: (a) => t(a.kip === 'video' ? 'log.kameraVideo' : 'log.kameraFoto'),
  kayit_aktar: (a, r) => r ? (r.iptal ? t('log.aktarimIptal') : t('log.aktarimBitti', { n: r.kopyalanan })) + (r.silinen ? t('log.aktarimSilinen', { n: r.silinen }) : '') : t('log.aktarim'),
  kayit_sil: (a, r) => r ? t('log.kayitSilindi', { n: r.silinen }) : t('log.kayitSil'),
  wifi_hazirla: (a, r) => r ? (r.durum === 'baglandi' ? t('log.wifiGecildi', { adres: r.adres }) : t('log.wifiAgYok')) : t('log.wifiGecis'),
  wifi_baglan: (a) => t('log.wifiBaglandi', { adres: a.adres }),
  wifi_kapat: () => t('log.wifiKapandi'),
  wifi_ayarlari: () => t('log.wifiAyar'),
  paket_islem: (a, r) => t(a.kaldir ? 'log.paketKaldir' : 'log.paketGeri') + (r ? t('log.paketSonuc', { n: r.basarili }) + (r.devre_disi.length ? t('log.paketDevreDisi', { n: r.devre_disi.length }) : '') + (r.hatalar.length ? t('log.paketHata', { n: r.hatalar.length }) : '') : ''),
  ayarlari_uygula: (a) => t(a.temiz ? 'log.kameraAyar' : 'log.varsayilan'),
  ana_ekrani_sifirla: () => t('log.anaEkran'),
  pil_sifirla: () => t('log.pilSifir'),
  yeniden_baslat: () => t('log.yenidenBaslat'),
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
  const z = document.createElement('time'); z.textContent = saat(g.zaman);
  const s = document.createElement('span'); s.textContent = g.metin;
  d.append(z, s); return d;
}

// ------------------------------------------------------------- bağlantı ve durum
let cihazListesi = [];
let sonBaglanti = null;
let durumZamanlayici = null;
const hazirMi = () => cihazListesi.some((c) => c.durum === 'device');

function baglantiGoster() {
  temizlikModeli(null);
  const hazir = cihazListesi.filter((c) => c.durum === 'device');
  const izinBekleyen = cihazListesi.find((c) => c.durum === 'unauthorized');
  const el = $('cBaglanti');
  // iz: dilden bağımsız durum; günlüğe yalnızca durum değişince yazılır (dil değişince değil)
  let sinif, metin, iz;
  if (hazir.length) { const yol = hazir.map((c) => (c.wifi ? 'Wi-Fi' : 'USB')).join(' + '); sinif = 'ok'; metin = t('baglanti.ileBagli', { yol }); iz = yol; }
  else if (izinBekleyen) { sinif = 'warn'; metin = t('baglanti.izin'); iz = 'izin'; }
  else if (cihazListesi.length) { sinif = 'warn'; metin = t('baglanti.baglaniyor', { durum: cihazListesi[0].durum }); iz = 'b:' + cihazListesi[0].durum; }
  else { sinif = 'bad'; metin = t('genel.bagliDegil'); iz = 'yok'; }
  el.className = 'chip ' + sinif;
  if (iz !== sonBaglanti) { gunluk(sinif === 'bad' ? 'uyari' : 'bilgi', metin); sonBaglanti = iz; }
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
    $('bosBaslik').textContent = t(izinBekleyen ? 'bos.izinBaslik' : 'bos.baslik');
    $('bosMetin').textContent = t(izinBekleyen ? 'bos.izinMetin' : 'bos.metin');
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
  const cihazlar = cihazListesi;
  try {
    const d = await invoke('telefon_durumu');
    if (cihazlar !== cihazListesi) return;
    temizlikModeli(d?.model);
    if (d) durumGoster(d);
  } catch (e) {
    if (cihazlar !== cihazListesi) return;
    temizlikModeli(null);
    console.warn('durum', e);
  }
  clearTimeout(durumZamanlayici);
  if (hazirMi()) durumZamanlayici = setTimeout(durumYenile, 5000);
}

function durumGoster(d) {
  const b = d.batarya;
  chip($('cBatarya'), b.seviye != null ? t('chip.pil', { s: b.seviye }) + (b.sarj_oluyor ? t('chip.sarjda') : '') : null);
  chip($('cSicaklik'), b.sicaklik != null ? `${ondalik(b.sicaklik)} °C` : null, 't-' + sicaklikSinifi(b.sicaklik));
  chip($('cAlan'), d.bos_alan ? t('chip.bos', { alan: d.bos_alan }) + (d.kalan_kayit_sn != null ? t('chip.video', { sure: kalanYaz(d.kalan_kayit_sn) }) : '') : null);
  chip($('cModel'), d.model ? `${d.model} · Android ${d.android || '?'}` : null, 'muted');

  $('kBatarya').textContent = b.seviye != null ? b.seviye + '%' : '–';
  const bar = $('kBataryaBar');
  bar.style.width = (b.seviye || 0) + '%';
  bar.style.background = b.seviye <= 15 ? 'var(--bad)' : b.seviye <= 30 ? 'var(--warn)' : 'var(--ok)';
  $('kSarj').textContent = t(b.sarj_oluyor ? 'bakim.sarjOluyor' : 'bakim.pilden');
  $('kKoruma').textContent = evetHayir(b.koruma);
  const ks = $('kSicaklik');
  ks.textContent = b.sicaklik != null ? ondalik(b.sicaklik) + ' °C' : '–';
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

// metin: sözlük anahtarı ya da metni üreten işlev (dil değişince yeniden yazılabilsin diye)
let sonOrtu = null;
function ortu(metin, buton = true, butonAnahtar = 'ortu.baslat') {
  sonOrtu = { metin, butonAnahtar };
  $('overlay').hidden = false; $('overlay').classList.toggle('ayrik', ayriPencere);
  $('ovStart').hidden = !buton; ortuMetni();
}
function ortuMetni() {
  if (!sonOrtu) return;
  $('ovText').textContent = typeof sonOrtu.metin === 'function' ? sonOrtu.metin() : t(sonOrtu.metin);
  $('ovStart').textContent = t(sonOrtu.butonAnahtar);
}

async function yayinBaslat() {
  yayinIsteniyor = true;
  clearTimeout(yenidenDeneme);
  if (!('VideoDecoder' in window)) { ortu('ortu.webcodecs', false); return; }
  const no = ++oturumNo;
  ortu('ortu.baglaniyor', false);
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
    const tekrar = hazirMi();
    ortu(() => t('ortu.baslatilamadi', { hata: e }) + (tekrar ? '\n' + t('ortu.tekrar') : ''), !tekrar);
    if (hazirMi()) yenidenDeneme = setTimeout(() => yayinIsteniyor && yayinBaslat(), 3000);
  }
}

async function yayinBitti(no, sebep) {
  if (no !== oturumNo) return;
  yayinAcik = false;
  $('live').classList.remove('on'); $('fps').classList.remove('on');
  await invoke('yayin_durdur').catch(() => {});
  if (yayinIsteniyor && hazirMi()) {
    ortu(() => t('ortu.koptu', { sebep }), false);
    yenidenDeneme = setTimeout(() => yayinIsteniyor && yayinBaslat(), 2000);
  } else {
    ortu('ortu.kapali');
  }
}

async function yayinDurdur() {
  if (ayriPencere) { geriDonunceBaslat = false; await invoke('goruntu_penceresi_kapat').catch(() => {}); }
  yayinIsteniyor = false; yayinAcik = false; oturumNo++;
  clearTimeout(yenidenDeneme);
  $('live').classList.remove('on'); $('fps').classList.remove('on');
  await invoke('yayin_durdur').catch(() => {});
  ortu('ortu.kapali');
}

setInterval(() => {
  const simdi = performance.now();
  $('fps').textContent = Math.round(kareSayisi * 1000 / (simdi - fpsZaman)) + ' fps · ' + videoW + '×' + videoH;
  kareSayisi = 0; fpsZaman = simdi;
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
  ortu('ortu.ayrik', true, 'ortu.geriGetir');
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
  $('btnStart').textContent = t(ayriPencere ? 'ortu.geriGetir' : 'canli.baslat');
}
$('btnAyir').onclick = ayriPencereAc;

if (!GORUNTU_KIP) {
  listen('goruntu_kapandi', () => {
    if (!ayriPencere) return;
    ayriPencere = false; ayriDurum();
    gunluk('bilgi', t('log.geriDondu'));
    if (geriDonunceBaslat && hazirMi()) yayinBaslat(); else ortu('ortu.kapali');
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
    $('gUstte').title = t(ustte ? 'goruntu.ustteAcik' : 'goruntu.ustteKapali');
    $('gUstte').setAttribute('aria-label', $('gUstte').title);
  };
  ustteGoster();
  dilDinle(ustteGoster);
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
  d.textContent = usb && kab ? t('wifi.durumIkisi', { seri: kab.seri }) : kab ? t('wifi.durumWifi', { seri: kab.seri }) : usb ? t('wifi.durumUsb') : '';
  $('btnWifi').disabled = wifiMesgul || !usb || !!kab;
  $('btnWifiKapat').disabled = wifiMesgul || !(kab || telefonWifi);
  $('btnWifiAyar').disabled = wifiMesgul || !(usb || kab);
  const a = wifiAdres();
  $('btnWifiBaglan').hidden = hazirMi() || !a;
  $('btnWifiBaglan').disabled = wifiMesgul;
  $('btnWifiBaglan').textContent = a ? t('wifi.baglanAdres', { adres: a }) : t('wifi.baglan');
}

async function wifiIs(is) {
  wifiMesgul = true; wifiGuncelle();
  try { await is(); } finally { wifiMesgul = false; wifiGuncelle(); }
}

$('btnWifi').onclick = () => wifiIs(async () => {
  mesaj(t('wifi.hazirlaniyor'));
  try {
    const r = await invoke('wifi_hazirla');
    if (r.durum === 'baglandi') ayar.koy('wifiAdres', r.adres);
    mesaj(r.mesaj, r.durum !== 'baglandi');
  } catch (e) { mesaj(String(e), true); }
});

$('btnWifiKapat').onclick = () => wifiIs(async () => {
  mesaj(t('wifi.kapatiliyor'));
  try { mesaj(await invoke('wifi_kapat')); ayar.koy('wifiAdres', null); telefonWifi = false; }
  catch (e) { mesaj(String(e), true); }
});

$('btnWifiAyar').onclick = () => invoke('wifi_ayarlari').catch((e) => mesaj(String(e), true));

async function wifiBaglan(sessiz) {
  const a = wifiAdres(); if (!a) return;
  const n = $('wifiNot'); n.classList.remove('err');
  if (!sessiz) n.textContent = t('ortu.baglaniyor');
  await wifiIs(async () => {
    try { await invoke('wifi_baglan', { adres: a }); n.textContent = ''; }
    catch (e) { if (!sessiz) { n.textContent = String(e); n.classList.add('err'); } }
  });
}
$('btnWifiBaglan').onclick = () => wifiBaglan(false);

// ------------------------------------------------------------- onay penceresi
function onayla(baslik, metin, tamam = t('genel.tamam')) {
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
const insan = (b) => b >= 1e9 ? ondalik(b / 1e9) + ' GB' : b >= 1e6 ? Math.round(b / 1e6) + ' MB' : b > 0 ? Math.max(1, Math.round(b / 1e3)) + ' KB' : '0 KB';
const sureYaz = (s) => s >= 3600 ? t('sure.sa', { n: Math.floor(s / 3600) }) + ' ' + t('sure.dk', { n: Math.round(s % 3600 / 60) })
  : s >= 60 ? t('sure.dk', { n: Math.floor(s / 60) }) + ' ' + t('sure.sn', { n: Math.round(s % 60) }) : t('sure.sn', { n: Math.round(s) });
// pil raporundaki uzun süreler: "20 sa 44 dk 36 sn"
const uzunSure = (sn) => {
  const p = [[86400, 'sure.gun'], [3600, 'sure.sa'], [60, 'sure.dk'], [1, 'sure.sn']]
    .map(([b, k]) => { const n = Math.floor(sn / b); sn %= b; return n ? t(k, { n }) : ''; }).filter(Boolean);
  return p.length ? p.join(' ') : t('sure.sn', { n: 0 });
};
const kmsg = (t, hata) => { const m = $('kMsg'); m.textContent = t || ''; m.classList.toggle('err', !!hata); };
const gunAdi = (g) => { const d = new Date(g + 'T12:00:00'); return isNaN(d) ? g : gunYaz(d); };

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
  $('oTel').textContent = t('kayit.nDosya', { n: kayitlar.length });
  $('oTelAlt').textContent = t('kayit.ozetAlt', { boyut: insan(top(kayitlar)), v: vid, f: kayitlar.length - vid });
  $('oYeni').textContent = yeni.length ? t('kayit.nDosya', { n: yeni.length }) : t('kayit.hepsiPcde');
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
    const tur = document.createElement('span'); tur.className = 'tur' + (k.video ? ' v' : ''); tur.textContent = t(k.video ? 'kayit.video' : 'kayit.foto');
    ad.append(tur, document.createTextNode(k.ad)); c1.append(ad);
    const c2 = tr.insertCell(); c2.className = 'r'; c2.textContent = insan(k.boyut);
    tr.insertCell().textContent = saat(k.zaman * 1000, false);
    const c4 = tr.insertCell(); c4.className = k.aktarildi ? 'durum-ok' : 'durum-yok'; c4.textContent = t(k.aktarildi ? 'kayit.pcde' : 'kayit.yalnizTel');
    const c5 = tr.insertCell();
    if (k.aktarildi) {
      const b = document.createElement('button'); b.className = 'link'; b.textContent = t('kayit.goster');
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
  $('btnSil').textContent = silinebilir.length ? t('kayit.silN', { n: silinebilir.length }) : t('kayit.sil');
  const yeni = (s.length ? s : kayitlar).filter((k) => !k.aktarildi);
  $('btnAktar').textContent = s.length ? (yeni.length ? t('kayit.aktarSecili', { n: yeni.length }) : t('kayit.seciliPcde')) : t('kayit.aktarYeni');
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
    const ok = await onayla(t('kayit.aktarSilBaslik'),
      t('kayit.aktarSilMetin', { n: yeni.length, boyut: insan(yeni.reduce((a, k) => a + k.boyut, 0)), tum }), t('kayit.aktarSilTamam'));
    if (!ok) return;
  }
  aktariliyor = true; seciliGuncelle(); kmsg('');
  $('ilerleme').hidden = false; $('btnIptal').disabled = false;
  $('iDosya').textContent = t('kayit.hazirlaniyor'); $('iSayi').textContent = ''; $('iToplam').textContent = ''; $('iHiz').textContent = '';
  $('iBarDosya').style.width = '0'; $('iBarToplam').style.width = '0';
  try {
    const r = await invoke('kayit_aktar', { adlar: s.length ? s.map((k) => k.ad) : null, sil });
    const parca = [];
    if (r.kopyalanan) parca.push(t('kayit.kopyalandi', { n: r.kopyalanan, boyut: insan(r.bayt), sure: sureYaz(r.sure) }));
    else if (!r.iptal) parca.push(t('kayit.yeniYok'));
    if (sil) parca.push(t('kayit.silindi', { n: r.silinen }));
    if (r.iptal) parca.push(t('kayit.iptalEdildi'));
    kmsg(parca.join(' · ') + (r.hatalar.length ? '\n' + r.hatalar.join('\n') : ''), r.hatalar.length > 0);
  } catch (e) { kmsg(String(e), true); }
  aktariliyor = false; $('ilerleme').hidden = true; secili.clear();
  kayitYenile(); durumYenile();
};

$('btnIptal').onclick = () => { $('btnIptal').disabled = true; $('iDosya').textContent = t('kayit.iptalEdiliyor'); invoke('aktarim_iptal'); };

$('btnSil').onclick = async () => {
  const l = kayitlar.filter((k) => secili.has(k.ad) && k.aktarildi);
  if (!l.length) return;
  const ok = await onayla(t('kayit.silBaslik'),
    t('kayit.silMetin', { n: l.length, boyut: insan(l.reduce((a, k) => a + k.boyut, 0)) }), t('kayit.silTamam'));
  if (!ok) return;
  try {
    const r = await invoke('kayit_sil', { adlar: l.map((k) => k.ad) });
    kmsg(t('kayit.silindi', { n: r.silinen }) + (r.hatalar.length ? '\n' + r.hatalar.join('\n') : ''), r.hatalar.length > 0);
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
  $('iHiz').textContent = p.hiz > 0 ? t('kayit.hiz', { hiz: ondalik(p.hiz / 1e6), kalan: sureYaz(kalan) }) : '';
});

// ------------------------------------------------------------- bakım
let bakim = null, bakimYuklendi = false, bakimMesgul = false;
let temizlikAcik = false;

function temizlikModeli(model) {
  const acik = model === 'SM-A426B' && hazirMi();
  if (acik === temizlikAcik) return;
  temizlikAcik = acik;
  $('temizlikUyari').hidden = acik;
  for (const id of ['tOzet', 'temizlikIpucu', 'gruplar']) $(id).hidden = !acik;
  if (bakim) bakimCiz();
}
const acikGruplar = new Set();
const bmsg = (id, t, hata) => { const m = $(id); m.textContent = t || ''; m.classList.toggle('err', !!hata); };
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
  $('tOzet').textContent = t('bakim.tOzet', { k: k - kd }) + (kd ? t('bakim.tOzetDevreDisi', { n: kd }) : '') + t('bakim.tOzetYuklu', { n: y }) + (yok ? t('bakim.tOzetYok', { n: yok }) : '');
  const kap = $('gruplar');
  kap.textContent = '';
  for (const g of bakim.gruplar) {
    const s = grupSayaci(g);
    const d = document.createElement('details');
    d.className = 'grup'; d.open = acikGruplar.has(g.ad);
    d.addEventListener('toggle', () => (d.open ? acikGruplar.add(g.ad) : acikGruplar.delete(g.ad)));
    const sum = document.createElement('summary');
    const ad = document.createElement('span'); ad.className = 'gad'; ad.textContent = yerelAlan(g, 'ad');
    const say = document.createElement('span'); say.className = 'say';
    say.textContent = s.n ? t('bakim.grupTemiz', { k: s.k, n: s.n }) : t('bakim.grupYok');
    say.classList.toggle('ok', s.n > 0 && s.k === s.n);
    sum.append(ad, say);
    const kalan = g.paketler.filter((p) => p.durum === 'yuklu').map((p) => p.ad);
    const geri = g.paketler.filter(temiz).map((p) => p.ad);
    const gb = document.createElement('button');
    gb.className = 'btn kucuk';
    gb.textContent = t(kalan.length ? 'bakim.grupKaldir' : 'bakim.grupGeri');
    gb.disabled = bakimMesgul || (!kalan.length && !geri.length);
    gb.onclick = (e) => { e.preventDefault(); paketIslem(kalan.length ? kalan : geri, kalan.length > 0, yerelAlan(g, 'ad')); };
    sum.append(gb);
    const liste = document.createElement('div'); liste.className = 'paketler';
    for (const p of g.paketler) {
      const r = document.createElement('div'); r.className = 'pk';
      const c = document.createElement('code'); c.textContent = p.ad; c.title = p.ad;
      const pill = document.createElement('span'); pill.className = 'pill ' + p.durum; pill.textContent = t('paket.' + p.durum);
      r.append(c, pill);
      if (p.durum !== 'yok') {
        const b = document.createElement('button'); b.className = 'link';
        b.textContent = t(p.durum === 'yuklu' ? 'bakim.kaldir' : 'bakim.geriYukle');
        b.disabled = bakimMesgul;
        b.onclick = () => paketIslem([p.ad], p.durum === 'yuklu');
        r.append(b);
      }
      liste.append(r);
    }
    d.append(sum, liste);
    kap.append(d);
  }
  $('btnHepsiKaldir').hidden = !temizlikAcik || y === 0;
  $('btnHepsiGeri').hidden = !temizlikAcik || k === 0;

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
  const ACIK = t('genel.acik'), KAPALI = t('genel.kapali');
  const ac = (v) => (v == null ? null : v ? ACIK : KAPALI);
  const o = bakim.ozel;
  satir(t('bakim.ucak'), ac(o.ucak), ACIK, KAPALI);
  satir('Wi-Fi', ac(o.wifi), KAPALI, ACIK);
  satir(t('ayar.bluetooth'), ac(o.bluetooth), KAPALI, ACIK);
  satir(t('ayar.karanlik'), ac(o.gece), ACIK, KAPALI);
  satir(t('ayar.kameraKonum'), o.kamera_konum == null ? KAPALI : ac(o.kamera_konum), KAPALI, t('genel.sorar'));
  for (const a of bakim.ayarlar) {
    const say = /scale$/.test(a.anahtar);
    const yaz = (v) => (v == null ? null : say ? sayi(Number(v)) + '×' : v === '0' ? KAPALI : ACIK);
    satir(yerelAlan(a, 'aciklama'), yaz(a.deger), yaz(a.temiz), yaz(a.varsayilan));
  }
  $('aOzet').textContent = t('bakim.aOzet', { u: uygun, n: toplam });
  bakimDugmeleri();
}

async function paketIslem(paketler, kaldir, grupAdi) {
  if (!temizlikAcik || !paketler.length) return;
  if (paketler.length > 1) {
    const ne = grupAdi ? t('paket.grupNe', { grup: grupAdi, n: paketler.length }) : t('paket.ne', { n: paketler.length });
    const ok = await onayla(t(kaldir ? 'paket.kaldirBaslik' : 'paket.geriBaslik'),
      t(kaldir ? 'paket.kaldirMetin' : 'paket.geriMetin', { ne }),
      t(kaldir ? 'bakim.kaldir' : 'bakim.geriYukle'));
    if (!ok) return;
  }
  await bakimIs(async () => {
    bmsg('bMsg', '');
    $('bIlerleme').hidden = false; $('bBar').style.width = '0%';
    $('bPaket').textContent = t(kaldir ? 'paket.kaldiriliyor' : 'paket.geriYukleniyor'); $('bSayi').textContent = `0 / ${paketler.length}`;
    try {
      const r = await invoke('paket_islem', { paketler, kaldir });
      bmsg('bMsg', t(kaldir ? 'paket.sonucKaldir' : 'paket.sonucGeri', { b: r.basarili, n: paketler.length }) +
        (r.devre_disi.length ? '\n' + t('paket.devreDisiNot', { n: r.devre_disi.length, liste: r.devre_disi.join(', ') }) : '') +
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
  const ok = await onayla(t('ayar.kameraBaslik'), t('ayar.kameraMetin'), t('ayar.uygula'));
  if (!ok) return;
  bakimIs(async () => {
    try { await invoke('ayarlari_uygula', { temiz: true }); bmsg('aMsg', t('ayar.kameraTamam')); }
    catch (e) { bmsg('aMsg', String(e), true); }
    await bakimYenile(); durumYenile();
  });
};
$('btnVarsayilan').onclick = async () => {
  const ok = await onayla(t('ayar.varsayilanBaslik'), t('ayar.varsayilanMetin'), t('bakim.varsayilanaDon'));
  if (!ok) return;
  bakimIs(async () => {
    try { await invoke('ayarlari_uygula', { temiz: false }); bmsg('aMsg', t('ayar.varsayilanTamam')); }
    catch (e) { bmsg('aMsg', String(e), true); }
    await bakimYenile(); durumYenile();
  });
};
$('btnAnaEkran').onclick = async () => {
  const ok = await onayla(t('ayar.anaEkranBaslik'), t('ayar.anaEkranMetin'), t('ayar.sifirla'));
  if (!ok) return;
  bakimIs(async () => {
    try { await invoke('ana_ekrani_sifirla'); bmsg('aMsg', t('ayar.anaEkranTamam')); }
    catch (e) { bmsg('aMsg', String(e), true); }
  });
};
$('btnYenidenBaslat').onclick = async () => {
  const ok = await onayla(t('ayar.yenidenBaslik'), t('ayar.yenidenMetin'), t('ayar.yenidenTamam'));
  if (!ok) return;
  bakimIs(async () => {
    try { await invoke('yeniden_baslat'); bmsg('aMsg', t('ayar.yenidenBasliyor')); }
    catch (e) { bmsg('aMsg', String(e), true); }
  });
};

// pil
async function pilRaporu() {
  bmsg('pMsg', t('bakim.raporOkunuyor'));
  try {
    sonPil = await invoke('pil_raporu');
    pilCiz(sonPil);
    bmsg('pMsg', '');
  } catch (e) { bmsg('pMsg', String(e), true); }
}
let sonPil = null;
function pilCiz(r) {
  const s = r.saglik;
  $('pSaglik').textContent = s.asoc != null ? s.asoc + '%' : s.seviye != null ? s.seviye + '%' : '–';
  $('pSaglikAlt').textContent = t(s.asoc != null ? 'bakim.pilSaglikSamsung' : 'bakim.sarjSeviye');
  $('pDurum').textContent = s.durum ? t('saglik.' + s.durum) : '–';
  $('pVoltaj').textContent = s.voltaj != null ? ondalik(s.voltaj / 1000, 2) + ' V' : '–';
  $('pKapasite').textContent = r.kapasite ? r.kapasite + ' mAh' : '–';
  $('pOgrenilen').textContent = s.ogrenilen_max ? (s.ogrenilen_min && s.ogrenilen_min !== s.ogrenilen_max ? `${s.ogrenilen_min}–${s.ogrenilen_max}` : s.ogrenilen_max) + ' mAh' : '–';
  $('pSure').textContent = r.pilde != null ? uzunSure(r.pilde) : '–';
  $('pEkranKapali').textContent = r.ekran_kapali != null ? uzunSure(r.ekran_kapali) : '–';
  $('pHarcanan').textContent = r.bosalma != null
    ? `${sayi(r.bosalma)} mAh` + (r.ekran_kapali_bosalma != null ? t('bakim.harcananDetay', { k: sayi(r.ekran_kapali_bosalma), a: r.ekran_acik_bosalma != null ? sayi(r.ekran_acik_bosalma) : '?' }) : '')
    : '–';
  const tk = $('tuketim'); tk.textContent = '';
  const liste = r.uygulamalar.filter((k) => k.mah >= 0.1).slice(0, 8);
  const max = Math.max(...liste.map((k) => k.mah), 1);
  if (!liste.length) { const p = document.createElement('div'); p.className = 'bos-not'; p.textContent = t('bakim.veriYok'); tk.append(p); }
  for (const k of liste) {
    const d = document.createElement('div'); d.className = 'tk';
    const ad = k.sistem ? t('uid.' + k.sistem) : k.ad;
    const a = document.createElement('span'); a.textContent = ad; a.title = ad;
    const b = document.createElement('b'); b.textContent = (k.mah >= 10 ? sayi(Math.round(k.mah)) : ondalik(k.mah)) + ' mAh';
    const i = document.createElement('i'); i.style.width = Math.max(2, 100 * k.mah / max) + '%';
    d.append(a, b, i); tk.append(d);
  }
}
$('btnPilRapor').onclick = () => bakimIs(pilRaporu);
$('btnPilTest').onclick = async () => {
  const ok = await onayla(t('pil.testBaslik'), t('pil.testMetin'), t('pil.testTamam'));
  if (!ok) return;
  bakimIs(async () => {
    try { await invoke('pil_sifirla'); await pilRaporu(); bmsg('pMsg', t('pil.testBasladi')); }
    catch (e) { bmsg('pMsg', String(e), true); }
  });
};

function bakimAc() {
  if (!hazirMi() || bakimYuklendi || bakimMesgul) return;
  bakimIs(async () => { await bakimYenile(); await pilRaporu(); });
}

// ------------------------------------------------------------- konsol
const HAZIR = [
  ['hazir.batarya', 'dumpsys battery'],
  ['hazir.sicaklik', 'dumpsys thermalservice | grep -A12 "Current temperatures"'],
  ['hazir.depolama', 'df -h /data /sdcard'],
  ['hazir.sonKayit', 'ls -lt /sdcard/DCIM/Camera | head -15'],
  ['hazir.onPlan', 'dumpsys activity activities | grep -m1 ResumedActivity'],
  ['hazir.cpu', 'top -b -n 1 -m 12'],
  ['hazir.bellek', 'cat /proc/meminfo | head -6'],
  ['hazir.cokme', 'logcat -d -b crash | tail -40'],
  ['hazir.canliLog', 'logcat -v time -T 30'],
  ['hazir.surum', 'getprop ro.build.display.id'],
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
  const kd = $('kDurum');
  if (!hazir) { kd.textContent = t('genel.bagliDegil'); kd.dataset.bagliDegil = '1'; }
  else if (kd.dataset.bagliDegil) { kd.textContent = ''; delete kd.dataset.bagliDegil; }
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
    const ok = await onayla(t('konsol.tehlikeBaslik'), t('konsol.tehlikeMetin', { komut }), t('konsol.calistir'));
    if (!ok) return;
  }
  gecmis = [komut, ...gecmis.filter((g) => g !== komut)].slice(0, 50); ayar.koy('konsolGecmis', gecmis); gecmisNo = -1;
  $('kGirdi').value = '';
  konsolCalisiyor = true; konsolGuncelle();
  $('kDurum').textContent = t('konsol.calisiyor');
  ciktiyaEkle(`$ ${komut}\n`, 'k-komut');
  kc.scrollTop = kc.scrollHeight;
  let sonKarakter = '\n';
  const kanal = new Channel();
  kanal.onmessage = (t) => { if (t) { ciktiyaEkle(t); sonKarakter = t.slice(-1); } };
  try {
    const b = await invoke('konsol_calistir', { komut, kanal });
    if (sonKarakter !== '\n') ciktiyaEkle('\n');
    const sure = b.sure_ms >= 1000 ? t('sure.sn', { n: ondalik(b.sure_ms / 1000) }) : b.sure_ms + ' ms';
    const metin = b.neden === 'durduruldu' ? t('konsol.durduruldu', { sure }) : b.neden === 'sinir' ? t('konsol.sinir', { sure }) : t('konsol.kod', { kod: b.kod ?? '?', sure });
    ciktiyaEkle(metin + '\n\n', 'k-son' + (b.kod && b.kod !== 0 ? ' err' : ''));
    $('kDurum').textContent = metin;
    gunluk(b.kod && b.kod !== 0 ? 'uyari' : 'bilgi', t('log.konsol', { komut, sonuc: metin }));
  } catch (e) {
    ciktiyaEkle(String(e) + '\n\n', 'k-son err');
    $('kDurum').textContent = '';
  }
  konsolCalisiyor = false; konsolGuncelle();
  $('kGirdi').focus();
}

for (const [ad, komut] of HAZIR) {
  const b = document.createElement('button'); b.className = 'btn'; b.type = 'button'; b.dataset.t = ad; b.textContent = t(ad); b.title = komut;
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
$('kKopyala').onclick = () => navigator.clipboard.writeText(kc.innerText).then(() => { $('kDurum').textContent = t('konsol.kopyalandi'); });
$('gTemizle').onclick = () => { gunlukler.length = 0; $('gListe').textContent = ''; };
$('gKopyala').onclick = () => navigator.clipboard.writeText(gunlukler.map((g) => `${saat(g.zaman)}  ${g.metin}`).join('\n'));
{
  // sayfa açılmadan önce yazılan günlükleri göster
  const l = $('gListe');
  if (!gunlukler.length) { const d = document.createElement('div'); d.className = 'g-bos'; d.dataset.t = 'log.bos'; d.textContent = t('log.bos'); l.append(d); }
  for (const g of gunlukler) l.append(gunlukSatiri(g));
}
konsolGuncelle();

// ------------------------------------------------------------- stand ekleri
// Kayıt sayacı, kalan kayıt süresi, ısı/yer uyarıları ve pil-sıcaklık geçmişi.
let kayitBas = null, sonDurum = null;
const saatYaz = (sn) => { sn = Math.max(0, Math.floor(sn)); const h = Math.floor(sn / 3600), m = Math.floor(sn % 3600 / 60), s = sn % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
const kalanYaz = (sn) => sn >= 86400 * 2 ? t('sure.gun', { n: Math.round(sn / 86400) })
  : sn >= 3600 ? t('sure.sa', { n: Math.floor(sn / 3600) }) + (sn < 36000 ? ' ' + t('sure.dk', { n: Math.round(sn % 3600 / 60) }) : '') : t('sure.dk', { n: Math.round(sn / 60) });

function kayitSayaci() {
  const acik = kayitBas != null && hazirMi();
  $('cKayit').hidden = !acik; $('rec').hidden = !acik;
  if (!acik) return;
  const sure = saatYaz((Date.now() - kayitBas) / 1000);
  $('cKayit').querySelector('span').textContent = t('chip.kayit', { sure });
  $('recSure').textContent = sure;
}
setInterval(kayitSayaci, 1000);

function standGuncelle(d) {
  sonDurum = d;
  const k = d.kayit || {};
  const onceki = kayitBas != null;
  kayitBas = k.suruyor && k.sure_sn != null ? Date.now() - k.sure_sn * 1000 : null;
  if (k.suruyor && !onceki) gunluk('bilgi', t('log.kayitBasladi'));
  if (!k.suruyor && onceki) gunluk('bilgi', t('log.kayitDurdu'));
  $('cKayit').title = k.parca > 1 ? t('kayit.ipucuParca', { n: k.parca }) : t('kayit.ipucu');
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
  const isi = d.batarya.sicaklik, kalan = d.kalan_kayit_sn, kayit = d.kayit && d.kayit.suruyor;
  // eşikler arasında küçük bir boşluk bırak ki sınırda gidip gelmesin
  const sicak = isi == null ? 0 : isi >= 43 || (bantSeviye === 'isi2' && isi >= 42) ? 2 : isi >= 40 || (bantSeviye === 'isi1' && isi >= 39) ? 1 : 0;
  let yeni = null;
  if (sicak === 2) yeni = { id: 'isi2', alarm: true, baslik: t('bant.isi2', { t: ondalik(isi) }), metin: t('bant.isi2Metin') };
  else if (kayit && kalan != null && kalan < 600) yeni = { id: 'yer2', alarm: true, baslik: t('bant.yer2', { sure: kalanYaz(kalan) }), metin: t('bant.yer2Metin') };
  else if (sicak === 1) yeni = { id: 'isi1', alarm: false, baslik: t('bant.isi1', { t: ondalik(isi) }), metin: t('bant.isi1Metin') };
  else if (kayit && kalan != null && kalan < 3600) yeni = { id: 'yer1', alarm: false, baslik: t('bant.yer1', { sure: kalanYaz(kalan) }), metin: '' };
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
const saatDk = (z) => saat(z, false);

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
    tx.textContent = t('bakim.olcumYok'); svg.append(tx); return;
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
    ip.hidden = false; ip.textContent = `${saatDk(en.t)} · ${bicim(deger(en))}${en.j ? t('chip.sarjda') : ''}`;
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
    deger: (o) => o.c, bicim: (v) => ondalik(v) + ' °C',
    alan: (l) => [Math.min(25, ...l.map((v) => v - 2)), Math.max(46, ...l.map((v) => v + 2))],
    cizgiler: [{ v: 30, etiket: '30°' }, { v: 40, etiket: '40°', renk: 'var(--warn)' }, { v: 43, etiket: '43°', renk: 'var(--bad)' }],
  });
}
window.addEventListener('resize', () => $('p-bakim').classList.contains('active') && grafikleriCiz());

// ------------------------------------------------------------- dil değişince
let uygBilgi = null;
function bilgiCiz() {
  const b = uygBilgi; if (!b) return;
  $('surum').textContent = t('bilgi.surum', { s: b.surum });
  $('adbBilgi').textContent = (b.adb_yolu ? `ADB ${b.adb_surumu || ''}` : t('bilgi.adbYok')) +
    (b.scrcpy ? ` · scrcpy ${b.scrcpy}` : t('bilgi.scrcpyYok'));
}
// data-t'li öğeleri dilUygula çevirir; JS'in kendi yazdığı metinler burada yeniden çizilir.
const rustDil = () => tauriInvoke('dil_ayarla', { dil: DIL }).catch(() => {});
rustDil();
$('dilDegis').onclick = () => dilSec(DIL === 'tr' ? 'en' : 'tr');
dilDinle(() => {
  rustDil();
  if (GORUNTU_KIP) { document.title = t('goruntu.baslik'); PENCERE.setTitle(document.title).catch(() => {}); }
  bilgiCiz(); ortuMetni(); ayriDurum(); baglantiGoster(); wifiGuncelle(); kayitSayaci();
  if (sonDurum && hazirMi()) durumGoster(sonDurum);
  if (kayitYuklendi) kayitCiz();
  if (bakim) bakimCiz();
  if (sonPil) pilCiz(sonPil);
  grafikleriCiz(); konsolGuncelle();
});

// ------------------------------------------------------------- başlangıç
(async () => {
  try { uygBilgi = await invoke('bilgi'); bilgiCiz(); } catch (e) { $('adbBilgi').textContent = String(e); }

  await listen('cihazlar', (e) => { cihazListesi = e.payload; baglantiGoster(); });
  cihazListesi = await invoke('cihazlar');
  baglantiGoster();
  if (!GORUNTU_KIP && !hazirMi() && wifiAdres()) setTimeout(() => !hazirMi() && wifiBaglan(true), 1500);
})();
