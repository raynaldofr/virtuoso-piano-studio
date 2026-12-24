# Aplikasi Android dan iPhone, batas FREE, dan langganan PRO

Aplikasi Android dibungkus dengan [Capacitor](https://capacitorjs.com) dari kode web yang sama.
Untuk iPhone, website dipasang sebagai web app: buka di Safari, ketuk Bagikan > **Add to Home Screen**.
App Store tidak dipakai karena aturan 3.1.1 melarang QRIS untuk membuka fitur digital.

Aplikasi Android selalu dibatasi FREE/PRO. Website dan web app iPhone baru dibatasi setelah Midtrans
terpasang di Vercel (langkah 2), supaya tidak ada yang terkunci tanpa bisa membayar. Di website, login
Nama + PIN dan Tamu tetap ada dengan batas yang sama; berlangganan PRO memakai akun Google.

## Yang perlu disiapkan pemilik aplikasi

### 1. Login Google di aplikasi (Firebase)

Firebase Console > Project settings > Your apps > **Add app > Android**:

- Package name: `com.raynaldofr.virtuosopiano`
- SHA-1: `74:34:CA:08:B8:92:1A:2B:B2:01:20:E4:83:A7:54:58:B6:E1:C7:4D`

File `google-services.json` tidak perlu diunduh. Jika aplikasi terbit di Play Store, tambahkan juga
SHA-1 dari Play Console > App integrity, karena Google menandatangani ulang aplikasinya.

### 2. Pembayaran QRIS (Midtrans)

1. Daftar di Midtrans dan aktifkan QRIS.
2. Midtrans > Settings > Payment > Notification URL:
   `https://virtuoso-piano-studio.vercel.app/api/pro/notification`
3. Firebase Console > Project settings > Service accounts > Generate new private key.
4. Vercel > Settings > Environment Variables, lalu deploy ulang:

| Nama | Isi |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | seluruh isi file JSON dari langkah 3 |
| `MIDTRANS_SERVER_KEY` | Server Key dari Midtrans |
| `MIDTRANS_PRODUCTION` | `true` untuk pembayaran sungguhan, `false` untuk sandbox |
| `PRO_PROMO_CODE` | kode promo untuk harga Rp49.000 |
| `PRO_ADMIN_CODE` | kode rahasia yang membuka PRO tanpa bayar selama 365 hari |

Pasang kunci sandbox hanya di environment **Preview**, bukan Production, karena batas FREE di website
langsung aktif begitu kedua kunci terisi.

Server Key dan service account adalah rahasia: simpan hanya di Vercel.

## Cara kerja pembayaran

1. Aplikasi meminta kode QRIS ke `/api/pro/checkout`.
2. Setelah dibayar, Midtrans memanggil `/api/pro/notification`. Server menanyakan status asli ke
   Midtrans, mencocokkan jumlahnya, lalu menambah 30 hari PRO satu kali per pembayaran.
3. Selama kode QRIS tampil, aplikasi mengecek `/api/pro/status` tiap 5 detik dan terbuka sendiri.

QRIS tidak bisa menarik biaya otomatis tiap bulan, jadi pelanggan memindai kode baru untuk memperpanjang.

## Mengubah pengaturan

- Batas gratis: `FREE_SECONDS_PER_DAY` di `src/pro/config.ts` (dihitung per HP, reset tiap hari).
- Harga (coret, jual, promo): `PRICE` di `api/_lib/pro.ts`.
- Akhir masa promo: `SALE_ENDS` di file yang sama. Setelah tanggal itu PRO memakai harga normal.
- Kode: ganti di Vercel lalu deploy ulang. Jangan ditulis di repo, karena repo ini publik.

## Build APK

Butuh Node 24, JDK 21, dan Android SDK 37.

```bash
npm install
npm run android:apk            # versi rilis, login Google wajib
# versi uji dengan tombol "Coba tanpa login":
npm run android:sync:trial && (cd android && ./gradlew assembleRelease)
```

APK ada di `android/app/build/outputs/apk/release/`. Kunci tanda tangan dibaca dari
`android/keystore.properties` dan `android/app/virtuoso-piano.jks`, yang tidak disimpan di Git.
Simpan cadangannya: tanpa kunci yang sama, aplikasi yang sudah terpasang tidak bisa diperbarui.
Naikkan `versionCode` di `android/app/build.gradle` setiap rilis.
