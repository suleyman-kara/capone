# Capone

## Türkçe

Önce [DEVIR.md](DEVIR.md) ve [README.md](README.md) dosyalarını oku. `git status -sb` ile yerel değişiklikleri incele. [PLAN.md](PLAN.md) ilk sekiz aşamanın geçmişidir.

- Kullanıcıyla Türkçe çalış. Adımları ayrı ele al. Her adım sonunda değişenleri, doğrulamayı ve eksikleri bildir. Sonraki adıma geçmeden onay al. Önceki bir yayın veya PR için verilen onay yeni gönderimleri kapsamaz.
- Kod tanımlayıcıları ve commit mesajları Türkçe olsun. Kullanıcıya gösterilen her yeni metni Türkçe ve İngilizce yaz. Arayüzde `app/ui/dil.js`, Rust'ta `metin!("Türkçe", "English")` kullan. README ve bakım belgelerinin iki sürümünü eşleştir.
- Telefonda temizlik, paket kaldırma, ayar değişikliği, veri silme, istatistik sıfırlama veya yeniden başlatma öncesinde açık onay al. Uygulamanın onay pencereleri bu iznin yerine geçmez. Varsayılan olarak cihaz gerektirmeyen testleri kullan.
- Seri numarası, kişisel ağ adresleri, ham ADB çıktısı, kimlik bilgileri, bildirim bağlantıları ve kişisel çekimler açık depoya girmesin. Yalnızca ilgili dosyaları sahnele. `git diff --cached` ile içeriğini denetle.
- Arayüz exe'ye gömülür. UI değişikliklerinden sonra `app/src-tauri` içinde `cargo build` çalıştır. Dağıtım için kökte `.\telefon.ps1 Paketle` kullan. Test komutları ve sürüm adımları devir notlarında.
- Yeni WinGet PR'ının içeriğini göndermeden önce kullanıcıya göster ve onayını bekle. Mevcut başvuruyu kontrol etmeden ikinci bir PR açma.

## English

Read [DEVIR.en.md](DEVIR.en.md) and [README.en.md](README.en.md) first. Check local changes with `git status -sb`. [PLAN.md](PLAN.md) records the original eight stages.

- Communicate in Turkish. Summarize changes, checks and limitations after each step and wait for approval before proceeding. Approval for an earlier release or PR does not cover a new submission.
- Use Turkish identifiers and commit messages. Write new user-facing text in Turkish and English through `app/ui/dil.js` and Rust's `metin!("Türkçe", "English")`. Keep both README and maintenance translations in sync.
- Obtain explicit permission before cleaning the phone, removing packages, changing settings, deleting data, resetting statistics or rebooting. An in-app dialog does not replace this permission. Prefer device-free tests.
- Keep serial numbers, private network addresses, raw ADB output, credentials, notification links and personal footage out of the public repository. Stage only intended files and inspect `git diff --cached`.
- Run `cargo build` in `app/src-tauri` after UI edits because the executable embeds the UI. Use `.\telefon.ps1 Paketle` at the root for distribution. See the handoff for testing and release steps.
- Show the user any new WinGet PR before submission and wait for approval. Check the existing submission before opening another.
