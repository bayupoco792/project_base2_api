# J&T Express Logistics API - Sulawesi Tengah (Project Based 2)

Aplikasi RESTful API & GraphQL berlatar operasional logistik **J&T Express di Sulawesi Tengah** yang dikembangkan oleh **Kelompok 3** (Program Studi S1 Teknik Informatika, Universitas Tadulako) untuk memenuhi Evaluasi Sub-CPMK 5.

## Anggota Kelompok 3 & Pembagian Peran
1. **Bayu Jaladara Anantakuva (`F5512520097`)** — Keamanan API (API Key, Password Hash, HMAC Signed Token, RBAC) & Integrasi Public API (BMKG Sulteng & OpenStreetMap).
2. **Muhammad Zakiyullah (`F5512530107`)** — Arsitektur Server Node.js `http` Native, Penyimpanan JSON 2 Resource Berelasi, CRUD (`GET/POST/PUT/DELETE`), & Versioning (`/v1` & `/v2`).
3. **Muh Fachri N. (`F5512520094`)** — Endpoint `POST /graphql` (Query, Related Data, Mutation) & Dokumentasi Kontrak `openapi.yaml`.
4. **Hylmi Afrah D. (`F5512520092`)** — Client Console (`client_console.js`) & Automated Testing Postman Collection (10 Test Cases).

## Arsitektur & Teknologi
- **Runtime**: Node.js (`http` module native tanpa framework, hanya menggunakan library resmi `graphql`).
- **2 Resource Berelasi**: `kurir` dan `pengiriman` (tersimpan persisten di folder `data/`).
- **2 Public API Terintegrasi**:
  1. **BMKG Open Data (`data.bmkg.go.id`)**: Pemantauan aktivitas gempa bumi terfilter untuk wilayah Sulawesi Tengah.
  2. **OpenStreetMap Nominatim (`nominatim.openstreetmap.org`)**: Geocoding koordinat kota tujuan pengiriman di Sulawesi Tengah.

## Cara Menjalankan
1. Instal dependensi tunggal (`graphql`):
   ```bash
   npm install
   ```
2. *(Opsional)* Konfigurasi lingkungan (`PORT`, `API_KEY`, `TOKEN_SECRET`, `TOKEN_TTL_SECONDS`) dapat diatur melalui environment variable atau file `.env` lokal; jika tidak diatur, server menggunakan nilai default bawaan.
3. Jalankan server utama:
   ```bash
   node server.js
   ```
   Server berjalan di `http://localhost:8080` dan Swagger UI tersedia di `http://localhost:8080/docs`.
4. Jalankan Client Console (buka terminal baru):
   ```bash
   node client_console.js
   ```
5. Impor `postman_collection.json` ke aplikasi Postman dan jalankan **Collection Runner**.

## Akun Uji Coba
- **API Key Header**: `x-api-key: jnt-sulteng-k3-apikey-2026`
- **Role Admin** (Akses penuh CRUD & GraphQL Mutation): `bayu_admin` / `sulteng2026` atau `zakiyullah_admin` / `sulteng2026`
- **Role Staff** (Hanya akses baca `GET` & GraphQL Query): `fachri_staff` / `sulteng2026` atau `hylmi_staff` / `sulteng2026`
