'use strict';
// Arayüz dili. Her anahtarın Türkçesi ve İngilizcesi yan yana durur: [tr, en].
// Metin "{ad}" yer tutucuları içerebilir ya da değişkenleri alan bir işlev olabilir
// (İngilizcede tekil/çoğul gibi durumlar için). İngilizcesi eksik anahtarda Türkçe görünür.
//
// HTML'de: data-t="anahtar" (metin), data-t-html="anahtar" (yalnızca bu dosyadaki
// güvenilir metin, <kbd> gibi işaretler için), data-t-title="anahtar" (title ve
// aria-label), data-t-placeholder="anahtar".
const DILLER = ['tr', 'en'];

const _s = (n) => (n === 1 ? '' : 's'); // İngilizce çoğul eki

const M = {
  // ---- genel
  'genel.acik': ['Açık', 'On'],
  'genel.kapali': ['Kapalı', 'Off'],
  'genel.sorar': ['Sorar', 'Asks'],
  'genel.gizle': ['Gizle', 'Hide'],
  'genel.vazgec': ['Vazgeç', 'Cancel'],
  'genel.tamam': ['Tamam', 'OK'],
  'genel.iptal': ['İptal', 'Cancel'],
  'genel.yenile': ['Yenile', 'Refresh'],
  'genel.kopyala': ['Kopyala', 'Copy'],
  'genel.temizle': ['Temizle', 'Clear'],
  'genel.durdur': ['Durdur', 'Stop'],
  'genel.bagliDegil': ['Telefon bağlı değil', 'Phone not connected'],

  // ---- süre birimleri
  'sure.gun': ['{n} gün', (d) => `${d.n} day${_s(d.n)}`],
  'sure.sa': ['{n} sa', '{n} h'],
  'sure.dk': ['{n} dk', '{n} min'],
  'sure.sn': ['{n} sn', '{n} s'],

  // ---- sekmeler
  'dil.degistir': ['Dil: Türkçe · Switch to English', 'Language: English · Türkçeye geç'],
  'sekme.canli': ['Canlı', 'Live'],
  'sekme.kayitlar': ['Kayıtlar', 'Recordings'],
  'sekme.bakim': ['Bakım', 'Maintenance'],
  'sekme.konsol': ['Konsol', 'Console'],

  // ---- üst şerit
  'bilgi.surum': ['Sürüm {s}', 'Version {s}'],
  'bilgi.adbYok': ['ADB bulunamadı', 'ADB not found'],
  'bilgi.scrcpyYok': [' · scrcpy bulunamadı', ' · scrcpy not found'],
  'baglanti.bekleniyor': ['Bekleniyor', 'Waiting'],
  'baglanti.ileBagli': ['{yol} ile bağlı', 'Connected via {yol}'],
  'baglanti.izin': ['İzin bekleniyor', 'Waiting for permission'],
  'baglanti.baglaniyor': ['Bağlanıyor ({durum})', 'Connecting ({durum})'],
  'chip.pil': ['Pil %{s}', 'Battery {s}%'],
  'chip.sarjda': [' · şarjda', ' · charging'],
  'chip.bos': ['{alan} boş', '{alan} free'],
  'chip.video': [' · ≈ {sure} video', ' · ≈ {sure} video'],
  'chip.kayit': ['Kayıt {sure}', 'Rec {sure}'],
  'kayit.ipucu': ['Telefon video kaydediyor', 'The phone is recording video'],
  'kayit.ipucuParca': ['Telefon video kaydediyor ({n} dosyaya bölündü)', 'The phone is recording video (split into {n} files)'],

  // ---- uyarı bandı
  'bant.isi2': ['Telefon çok ısındı: {t} °C.', 'Phone is overheating: {t} °C.'],
  'bant.isi2Metin': ['Kılıfı çıkar, telefonu güneşten uzak ve havadar bir yere al; düzelmezse kaydı durdur.',
    'Take off the case and move the phone out of the sun to somewhere with airflow. If it doesn\'t cool down, stop recording.'],
  'bant.yer2': ['Kayıt yeri bitmek üzere: ≈ {sure}.', 'Almost out of recording space: ≈ {sure} left.'],
  'bant.yer2Metin': ['Kayıtları PC\'ye aktarıp telefondan sil.', 'Copy the recordings to the PC and delete them from the phone.'],
  'bant.isi1': ['Telefon ısınıyor: {t} °C.', 'Phone is warming up: {t} °C.'],
  'bant.isi1Metin': ['43 °C\'yi geçerse alarm verilecek.', 'You\'ll get an alarm above 43 °C.'],
  'bant.yer1': ['Kayıt yeri azaldı: ≈ {sure}.', 'Recording space is running low: ≈ {sure} left.'],

  // ---- canlı: boş ekran
  'bos.baslik': ['Telefon bekleniyor', 'Waiting for the phone'],
  'bos.metin': ['Telefonu USB kablosuyla bağla. USB hata ayıklama açık olmalı.', 'Connect the phone with a USB cable. USB debugging must be on.'],
  'bos.izinBaslik': ['Telefonda izin ver', 'Allow access on the phone'],
  'bos.izinMetin': ['Telefonun ekranında "USB hata ayıklamaya izin verilsin mi?" sorusuna "Her zaman izin ver" kutusunu işaretleyip onay ver.',
    'On the phone, tick "Always allow from this computer" in the "Allow USB debugging?" prompt, then tap Allow.'],

  // ---- canlı: görüntü
  'rozet.canli': ['CANLI', 'LIVE'],
  'rozet.kayit': ['KAYIT', 'REC'],
  'goruntu.baslik': ['Capone · Görüntü', 'Capone · Screen'],
  'goruntu.ayir': ['Ayrı pencerede aç', 'Open in a separate window'],
  'goruntu.geri': ['Ana pencereye geri getir', 'Back to the main window'],
  'goruntu.ustteAcik': ['Her zaman üstte: açık', 'Always on top: on'],
  'goruntu.ustteKapali': ['Her zaman üstte: kapalı', 'Always on top: off'],
  'ortu.kapali': ['Canlı görüntü kapalı', 'Live view is off'],
  'ortu.baslat': ['Canlı görüntüyü başlat', 'Start live view'],
  'ortu.webcodecs': ['Bu sistemde WebCodecs yok, görüntü çözülemiyor.', 'WebCodecs isn\'t available on this system, so the video can\'t be decoded.'],
  'ortu.baglaniyor': ['Bağlanıyor…', 'Connecting…'],
  'ortu.baslatilamadi': ['Başlatılamadı: {hata}', 'Couldn\'t start: {hata}'],
  'ortu.tekrar': ['Tekrar deneniyor…', 'Retrying…'],
  'ortu.koptu': ['Bağlantı koptu ({sebep}), yeniden bağlanıyor…', 'Connection lost ({sebep}), reconnecting…'],
  'ortu.ayrik': ['Görüntü ayrı pencerede', 'The screen is in a separate window'],
  'ortu.geriGetir': ['Geri getir', 'Bring back'],

  // ---- canlı: panel
  'canli.yayin': ['Yayın', 'Stream'],
  'canli.baslat': ['Başlat', 'Start'],
  'canli.kalite': ['Kalite', 'Quality'],
  'canli.normal': ['Normal · 30 fps', 'Normal · 30 fps'],
  'canli.dusuk': ['Pil dostu · 15 fps', 'Battery saver · 15 fps'],
  'canli.ekranKapat': ['Yayında telefon ekranını kapat', 'Turn off the phone screen while streaming'],
  'canli.otoBaslat': ['Telefon takılınca otomatik başlat', 'Start automatically when the phone connects'],
  'canli.kamera': ['Kamera', 'Camera'],
  'canli.foto': ['Fotoğraf modu', 'Photo mode'],
  'canli.video': ['Video modu', 'Video mode'],
  'canli.deklansor': ['Çek / Kaydı başlat-durdur', 'Shoot / start-stop recording'],
  'canli.geri': ['◀ Geri', '◀ Back'],
  'canli.anaEkran': ['● Ana ekran', '● Home'],
  'canli.uyandir': ['☀ Uyandır', '☀ Wake'],
  'canli.ipucu': ['Görüntüye tıklamak telefona dokunmak demek. Kısayollar: <kbd>Space</kbd> çek, <kbd>Esc</kbd> geri.',
    'Clicking the screen taps the phone. Shortcuts: <kbd>Space</kbd> shoot, <kbd>Esc</kbd> back.'],
  'canli.baglanti': ['Bağlantı', 'Connection'],

  // ---- Wi-Fi
  'wifi.gec': ['Wi-Fi\'ye geç', 'Switch to Wi-Fi'],
  'wifi.kapat': ['Wi-Fi\'yi kapat', 'Turn off Wi-Fi'],
  'wifi.ayar': ['Telefonun Wi-Fi ayarlarını aç', 'Open the phone\'s Wi-Fi settings'],
  'wifi.ipucu': ['Telefon USB\'deyken "Wi-Fi\'ye geç"e bas; "hazır" yazınca kabloyu çıkarabilirsin. Telefon ile bilgisayar aynı ağda olmalı. Wi-Fi pil harcar, işin bitince kapat.',
    'With the phone on USB, press "Switch to Wi-Fi". Once it says ready, you can unplug the cable. The phone and the PC must be on the same network. Wi-Fi drains the battery, so turn it off when you\'re done.'],
  'wifi.durumIkisi': ['USB + Wi-Fi ({seri}) · kablo çıkarılabilir', 'USB + Wi-Fi ({seri}) · you can unplug the cable'],
  'wifi.durumWifi': ['Wi-Fi ile bağlı ({seri})', 'Connected via Wi-Fi ({seri})'],
  'wifi.durumUsb': ['USB ile bağlı', 'Connected via USB'],
  'wifi.baglan': ['Wi-Fi ile bağlan', 'Connect via Wi-Fi'],
  'wifi.baglanAdres': ['Wi-Fi ile bağlan ({adres})', 'Connect via Wi-Fi ({adres})'],
  'wifi.hazirlaniyor': ['Wi-Fi hazırlanıyor… (adb bir an kopup geri gelebilir)', 'Setting up Wi-Fi… (adb may drop out for a moment)'],
  'wifi.kapatiliyor': ['Wi-Fi kapatılıyor…', 'Turning off Wi-Fi…'],

  // ---- günlük
  'log.bos': ['Henüz bir şey olmadı.', 'Nothing has happened yet.'],
  'log.yayinBasladi': ['Canlı görüntü başladı', 'Live view started'],
  'log.yayinDurdu': ['Canlı görüntü durdu', 'Live view stopped'],
  'log.ayriAcildi': ['Görüntü ayrı pencerede açıldı', 'Screen opened in a separate window'],
  'log.geriDondu': ['Görüntü ana pencereye döndü', 'Screen moved back to the main window'],
  'log.ekranAcildi': ['Telefon ekranı açıldı', 'Phone screen turned on'],
  'log.ekranKapandi': ['Telefon ekranı kapatıldı', 'Phone screen turned off'],
  'log.kameraVideo': ['Kamera video modunda açıldı', 'Camera opened in video mode'],
  'log.kameraFoto': ['Kamera fotoğraf modunda açıldı', 'Camera opened in photo mode'],
  'log.aktarim': ['Aktarım', 'Transfer'],
  'log.aktarimIptal': ['Aktarım iptal edildi', 'Transfer cancelled'],
  'log.aktarimBitti': ['Aktarım bitti: {n} dosya kopyalandı', (d) => `Transfer done: ${d.n} file${_s(d.n)} copied`],
  'log.aktarimSilinen': [', {n} telefondan silindi', ', {n} deleted from the phone'],
  'log.kayitSil': ['Kayıt silme', 'Deleting recordings'],
  'log.kayitSilindi': ['{n} kayıt telefondan silindi', (d) => `${d.n} recording${_s(d.n)} deleted from the phone`],
  'log.wifiGecis': ['Wi-Fi\'ye geçiş', 'Switch to Wi-Fi'],
  'log.wifiGecildi': ['Wi-Fi\'ye geçildi ({adres})', 'Switched to Wi-Fi ({adres})'],
  'log.wifiAgYok': ['Wi-Fi: telefon bir ağa bağlı değil', 'Wi-Fi: the phone isn\'t on a network'],
  'log.wifiBaglandi': ['Wi-Fi ile bağlanıldı ({adres})', 'Connected via Wi-Fi ({adres})'],
  'log.wifiKapandi': ['Wi-Fi kapatıldı, USB\'ye dönüldü', 'Wi-Fi turned off, back on USB'],
  'log.wifiAyar': ['Telefonun Wi-Fi ayarları açıldı', 'Opened the phone\'s Wi-Fi settings'],
  'log.paketKaldir': ['Paket kaldırma', 'Removing packages'],
  'log.paketGeri': ['Paket geri yükleme', 'Restoring packages'],
  'log.paketSonuc': [': {n} başarılı', ': {n} succeeded'],
  'log.paketDevreDisi': [', {n} devre dışı', ', {n} disabled'],
  'log.paketHata': [', {n} hata', (d) => `, ${d.n} error${_s(d.n)}`],
  'log.kameraAyar': ['Kamera ayarları uygulandı', 'Camera settings applied'],
  'log.varsayilan': ['Ayarlar varsayılana döndü', 'Settings restored to defaults'],
  'log.anaEkran': ['Ana ekran sıfırlandı', 'Home screen reset'],
  'log.pilSifir': ['Pil istatistikleri sıfırlandı', 'Battery stats reset'],
  'log.yenidenBaslat': ['Telefon yeniden başlatılıyor', 'Phone is restarting'],
  'log.kayitBasladi': ['Telefon video kaydetmeye başladı', 'The phone started recording video'],
  'log.kayitDurdu': ['Video kaydı durdu', 'Video recording stopped'],
  'log.konsol': ['Konsol: {komut} ({sonuc})', 'Console: {komut} ({sonuc})'],

  // ---- kayıtlar
  'kayit.bos1': ['Kayıtlar telefon bağlanınca listelenir. PC\'deki kayıtlar her zaman ', 'Recordings are listed once the phone connects. Copies on the PC are always in the '],
  'kayit.bos2': ['kayıt klasöründe', 'recordings folder'],
  'kayit.bos3': ['.', '.'],
  'kayit.telefonda': ['Telefonda', 'On the phone'],
  'kayit.aktarilmamis': ['Aktarılmamış', 'Not copied yet'],
  'kayit.pcBos': ['PC\'de boş alan', 'Free on the PC'],
  'kayit.nDosya': ['{n} dosya', (d) => `${d.n} file${_s(d.n)}`],
  'kayit.ozetAlt': ['{boyut} · {v} video, {f} fotoğraf', (d) => `${d.boyut} · ${d.v} video${_s(d.v)}, ${d.f} photo${_s(d.f)}`],
  'kayit.hepsiPcde': ['Hepsi PC\'de ✓', 'All on the PC ✓'],
  'kayit.aktarYeni': ['Yenileri PC\'ye aktar', 'Copy new files to PC'],
  'kayit.aktarSecili': ['Seçilenleri aktar ({n})', 'Copy selected ({n})'],
  'kayit.seciliPcde': ['Seçilenler zaten PC\'de', 'Selected files are already on the PC'],
  'kayit.aktarSil': ['Aktardıktan sonra telefondan sil', 'Delete from the phone after copying'],
  'kayit.klasorAc': ['Klasörü aç', 'Open folder'],
  'kayit.sil': ['Seçilenleri telefondan sil', 'Delete selected from phone'],
  'kayit.silN': ['Seçilenleri telefondan sil ({n})', 'Delete selected from phone ({n})'],
  'kayit.tumunuSec': ['Tümünü seç', 'Select all'],
  'kayit.dosya': ['Dosya', 'File'],
  'kayit.boyut': ['Boyut', 'Size'],
  'kayit.tarih': ['Tarih', 'Time'],
  'kayit.durum': ['Durum', 'Status'],
  'kayit.yok': ['Telefonda kayıt yok.', 'No recordings on the phone.'],
  'kayit.video': ['VİDEO', 'VIDEO'],
  'kayit.foto': ['FOTO', 'PHOTO'],
  'kayit.pcde': ['✓ PC\'de', '✓ On PC'],
  'kayit.yalnizTel': ['Yalnız telefonda', 'Phone only'],
  'kayit.goster': ['Göster', 'Show'],
  'kayit.aktarSilBaslik': ['Aktarıp telefondan silinsin mi?', 'Copy, then delete from the phone?'],
  'kayit.aktarSilMetin': ['{n} dosya ({boyut}) PC\'ye kopyalanacak.\nArdından PC\'deki kopyasının boyutu doğrulanan {tum} dosyaya kadar telefondan kalıcı olarak silinecek.\nKopyalanamayan ya da doğrulanamayan dosyalar telefonda kalır.',
    (d) => `${d.n} file${_s(d.n)} (${d.boyut}) will be copied to the PC.\nThen up to ${d.tum} file${_s(d.tum)} whose PC copy passes the size check will be permanently deleted from the phone.\nFiles that fail to copy or verify stay on the phone.`],
  'kayit.aktarSilTamam': ['Aktar ve sil', 'Copy and delete'],
  'kayit.hazirlaniyor': ['Hazırlanıyor…', 'Preparing…'],
  'kayit.kopyalandi': ['{n} dosya kopyalandı ({boyut}, {sure})', (d) => `${d.n} file${_s(d.n)} copied (${d.boyut}, ${d.sure})`],
  'kayit.yeniYok': ['Kopyalanacak yeni dosya yoktu', 'There were no new files to copy'],
  'kayit.silindi': ['{n} dosya telefondan silindi', (d) => `${d.n} file${_s(d.n)} deleted from the phone`],
  'kayit.iptalEdildi': ['Aktarım iptal edildi, yarım kalan dosya silindi', 'Transfer cancelled; the partial file was removed'],
  'kayit.iptalEdiliyor': ['İptal ediliyor…', 'Cancelling…'],
  'kayit.hiz': ['{hiz} MB/sn · {kalan} kaldı', '{hiz} MB/s · {kalan} left'],
  'kayit.silBaslik': ['Telefondan silinsin mi?', 'Delete from the phone?'],
  'kayit.silMetin': ['{n} dosya ({boyut}) telefondan kalıcı olarak silinecek. Bu geri alınamaz.\n\nSilmeden hemen önce her dosyanın PC\'deki kopyası boyutuyla yeniden doğrulanır; doğrulanamayan dosyaya dokunulmaz.',
    (d) => `${d.n} file${_s(d.n)} (${d.boyut}) will be permanently deleted from the phone. This can't be undone.\n\nRight before deleting, each file's PC copy is checked again by size. Files that fail the check are left alone.`],
  'kayit.silTamam': ['Telefondan sil', 'Delete from phone'],

  // ---- bakım: kartlar
  'bakim.bosMetin': ['Durum bilgileri telefon bağlanınca görünür.', 'Status appears once the phone connects.'],
  'bakim.batarya': ['Batarya', 'Battery'],
  'bakim.durum': ['Durum', 'Status'],
  'bakim.koruma': ['%85 koruma', '85% limit'],
  'bakim.sicaklik': ['Sıcaklık', 'Temperature'],
  'bakim.sarjOluyor': ['Şarj oluyor', 'Charging'],
  'bakim.pilden': ['Pilden', 'On battery'],
  'bakim.telefon': ['Telefon', 'Phone'],
  'bakim.model': ['Model', 'Model'],
  'bakim.android': ['Android', 'Android'],
  'bakim.seri': ['Seri no', 'Serial'],
  'bakim.baglanti': ['Bağlantı', 'Connection'],
  'bakim.ekran': ['Ekran', 'Screen'],
  'bakim.bosAlan': ['Boş alan', 'Free space'],
  'bakim.videoYer': ['Video için yer', 'Room for video'],
  'bakim.videoYerIpucu': ['Son videonun boyutuna göre tahmin', 'Estimated from the size of the last video'],
  'bakim.ag': ['Ağ', 'Network'],
  'bakim.ucak': ['Uçak modu', 'Airplane mode'],
  'bakim.wifi': ['Wi-Fi', 'Wi-Fi'],
  'bakim.ip': ['IP adresi', 'IP address'],
  'bakim.son12': ['Son 12 saat', 'Last 12 hours'],
  'bakim.olcum': ['Capone açıkken dakikada bir ölçülür', 'Measured once a minute while Capone is open'],
  'bakim.olcumYok': ['Henüz ölçüm yok', 'No readings yet'],

  // ---- bakım: temizlik
  'bakim.temizlik': ['Temizlik', 'Cleanup'],
  'bakim.temizlikUyari': ['Paket temizliği ve geri yükleme yalnızca Samsung Galaxy A42 (SM-A426B) için açık. Bu liste Google Play Store’u da içerir.',
    'Package cleanup and restoration are only available on Samsung Galaxy A42 (SM-A426B). The list includes the Google Play Store.'],
  'bakim.hepsiGeri': ['Hepsini geri yükle', 'Restore all'],
  'bakim.hepsiKaldir': ['Hepsini kaldır', 'Remove all'],
  'bakim.temizlikIpucu': ['Paketler yalnızca bu kullanıcı için kaldırılır, telefondan silinmez; istediğin an geri yüklenebilir. Fabrika ayarlarına sıfırlama hepsini geri getirir.',
    'Packages are only removed for this user, not deleted from the phone, and you can restore them at any time. A factory reset brings them all back.'],
  'bakim.tOzet': ['{k} kaldırıldı', '{k} removed'],
  'bakim.tOzetDevreDisi': [' · {n} devre dışı', ' · {n} disabled'],
  'bakim.tOzetYuklu': [' · {n} yüklü', ' · {n} installed'],
  'bakim.tOzetYok': [' · {n} bu telefonda yok', ' · {n} not on this phone'],
  'bakim.grupTemiz': ['{k} / {n} temiz', '{k} / {n} clean'],
  'bakim.grupYok': ['bu telefonda yok', 'not on this phone'],
  'bakim.grupKaldir': ['Grubu kaldır', 'Remove group'],
  'bakim.grupGeri': ['Grubu geri yükle', 'Restore group'],
  'bakim.kaldir': ['Kaldır', 'Remove'],
  'bakim.geriYukle': ['Geri yükle', 'Restore'],
  'paket.kaldirildi': ['Kaldırıldı', 'Removed'],
  'paket.devre_disi': ['Devre dışı', 'Disabled'],
  'paket.yuklu': ['Yüklü', 'Installed'],
  'paket.yok': ['Bu telefonda yok', 'Not on this phone'],
  'paket.grupNe': ['"{grup}" grubundaki {n} paket', (d) => `${d.n} package${_s(d.n)} in "${d.grup}"`],
  'paket.ne': ['{n} paket', (d) => `${d.n} package${_s(d.n)}`],
  'paket.kaldirBaslik': ['Paketler kaldırılsın mı?', 'Remove packages?'],
  'paket.geriBaslik': ['Paketler geri yüklensin mi?', 'Restore packages?'],
  'paket.kaldirMetin': ['{ne} bu kullanıcı için kaldırılacak. İstediğin an geri yükleyebilirsin.', '{ne} will be removed for this user. You can restore them at any time.'],
  'paket.geriMetin': ['{ne} geri yüklenecek. Telefon internete çıkarsa bunlar yeniden güncelleme ve bildirim gönderebilir.',
    '{ne} will be restored. If the phone goes online, they may start pulling updates and sending notifications again.'],
  'paket.kaldiriliyor': ['Kaldırılıyor…', 'Removing…'],
  'paket.geriYukleniyor': ['Geri yükleniyor…', 'Restoring…'],
  'paket.sonucKaldir': ['{b} / {n} paket kaldırıldı', '{b} / {n} packages removed'],
  'paket.sonucGeri': ['{b} / {n} paket geri yüklendi', '{b} / {n} packages restored'],
  'paket.devreDisiNot': ['{n} paket korumalı olduğu için kaldırılamadı, devre dışı bırakıldı (çalışmaz): {liste}',
    (d) => `${d.n} protected package${_s(d.n)} couldn't be removed, so ${d.n === 1 ? 'it was' : 'they were'} disabled instead (won't run): ${d.liste}`],

  // ---- bakım: ayarlar
  'bakim.pilAyar': ['Pil ayarları', 'Power settings'],
  'bakim.ayar': ['Ayar', 'Setting'],
  'bakim.suAn': ['Şu an', 'Now'],
  'bakim.kameraSut': ['Kamera', 'Camera'],
  'bakim.varsayilan': ['Varsayılan', 'Default'],
  'bakim.aOzet': ['{u} / {n} kamera ayarında', '{u} / {n} set for camera use'],
  'bakim.kameraUygula': ['Kamera ayarlarını uygula', 'Apply camera settings'],
  'bakim.varsayilanaDon': ['Varsayılana dön', 'Restore defaults'],
  'bakim.anaEkran': ['Ana ekranı sıfırla', 'Reset home screen'],
  'bakim.yenidenBaslat': ['Telefonu yeniden başlat', 'Restart phone'],
  'ayar.bluetooth': ['Bluetooth', 'Bluetooth'],
  'ayar.karanlik': ['Karanlık mod', 'Dark mode'],
  'ayar.kameraKonum': ['Kameranın konum izni', 'Camera location access'],
  'ayar.kameraBaslik': ['Kamera ayarları uygulansın mı?', 'Apply camera settings?'],
  'ayar.kameraMetin': ['Uçak modu açılır; Wi-Fi, Bluetooth, mobil veri ve konum kapanır; karanlık mod açılır, animasyonlar hızlanır, titreşim kapanır, otomatik saat kapanır ve kameranın konum izni alınır.\n\nWi-Fi ile bağlıysan bağlantı kopar.',
    'Airplane mode turns on; Wi-Fi, Bluetooth, mobile data and location turn off; dark mode turns on, animations speed up, vibration and automatic time turn off, and the camera loses location access.\n\nIf you\'re connected over Wi-Fi, the connection will drop.'],
  'ayar.uygula': ['Uygula', 'Apply'],
  'ayar.kameraTamam': ['Kamera ayarları uygulandı. Saati telefonda bir kez kontrol et (otomatik saat kapalı).', 'Camera settings applied. Check the clock on the phone once (automatic time is off).'],
  'ayar.varsayilanBaslik': ['Ayarlar varsayılana dönsün mü?', 'Restore default settings?'],
  'ayar.varsayilanMetin': ['Uçak modu kapanır; Wi-Fi ve Bluetooth açılır, animasyonlar ve titreşim eski haline döner.\n\nTelefon kayıtlı bir Wi-Fi ağına ya da SIM ile mobil veriye bağlanabilir, yani internete çıkabilir.',
    'Airplane mode turns off; Wi-Fi and Bluetooth turn on, and animations and vibration go back to normal.\n\nThe phone may join a saved Wi-Fi network or use mobile data on its SIM, so it can go online.'],
  'ayar.varsayilanTamam': ['Ayarlar varsayılana döndü.', 'Settings restored to defaults.'],
  'ayar.anaEkranBaslik': ['Ana ekran sıfırlansın mı?', 'Reset the home screen?'],
  'ayar.anaEkranMetin': ['Boş kalan uygulama simgeleri (TikTok, Lazada…) temizlenir. Ana ekrandaki simge düzeni ve klasörler de varsayılana döner.',
    'Leftover empty app icons (TikTok, Lazada…) are cleared. The home screen layout and folders also go back to default.'],
  'ayar.sifirla': ['Sıfırla', 'Reset'],
  'ayar.anaEkranTamam': ['Ana ekran sıfırlandı.', 'Home screen reset.'],
  'ayar.yenidenBaslik': ['Telefon yeniden başlatılsın mı?', 'Restart the phone?'],
  'ayar.yenidenMetin': ['Canlı görüntü durur. Telefon açılınca Capone onu kendiliğinden yeniden bulur (Wi-Fi bağlantısı için bir kez USB gerekir).',
    'Live view will stop. Capone finds the phone again on its own once it boots (reconnecting over Wi-Fi needs USB once).'],
  'ayar.yenidenTamam': ['Yeniden başlat', 'Restart'],
  'ayar.yenidenBasliyor': ['Telefon yeniden başlatılıyor…', 'Phone is restarting…'],

  // ---- bakım: pil
  'bakim.pil': ['Pil', 'Battery'],
  'bakim.raporYenile': ['Raporu yenile', 'Refresh report'],
  'bakim.pilSaglik': ['pil sağlığı', 'battery health'],
  'bakim.pilSaglikSamsung': ['pil sağlığı (Samsung tahmini)', 'battery health (Samsung estimate)'],
  'bakim.sarjSeviye': ['şarj seviyesi', 'charge level'],
  'bakim.voltaj': ['Voltaj', 'Voltage'],
  'bakim.tasarimKap': ['Tasarım kapasitesi', 'Design capacity'],
  'bakim.ogrenilen': ['Öğrenilen kapasite', 'Learned capacity'],
  'bakim.sonSifir': ['Son sıfırlamadan beri', 'Since the last reset'],
  'bakim.pilde': ['Pilde geçen süre', 'Time on battery'],
  'bakim.ekranKapali': ['Ekran kapalı', 'Screen off'],
  'bakim.harcanan': ['Harcanan', 'Used'],
  'bakim.harcananDetay': [' (ekran kapalı {k}, açık {a})', ' (screen off {k}, on {a})'],
  'bakim.enCok': ['En çok harcayanlar', 'Top consumers'],
  'bakim.veriYok': ['Henüz veri yok. Telefon hep şarjdaysa istatistik birikmez.', 'No data yet. Stats don\'t build up while the phone is always charging.'],
  'bakim.pilTest': ['Pil testini başlat', 'Start battery test'],
  'bakim.pilTestIpucu': ['Pil testi istatistikleri sıfırlar. Sonra kabloyu çıkar, telefonu bir gece kendi haline bırak, tekrar bağlayıp raporu yenile.',
    'The battery test resets the stats. Then unplug the cable, leave the phone alone overnight, reconnect it and refresh the report.'],
  'saglik.iyi': ['İyi', 'Good'],
  'saglik.asiri_isinmis': ['Aşırı ısınmış', 'Overheated'],
  'saglik.olu': ['Ölü', 'Dead'],
  'saglik.asiri_voltaj': ['Aşırı voltaj', 'Over voltage'],
  'saglik.ariza': ['Arıza', 'Failure'],
  'saglik.soguk': ['Soğuk', 'Cold'],
  'saglik.bilinmiyor': ['Bilinmiyor', 'Unknown'],
  // sistem UID'leri (Rust yalnızca numarayı gönderir)
  'uid.0': ['Çekirdek (root)', 'Kernel (root)'],
  'uid.1000': ['Android sistemi', 'Android system'],
  'uid.1001': ['Telefon / radyo', 'Phone / radio'],
  'uid.1002': ['Bluetooth', 'Bluetooth'],
  'uid.1003': ['Grafik', 'Graphics'],
  'uid.1013': ['Medya sunucusu', 'Media server'],
  'uid.1036': ['Günlük (log)', 'Logging'],
  'uid.1041': ['Ses sunucusu', 'Audio server'],
  'uid.1046': ['Medya codec', 'Media codec'],
  'uid.1047': ['Kamera sunucusu', 'Camera server'],
  'uid.1066': ['Durum kaydı (statsd)', 'Stats (statsd)'],
  'uid.2000': ['adb shell', 'adb shell'],
  'bakim.raporOkunuyor': ['Rapor okunuyor…', 'Reading the report…'],
  'pil.testBaslik': ['Pil testi başlasın mı?', 'Start the battery test?'],
  'pil.testMetin': ['Pil istatistikleri sıfırlanır, şimdiye kadarki tüketim kaydı silinir.\n\nSonra kabloyu çıkar, telefonu kilitle ve bir gece kendi haline bırak. Ertesi gün bağlayıp "Raporu yenile"ye bas.',
    'Battery stats are reset and the usage history so far is cleared.\n\nThen unplug the cable, lock the phone and leave it alone overnight. The next day, reconnect it and press "Refresh report".'],
  'pil.testTamam': ['Sıfırla ve başlat', 'Reset and start'],
  'pil.testBasladi': ['Pil istatistikleri sıfırlandı. Şimdi kabloyu çıkarabilirsin.', 'Battery stats reset. You can unplug the cable now.'],

  // ---- konsol
  'konsol.not': ['Telefonda adb shell komutu çalıştırır. Yukarıdaki hazır komutları deneyebilir ya da aşağıya kendin yazabilirsin.\n↑ / ↓ ile önceki komutlar gelir. Sürekli akan komutları (logcat, top) Durdur ile kesebilirsin.\n',
    'Runs adb shell commands on the phone. Try the presets above or type your own below.\n↑ / ↓ bring back earlier commands. Stop ends commands that keep streaming (logcat, top).\n'],
  'konsol.ornek': ['ör. dumpsys battery', 'e.g. dumpsys battery'],
  'konsol.calistir': ['Çalıştır', 'Run'],
  'konsol.calisiyor': ['Çalışıyor…', 'Running…'],
  'konsol.durduruldu': ['durduruldu · {sure}', 'stopped · {sure}'],
  'konsol.sinir': ['çıktı 2 MB\'ı aştı, durduruldu · {sure}', 'output passed 2 MB, stopped · {sure}'],
  'konsol.kod': ['çıkış kodu {kod} · {sure}', 'exit code {kod} · {sure}'],
  'konsol.kopyalandi': ['Çıktı panoya kopyalandı', 'Output copied to the clipboard'],
  'konsol.gunluk': ['Günlük', 'Log'],
  'konsol.tehlikeBaslik': ['Bu komut telefonu değiştirebilir', 'This command may change the phone'],
  'konsol.tehlikeMetin': ['$ {komut}\n\nSilme, kaldırma, ayar değiştirme ya da yeniden başlatma içeriyor. Yine de çalıştırılsın mı?',
    '$ {komut}\n\nIt deletes, uninstalls, changes settings or restarts something. Run it anyway?'],
  'hazir.batarya': ['Batarya', 'Battery'],
  'hazir.sicaklik': ['Sıcaklıklar', 'Temperatures'],
  'hazir.depolama': ['Depolama', 'Storage'],
  'hazir.sonKayit': ['Son kayıtlar', 'Latest recordings'],
  'hazir.onPlan': ['Ön plandaki uygulama', 'Foreground app'],
  'hazir.cpu': ['En çok CPU', 'Top CPU'],
  'hazir.bellek': ['Bellek', 'Memory'],
  'hazir.cokme': ['Çökmeler', 'Crashes'],
  'hazir.canliLog': ['Canlı log', 'Live log'],
  'hazir.surum': ['Sürüm', 'Build'],
};

// İlk açılışta seçilmiş bir dil yoksa Windows/WebView diline bakılır: Türkçe değilse İngilizce.
const DIL_ANAHTAR = 'capone.dil';
function ilkDil() {
  try { const k = JSON.parse(localStorage.getItem(DIL_ANAHTAR)); if (DILLER.includes(k)) return k; } catch { /* kayıt yok */ }
  return (navigator.language || '').toLowerCase().startsWith('tr') ? 'tr' : 'en';
}
let DIL = ilkDil();
const dilDinleyiciler = [];

function t(anahtar, d = {}) {
  const ikili = M[anahtar];
  if (!ikili) { console.warn('dil: anahtar yok', anahtar); return anahtar; }
  const m = ikili[DILLER.indexOf(DIL)] ?? ikili[0];
  if (typeof m === 'function') return m(d);
  return m.replace(/\{(\w+)\}/g, (_, a) => (d[a] ?? ''));
}

// Sayı, tarih ve saat biçimleri dile göre.
const yerel = () => (DIL === 'tr' ? 'tr-TR' : 'en-GB');
const sayi = (n, secenek) => Number(n).toLocaleString(yerel(), secenek);
const ondalik = (n, basamak = 1) => sayi(n, { minimumFractionDigits: basamak, maximumFractionDigits: basamak });
const saat = (z, saniyeli = true) => new Date(z).toLocaleTimeString(yerel(), saniyeli ? undefined : { hour: '2-digit', minute: '2-digit' });
const gunYaz = (z) => new Date(z).toLocaleDateString(yerel(), { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });

// paketler.json gibi verilerde İngilizce alan (ad_en, aciklama_en) varsa onu seçer.
const yerelAlan = (o, alan) => (DIL === 'en' && o[alan + '_en']) || o[alan];

// Sayfadaki data-t* öznitelikli öğeleri geçerli dile çevirir.
function dilUygula(kok = document) {
  document.documentElement.lang = DIL;
  kok.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); });
  kok.querySelectorAll('[data-t-html]').forEach((e) => { e.innerHTML = t(e.dataset.tHtml); });
  kok.querySelectorAll('[data-t-title]').forEach((e) => {
    e.title = t(e.dataset.tTitle);
    if (e.hasAttribute('aria-label')) e.setAttribute('aria-label', e.title);
  });
  const dd = kok.getElementById?.('dilDegis');
  if (dd) dd.textContent = DIL.toUpperCase();
  kok.querySelectorAll('[data-t-placeholder]').forEach((e) => { e.placeholder = t(e.dataset.tPlaceholder); });
}

// Dil değişince JS'in kendi yazdığı metinleri yeniden çizmesi için.
const dilDinle = (fn) => dilDinleyiciler.push(fn);

// kaydet: false, başka pencere seçimi zaten kaydetmişse (storage olayı)
function dilSec(yeni, kaydet = true) {
  if (!DILLER.includes(yeni)) yeni = 'tr';
  if (kaydet) localStorage.setItem(DIL_ANAHTAR, JSON.stringify(yeni));
  if (yeni === DIL && kaydet) { dilUygula(); return; }
  DIL = yeni;
  dilUygula();
  for (const fn of dilDinleyiciler) { try { fn(DIL); } catch (e) { console.warn('dil dinleyici', e); } }
}

// Ana pencere ile ayrı görüntü penceresi aynı seçimi paylaşır.
window.addEventListener('storage', (e) => {
  if (e.key !== DIL_ANAHTAR) return;
  try { const k = JSON.parse(e.newValue); if (k !== DIL) dilSec(k, false); } catch { /* bozuk kayıt */ }
});
