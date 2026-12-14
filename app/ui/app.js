'use strict';
const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;
const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------- sekmeler
document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === b));
  document.querySelectorAll('.page').forEach((p) => p.classList.toggle('active', p.id === 'p-' + b.dataset.tab));
}));

// ------------------------------------------------------------- yardımcılar
function chip(el, text, cls) {
  el.hidden = text == null;
  if (text == null) return;
  el.className = 'chip ' + (cls || '');
  el.textContent = text;
}
function sicaklikSinifi(t) { return t >= 43 ? 'bad' : t >= 40 ? 'warn' : 'ok'; }
function evetHayir(v, evet = 'Açık', hayir = 'Kapalı') { return v ? evet : hayir; }

// ------------------------------------------------------------- bağlantı
let cihazListesi = [];
let durumZamanlayici = null;

function baglantiGoster() {
  const hazir = cihazListesi.filter((c) => c.durum === 'device');
  const izinBekleyen = cihazListesi.find((c) => c.durum === 'unauthorized');
  const el = $('cBaglanti');
  let sinif, metin;
  if (hazir.length) {
    sinif = 'ok';
    metin = hazir.map((c) => (c.wifi ? 'Wi-Fi' : 'USB')).join(' + ') + ' ile bağlı';
  } else if (izinBekleyen) {
    sinif = 'warn'; metin = 'İzin bekleniyor';
  } else if (cihazListesi.length) {
    sinif = 'warn'; metin = 'Bağlanıyor (' + cihazListesi[0].durum + ')';
  } else {
    sinif = 'bad'; metin = 'Telefon bağlı değil';
  }
  el.className = 'chip ' + sinif;
  el.innerHTML = '<i class="dot"></i><span></span>';
  el.querySelector('span').textContent = metin;

  if (!hazir.length) {
    $('kartlar').hidden = true; $('bos').hidden = false;
    $('bosBaslik').textContent = izinBekleyen ? 'Telefonda izin ver' : 'Telefon bekleniyor';
    $('bosMetin').textContent = izinBekleyen
      ? 'Telefonun ekranında "USB hata ayıklamaya izin verilsin mi?" sorusuna "Her zaman izin ver" kutusunu işaretleyip onay ver.'
      : 'Telefonu USB kablosuyla bağla. USB hata ayıklama açık olmalı.';
    ['cBatarya', 'cSicaklik', 'cAlan', 'cModel'].forEach((id) => chip($(id), null));
  }
  durumDongusu(hazir.length > 0);
}

function durumDongusu(acik) {
  clearTimeout(durumZamanlayici);
  durumZamanlayici = null;
  if (acik) durumYenile();
}

async function durumYenile() {
  try {
    const d = await invoke('telefon_durumu');
    if (d) durumGoster(d);
  } catch (e) {
    console.warn('durum okunamadı', e);
  }
  if (cihazListesi.some((c) => c.durum === 'device')) durumZamanlayici = setTimeout(durumYenile, 5000);
}

function durumGoster(d) {
  $('bos').hidden = true; $('kartlar').hidden = false;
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
}

// ------------------------------------------------------------- başlangıç
(async () => {
  try {
    const b = await invoke('bilgi');
    $('surum').textContent = 'Sürüm ' + b.surum;
    $('adbBilgi').textContent = b.adb_yolu ? `ADB ${b.adb_surumu || ''}` : 'ADB bulunamadı: telefon.ps1 Kurulum';
  } catch (e) { $('adbBilgi').textContent = String(e); }

  await listen('cihazlar', (e) => { cihazListesi = e.payload; baglantiGoster(); });
  cihazListesi = await invoke('cihazlar');
  baglantiGoster();
})();
