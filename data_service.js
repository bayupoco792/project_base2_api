const fs = require('fs');
const path = require('path');

const KURIR_FILE = path.join(__dirname, 'data', 'kurir.json');
const PENGIRIMAN_FILE = path.join(__dirname, 'data', 'pengiriman.json');

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return [];
  }
}

function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
}

function getAllKurir() {
  return readJson(KURIR_FILE);
}

function getKurirById(id) {
  return getAllKurir().find((k) => k.id === String(id || '').toUpperCase()) || null;
}

function getAllPengiriman() {
  return readJson(PENGIRIMAN_FILE);
}

function getPengirimanByAwb(awb) {
  const clean = String(awb || '').trim().toUpperCase();
  return getAllPengiriman().find((p) => p.awb === clean) || null;
}

function createPengiriman(input) {
  const awb = String(input.awb || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6,20}$/.test(awb)) {
    throw new Error('Nomor AWB wajib 6-20 karakter alfanumerik (contoh: JD0123456789).');
  }
  const all = getAllPengiriman();
  if (all.some((p) => p.awb === awb)) {
    throw new Error(`Nomor resi '${awb}' sudah terdaftar di sistem.`);
  }

  const kurirId = String(input.kurir_id || 'KUR-01').trim().toUpperCase();
  const kurir = getKurirById(kurirId);
  if (!kurir) {
    throw new Error(`Relasi kurir_id '${kurirId}' tidak ditemukan (gunakan KUR-01, KUR-02, atau KUR-03).`);
  }

  const berat = Number(input.berat_kg || 1);
  if (Number.isNaN(berat) || berat <= 0) {
    throw new Error('berat_kg harus berupa angka lebih dari 0.');
  }

  const asal = String(input.asal || 'Palu').trim();
  const tujuan = String(input.tujuan || 'Parigi').trim();
  if (!asal || !tujuan) {
    throw new Error('Kota asal dan tujuan wajib diisi.');
  }

  const layanan = String(input.layanan || 'EZ').trim().toUpperCase();
  const tarifPerKg = layanan === 'SUPER' ? 25000 : layanan === 'CARGO' ? 12000 : 18000;

  const baru = {
    awb,
    kurir_id: kurir.id,
    pengirim: String(input.pengirim || 'Bayu Jaladara Anantakuva').trim(),
    penerima: String(input.penerima || 'Penerima Sulteng').trim(),
    asal,
    tujuan,
    berat_kg: berat,
    layanan,
    ongkir: Math.ceil(berat) * tarifPerKg,
    status: String(input.status || 'PAKET DITERIMA DI DROP POINT PALU').trim(),
    waktu_update: new Date().toISOString()
  };

  all.unshift(baru);
  writeJson(PENGIRIMAN_FILE, all);
  return baru;
}

function updatePengiriman(awbInput, updates) {
  const awb = String(awbInput || '').trim().toUpperCase();
  const all = getAllPengiriman();
  const idx = all.findIndex((p) => p.awb === awb);
  if (idx === -1) return null;

  if (updates.kurir_id) {
    const kId = String(updates.kurir_id).trim().toUpperCase();
    if (!getKurirById(kId)) {
      throw new Error(`Relasi kurir_id '${kId}' tidak ditemukan.`);
    }
    all[idx].kurir_id = kId;
  }
  if (updates.status) all[idx].status = String(updates.status).trim();
  if (updates.tujuan) all[idx].tujuan = String(updates.tujuan).trim();
  if (updates.penerima) all[idx].penerima = String(updates.penerima).trim();
  all[idx].waktu_update = new Date().toISOString();

  writeJson(PENGIRIMAN_FILE, all);
  return all[idx];
}

function deletePengiriman(awbInput) {
  const awb = String(awbInput || '').trim().toUpperCase();
  const all = getAllPengiriman();
  const filtered = all.filter((p) => p.awb !== awb);
  if (filtered.length === all.length) return false;
  writeJson(PENGIRIMAN_FILE, filtered);
  return true;
}

module.exports = {
  getAllKurir,
  getKurirById,
  getAllPengiriman,
  getPengirimanByAwb,
  createPengiriman,
  updatePengiriman,
  deletePengiriman
};
