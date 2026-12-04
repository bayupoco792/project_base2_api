const readline = require('readline');

const BASE_URL = process.env.BASE_URL || 'http://localhost:8080';
const API_KEY = process.env.API_KEY || 'jnt-sulteng-k3-apikey-2026';

let sessionToken = '';
let currentUser = null;

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function ask(q) {
  return new Promise((resolve) => rl.question(q, resolve));
}

async function apiRequest(path, method = 'GET', body = null) {
  const headers = {
    'Content-Type': 'application/json',
    'x-api-key': API_KEY
  };
  if (sessionToken) {
    headers['Authorization'] = `Bearer ${sessionToken}`;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });

  const data = await res.json();
  return { status: res.status, data };
}

async function main() {
  console.log('==========================================================');
  console.log('   CLIENT CONSOLE - J&T EXPRESS LOGISTICS SULTENG (K3)    ');
  console.log('==========================================================');

  while (true) {
    console.log(`\nUser Aktif: ${currentUser ? `${currentUser.username} (${currentUser.role})` : 'Belum Login'}`);
    console.log('1. Login (Dapatkan Signed Token)');
    console.log('2. Lihat Daftar Pengiriman (REST /v2/pengiriman)');
    console.log('3. Lacak Detail Resi + Koordinat OSM + BMKG (/v2/pengiriman/:awb)');
    console.log('4. Tambah Pengiriman Baru (POST /v2/pengiriman - Khusus Admin)');
    console.log('5. Uji GraphQL Query (semuaPengiriman + Relasi Kurir & OSM)');
    console.log('6. Cek Langsung 2 Public API (BMKG Sulteng & OpenStreetMap)');
    console.log('0. Keluar');

    const pilih = (await ask('Pilih menu [0-6]: ')).trim();

    try {
      if (pilih === '0') {
        console.log('Keluar dari Client Console.');
        break;
      } else if (pilih === '1') {
        const username = await ask('Username (bayu_admin / fachri_staff): ');
        const password = await ask('Password (sulteng2026): ');
        const res = await apiRequest('/v2/login', 'POST', { username, password });
        if (res.status === 200) {
          sessionToken = res.data.data.token;
          currentUser = res.data.data.user;
          console.log('Login berhasil! Role:', currentUser.role);
        } else {
          console.log('Login gagal:', res.data);
        }
      } else if (pilih === '2') {
        const res = await apiRequest('/v2/pengiriman');
        console.log(`Status HTTP ${res.status}:`, JSON.stringify(res.data, null, 2));
      } else if (pilih === '3') {
        const awb = await ask('Masukkan Nomor AWB (contoh JD0123456789): ');
        const res = await apiRequest(`/v2/pengiriman/${awb.trim()}`);
        console.log(`Status HTTP ${res.status}:`, JSON.stringify(res.data, null, 2));
      } else if (pilih === '4') {
        const awb = await ask('Nomor AWB Baru (contoh JD88990011): ');
        const tujuan = await ask('Kota Tujuan di Sulteng (contoh Poso): ');
        const berat_kg = parseFloat(await ask('Berat (kg): ')) || 1;
        const res = await apiRequest('/v2/pengiriman', 'POST', {
          awb,
          kurir_id: 'KUR-01',
          pengirim: currentUser ? currentUser.nama : 'Bayu Jaladara',
          penerima: 'Penerima Sulteng',
          asal: 'Palu',
          tujuan,
          berat_kg,
          layanan: 'EZ'
        });
        console.log(`Status HTTP ${res.status}:`, JSON.stringify(res.data, null, 2));
      } else if (pilih === '5') {
        const query = `
          query {
            semuaPengiriman {
              awb
              asal
              tujuan
              status
              kurir { id nama armada }
              lokasi_tujuan_osm { display_name latitude longitude }
            }
          }
        `;
        const res = await apiRequest('/graphql', 'POST', { query });
        console.log(`Status HTTP ${res.status}:`, JSON.stringify(res.data, null, 2));
      } else if (pilih === '6') {
        const kota = await ask('Nama Kota di Sulteng (contoh Parigi): ');
        const res = await apiRequest(`/v2/integrasi-publik?kota=${encodeURIComponent(kota || 'Palu')}`);
        console.log(`Status HTTP ${res.status}:`, JSON.stringify(res.data, null, 2));
      }
    } catch (err) {
      console.error('Terjadi kesalahan koneksi:', err.message);
    }
  }

  rl.close();
}

main();
