# Panduan Setup Google Spreadsheet & Apps Script

Dokumen ini ditujukan bagi pengelola sistem (tidak ditampilkan kepada pengguna akhir aplikasi).

## 1. Siapkan Google Spreadsheet

1. Buat atau buka Google Spreadsheet untuk pendataan ekspansi klinik WM Center.
2. Dari dalam Spreadsheet tersebut, buka menu **Extensions -> Apps Script** (wajib dibuka dari dalam Spreadsheet, bukan membuat project Apps Script terpisah).
3. Hapus seluruh isi default pada `Code.gs`, lalu salin seluruh isi file `apps-script/Code.gs` ke dalamnya dan klik **Save**.
4. Pada toolbar editor Apps Script, pilih fungsi **`setupSpreadsheet`** (atau `doGet`), lalu klik **Run** dan izinkan akses Google Sheets saat diminta. Sistem akan langsung membuat 5 sheet berikut lengkap dengan header (dan otomatis menambahkan email Anda sebagai `approver` awal jika sheet `users` masih kosong):
   - `users` (`email`, `name`, `role`, `active`)
   - `categories` (`id`, `name`, `createdAt`)
   - `projects` (`id`, `name`, `comparisonSheetUrl`, `createdAt`, `createdBy`)
   - `vendors` (`id`, `name`, `categoryId`, `pic`, `description`, `chatContact`, `createdAt`, `createdBy`)
   - `quotes` (`id`, `projectId`, `vendorId`, `categoryId`, `amount`, `status`, `notes`, `originalQuoteUrl`, `approvedAt`, `approvedBy`, `archivedAt`, `archivedBy`, `createdAt`, `createdBy`)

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
