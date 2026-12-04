const { buildSchema, graphql } = require('graphql');
const {
  getAllKurir,
  getKurirById,
  getAllPengiriman,
  getPengirimanByAwb,
  updatePengiriman
} = require('./data_service');
const { getBmkgSultengInfo, getOsmLokasiSulteng } = require('./public_apis');

const schema = buildSchema(`
  type Kurir {
    id: String!
    nama: String!
    nim: String!
    wilayah_tugas: String!
    armada: String!
    status_aktif: Boolean!
  }

  type LokasiOsm {
    source: String!
    status_koneksi: String!
    display_name: String!
    latitude: Float!
    longitude: Float!
  }

  type InfoGempaBmkg {
    source: String!
    status_koneksi: String!
    status_jalur_logistik: String!
    jumlah_gempa_sulteng: Int!
  }

  type Pengiriman {
    awb: String!
    kurir_id: String!
    pengirim: String!
    penerima: String!
    asal: String!
    tujuan: String!
    berat_kg: Float!
    layanan: String!
    ongkir: Int!
    status: String!
    waktu_update: String!
    kurir: Kurir
    lokasi_tujuan_osm: LokasiOsm
  }

  type Query {
    semuaPengiriman: [Pengiriman!]!
    cariPengiriman(awb: String!): Pengiriman
    semuaKurir: [Kurir!]!
    statusMitigasiBmkgSulteng: InfoGempaBmkg!
  }

  type Mutation {
    updateStatusPengiriman(awb: String!, status: String!, kurir_id: String): Pengiriman
  }
`);

function mapPengirimanWithRelations(item) {
  if (!item) return null;
  return {
    ...item,
    kurir: () => getKurirById(item.kurir_id),
    lokasi_tujuan_osm: () => getOsmLokasiSulteng(item.tujuan)
  };
}

function buildRootValue(userPayload) {
  return {
    // Query 1: Semua pengiriman + relasi data Kurir + koordinat OpenStreetMap
    semuaPengiriman: () => {
      return getAllPengiriman().map(mapPengirimanWithRelations);
    },
    // Query 2 (dengan argumen): Cari pengiriman spesifik berdasarkan AWB
    cariPengiriman: ({ awb }) => {
      const found = getPengirimanByAwb(awb);
      return mapPengirimanWithRelations(found);
    },
    semuaKurir: () => getAllKurir(),
    statusMitigasiBmkgSulteng: () => getBmkgSultengInfo(3),
    // Mutation: Update status pengiriman (Wajib role admin -> jika staff return error 403)
    updateStatusPengiriman: ({ awb, status, kurir_id }) => {
      if (!userPayload || userPayload.role !== 'admin') {
        const err = new Error('FORBIDDEN: Hanya role admin yang diizinkan melakukan GraphQL Mutation.');
        err.statusCode = 403;
        throw err;
      }
      const updated = updatePengiriman(awb, { status, kurir_id });
      if (!updated) {
        throw new Error(`Pengiriman dengan AWB '${awb}' tidak ditemukan.`);
      }
      return mapPengirimanWithRelations(updated);
    }
  };
}

async function executeGraphQL({ query, variables }, userPayload) {
  const result = await graphql({
    schema,
    source: query,
    rootValue: buildRootValue(userPayload),
    variableValues: variables || {}
  });
  return result;
}

module.exports = { executeGraphQL };
