# Panduan Setup Google Spreadsheet & Apps Script

Dokumen ini ditujukan bagi pengelola sistem (tidak ditampilkan kepada pengguna akhir aplikasi).

## 1. Siapkan Google Spreadsheet

1. Buat atau buka Google Spreadsheet untuk pendataan ekspansi klinik WM Center.
2. Dari dalam Spreadsheet tersebut, buka menu **Extensions -> Apps Script** (wajib dibuka dari dalam Spreadsheet, bukan membuat project Apps Script terpisah).
3. Hapus seluruh isi default pada `Code.gs`, lalu salin seluruh isi file `apps-script/Code.gs` ke dalamnya dan klik **Save**.
4. Pastikan akun pemilik Apps Script memiliki akses ke folder Google Drive tujuan upload.
5. Pada toolbar editor Apps Script, pilih fungsi **`setupSpreadsheet`** (atau `doGet`), lalu klik **Run** dan izinkan akses Google Sheets dan Google Drive saat diminta. Sistem akan langsung membuat 5 sheet berikut lengkap dengan header (dan otomatis menambahkan email Anda sebagai `approver` awal jika sheet `users` masih kosong):
   - `users` (`email`, `name`, `role`, `active`)
   - `categories` (`id`, `name`, `createdAt`)
   - `projects` (`id`, `name`, `comparisonSheetUrl`, `createdAt`, `createdBy`, `archivedAt`, `archivedBy`)
   - `vendors` (`id`, `name`, `categoryId`, `pic`, `description`, `chatContact`, `createdAt`, `createdBy`)
   - `quotes` (`id`, `projectId`, `vendorId`, `categoryId`, `amount`, `status`, `notes`, `originalQuoteUrl`, `approvedAt`, `approvedBy`, `archivedAt`, `archivedBy`, `createdAt`, `createdBy`, `vendorArchivedAt`, `vendorArchivedBy`)

Semua pengguna terdaftar dapat mengarsipkan proyek atau paket. Arsip proyek dan paket tercatat di tab **History**; arsip per vendor tetap di daftar proyek, bersifat hanya lihat, dan tidak masuk ke History. Proyek dan paket dapat dikembalikan dari History sesuai izin yang ditetapkan pada aplikasi. Riwayat dimuat saat diperlukan. Kolom schema yang belum ada akan ditambahkan otomatis pada request pertama setelah pembaruan Apps Script.

`setupSpreadsheet` perlu dijalankan saat setup awal. Pemeriksaan migrasi struktur dijalankan sekali per versi schema, bukan pada setiap request, agar proses login dan operasi data tetap ringan.

Data bootstrap memakai cache bersama selama maksimal 30 menit. Perubahan melalui aplikasi mengosongkan cache; perubahan yang dilakukan langsung di Spreadsheet dapat dimuat dengan tombol **Segarkan**. Operasi simpan mengirim respons ringkas, lalu aplikasi menyegarkan tampilan tanpa menahan formulir tetap terbuka.

Untuk merilis optimasi respons ringkas, deploy pembaruan Apps Script terlebih dahulu, lalu deploy frontend. Apps Script tetap mengirim format lama ke frontend versi lama selama proses pembaruan.

Upload lampiran proyek dan penawaran disimpan ke folder Drive yang ditetapkan pada konstanta `DRIVE_UPLOAD_FOLDER_ID` di `Code.gs`. Batas ukuran adalah 3 MB per file; format yang didukung: PDF, DOC/DOCX, XLS/XLSX, CSV, JPG, dan PNG. Pastikan folder tujuan dibagikan kepada tim yang perlu membuka file; file mengikuti izin folder tersebut. Setelah mengganti kode Apps Script, buat deployment versi baru Web App agar upload tersedia.

## 2. Daftarkan Pengguna pada Sheet `users`

Tambahkan baris user pada sheet `users` secara manual:

| email | name | role | active |
| --- | --- | --- | --- |
| contoh.approver@gmail.com | Naufal | approver | TRUE |
| contoh.requester@gmail.com | Tim Ekspansi | requester | TRUE |

- Nilai `role`: `approver` atau `requester`
- Nilai `active`: `TRUE` (atau `FALSE` untuk menonaktifkan akses)

## 3. Deploy Web App & Hubungkan Environment Variable

1. Di Apps Script, klik **Deploy -> New deployment**.
2. Pilih tipe **Web app**.
3. Atur **Execute as**: `Me`, dan **Who has access**: `Anyone`.
4. Klik **Deploy** dan salin URL Web App (`https://script.google.com/macros/s/.../exec`).
5. Masukkan URL tersebut ke environment variable server **`APPS_SCRIPT_URL`** (pada panel Secrets AI Studio maupun Environment Variables di Vercel).
