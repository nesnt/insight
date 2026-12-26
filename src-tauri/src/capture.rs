use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use image::{codecs::jpeg::JpegEncoder, imageops::FilterType, DynamicImage, GenericImageView};
use serde::Serialize;
use std::io::Cursor;
use xcap::Monitor;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenCapturePayload {
    pub base64_jpeg: String,
    pub mime_type: String,
    pub width: u32,
    pub height: u32,
    pub perceptual_hash: String,
}

fn compute_average_hash(img: &DynamicImage) -> String {
    let small = img.resize_exact(8, 8, FilterType::Triangle).to_luma8();
    let pixels = small.as_raw();
    let sum: u32 = pixels.iter().map(|&p| p as u32).sum();
    let avg = (sum / 64) as u8;

    let mut hash: u64 = 0;
    for (idx, &p) in pixels.iter().enumerate() {
        if p >= avg {
            hash |= 1u64 << idx;
        }
    }
    format!("{:016x}", hash)
}

#[tauri::command]
pub fn capture_screen_base64() -> Result<ScreenCapturePayload, String> {
    let monitors = Monitor::all().map_err(|e| format!("Gagal membaca daftar monitor: {e}"))?;
    let target = monitors
        .iter()
        .find(|m| m.is_primary())
        .or_else(|| monitors.first())
        .ok_or_else(|| "Tidak ada monitor aktif yang terdeteksi".to_string())?;

    let rgba = target
        .capture_image()
        .map_err(|e| format!("Gagal menangkap layar di memori: {e}"))?;

    let dyn_img = DynamicImage::ImageRgba8(rgba);
    let (orig_w, orig_h) = dyn_img.dimensions();

    let resized = if orig_w > 1024 {
        let new_h = ((orig_h as f64) * (1024.0 / orig_w as f64)).round() as u32;
        dyn_img.resize_exact(1024, new_h.max(1), FilterType::Triangle)
    } else {
        dyn_img
    };

    let perceptual_hash = compute_average_hash(&resized);
    let (width, height) = resized.dimensions();
    let rgb = resized.to_rgb8();

    let mut jpeg_buffer = Cursor::new(Vec::with_capacity(96 * 1024));
    let mut encoder = JpegEncoder::new_with_quality(&mut jpeg_buffer, 55);
    encoder
        .encode_image(&rgb)
        .map_err(|e| format!("Gagal kompresi JPEG di RAM: {e}"))?;

    let base64_jpeg = BASE64.encode(jpeg_buffer.into_inner());

    Ok(ScreenCapturePayload {
        base64_jpeg,
        mime_type: "image/jpeg".to_string(),
        width,
        height,
        perceptual_hash,
    })
}
