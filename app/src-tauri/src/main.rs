// Capone: telefonu kameraya çeviren masaüstü uygulaması
// Sürüm derlemesinde arkada konsol penceresi açılmasın
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[tauri::command]
fn surum() -> String {
    format!("Capone {}", env!("CARGO_PKG_VERSION"))
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![surum])
        .run(tauri::generate_context!())
        .expect("uygulama başlatılamadı");
}
