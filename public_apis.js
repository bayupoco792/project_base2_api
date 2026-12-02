const WILAYAH_SULTENG = [
  'SULAWESI TENGAH', 'PALU', 'DONGGALA', 'SIGI', 'PARIGI',
  'POSO', 'TOLITOLI', 'BUOL', 'BANGGAI', 'MOROWALI', 'TOJO UNA'
];

// Helper fetch dengan timeout agar server TIDAK ikut gagal saat Public API lambat/down
async function fetchWithTimeout(url, options = {}, timeoutMs = 4000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// PUBLIC API 1: DATA TERBUKA BMKG (Gempa Dirasakan & Autogempa - Filter Sulawesi Tengah)
async function getBmkgSultengInfo(limit = 5) {
  try {
    const json = await fetchWithTimeout('https://data.bmkg.go.id/DataMKG/TEWS/gempadirasakan.json');
    const semuaGempa = json?.Infogempa?.gempa || [];

    const gempaSulteng = semuaGempa.filter((g) => {
      const teks = `${g.Wilayah || ''} ${g.Dirasakan || ''}`.toUpperCase();
      return WILAYAH_SULTENG.some((kota) => teks.includes(kota));
    });

    const terdeteksi = gempaSulteng.length > 0;
    const daftar = (terdeteksi ? gempaSulteng : semuaGempa).slice(0, limit).map((g) => ({
      tanggal: g.Tanggal,
      jam: g.Jam,
      magnitudo: g.Magnitude,
      kedalaman: g.Kedalaman,
      wilayah: g.Wilayah,
      dirasakan: g.Dirasakan || '-',
      koordinat: g.Coordinates
    }));

    return {
      source: 'BMKG Open Data (data.bmkg.go.id)',
      status_koneksi: 'live',
      filter_wilayah: 'Sulawesi Tengah',
      status_jalur_logistik: terdeteksi
        ? 'WASPADA: Terdeteksi aktivitas gempa dirasakan di wilayah Sulawesi Tengah.'
        : 'AMAN: Tidak ada gempa dirasakan terbaru di Sulawesi Tengah (menampilkan data nasional terkini).',
      jumlah_gempa_sulteng: gempaSulteng.length,
      data: daftar
    };
  } catch (err) {
    // Graceful degradation: server tetap berjalan normal walau BMKG gagal dihubungi
    return {
      source: 'BMKG Open Data (data.bmkg.go.id)',
      status_koneksi: 'fallback_offline',
      catatan: `Layanan BMKG sedang tidak dapat dijangkau (${err.message}). Menggunakan status default aman.`,
      status_jalur_logistik: 'AMAN (MODE FALLBACK)',
      jumlah_gempa_sulteng: 0,
      data: []
    };
  }
}

// PUBLIC API 2: OPENSTREETMAP NOMINATIM (Geocoding & Lokasi Tujuan di Sulawesi Tengah)
async function getOsmLokasiSulteng(namaKota) {
  const kota = String(namaKota || 'Palu').trim();
  const query = encodeURIComponent(`${kota}, Sulawesi Tengah, Indonesia`);
  const url = `https://nominatim.openstreetmap.org/search?q=${query}&format=json&limit=1&addressdetails=1`;

  try {
    const data = await fetchWithTimeout(
      url,
      {
        headers: {
          'User-Agent': 'JNT-Sulteng-Logistics-StudentProject-UNTAD/2.0 (bayu.untad@example.ac.id)'
        }
      },
      4500
    );

    if (Array.isArray(data) && data.length > 0) {
      const top = data[0];
      return {
        source: 'OpenStreetMap Nominatim API (nominatim.openstreetmap.org)',
        status_koneksi: 'live',
        query_kota: kota,
        display_name: top.display_name,
        latitude: parseFloat(top.lat),
        longitude: parseFloat(top.lon),
        osm_type: top.osm_type,
        osm_id: top.osm_id
      };
    }

    return {
      source: 'OpenStreetMap Nominatim API (nominatim.openstreetmap.org)',
      status_koneksi: 'not_found',
      query_kota: kota,
      display_name: `${kota}, Sulawesi Tengah, Indonesia`,
      latitude: -0.8917,
      longitude: 119.8707
    };
  } catch (err) {
    // Graceful fallback jika Nominatim timeout / rate limited
    return {
      source: 'OpenStreetMap Nominatim API (nominatim.openstreetmap.org)',
      status_koneksi: 'fallback_offline',
      catatan: `Nominatim sedang tidak terjangkau (${err.message}). Menggunakan koordinat default Hub Palu.`,
      query_kota: kota,
      display_name: `${kota}, Sulawesi Tengah (Koordinat Default)`,
      latitude: -0.8917,
      longitude: 119.8707
    };
  }
}

module.exports = {
  getBmkgSultengInfo,
  getOsmLokasiSulteng
};
