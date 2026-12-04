const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');

const { authenticateUser, checkApiKey, extractBearerUser } = require('./security');
const {
  getAllKurir,
  getKurirById,
  getAllPengiriman,
  getPengirimanByAwb,
  createPengiriman,
  updatePengiriman,
  deletePengiriman
} = require('./data_service');
const { getBmkgSultengInfo, getOsmLokasiSulteng } = require('./public_apis');
const { executeGraphQL } = require('./graphql_handler');

const PORT = process.env.PORT || 8080;

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key',
    ...extraHeaders
  });
  res.end(JSON.stringify(payload, null, 2));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk.toString();
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Body request harus berupa format JSON valid.'));
      }
    });
    req.on('error', reject);
  });
}

function renderSwaggerUiHtml() {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Swagger UI - J&T Express Sulteng API (Kelompok 3)</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = () => {
      SwaggerUIBundle({ url: '/openapi.yaml', dom_id: '#swagger-ui' });
    };
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-api-key'
    });
    return res.end();
  }

  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';
  const method = req.method;

  try {
    // 0. DOKUMENTASI OPENAPI & SWAGGER UI (Publik agar mudah diperiksa)
    if (pathname === '/openapi.yaml' && method === 'GET') {
      const yamlContent = fs.readFileSync(path.join(__dirname, 'openapi.yaml'), 'utf-8');
      res.writeHead(200, {
        'Content-Type': 'application/yaml; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
      });
      return res.end(yamlContent);
    }

    if (pathname === '/docs' && method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(renderSwaggerUiHtml());
    }

    // LAPIS KEAMANAN 1: WAJIB API KEY UNTUK SELURUH REQUEST API
    if (!checkApiKey(req)) {
      return sendJson(res, 401, {
        status: 'error',
        code: 'INVALID_API_KEY',
        message: 'Akses ditolak (401). Header x-api-key wajib disertakan dan valid.'
      });
    }

    // ENDPOINT INFO ROOT
    if (pathname === '/' && method === 'GET') {
      return sendJson(res, 200, {
        service: 'J&T Express Logistics API - Sulawesi Tengah (Kelompok 3 UNTAD)',
        versions: {
          v1: '/v1 (deprecated, sunset: 2027-06-30)',
          v2: '/v2 (active)',
          graphql: 'POST /graphql'
        },
        public_apis: [
          'BMKG Open Data (data.bmkg.go.id)',
          'OpenStreetMap Nominatim (nominatim.openstreetmap.org)'
        ],
        docs: '/docs'
      });
    }

    // ENDPOINT LOGIN (Mengembalikan Signed Token + Expiry + Role)
    if ((pathname === '/v2/login' || pathname === '/login') && method === 'POST') {
      const body = await readJsonBody(req);
      const authResult = authenticateUser(body.username, body.password);
      if (!authResult) {
        return sendJson(res, 401, {
          api_version: 'v2',
          status: 'error',
          code: 'INVALID_CREDENTIALS',
          message: 'Username atau password salah.'
        });
      }
      return sendJson(res, 200, {
        api_version: 'v2',
        status: 'success',
        timestamp: new Date().toISOString(),
        data: authResult
      });
    }

    // =========================================================================
    // API V1 (LEGACY / DEPRECATED - Flat JSON + Header Sunset)
    // =========================================================================
    const v1Headers = {
      'X-API-Version': 'v1',
      'X-API-Status': 'deprecated',
      'Deprecation': 'true',
      'Sunset': '2027-06-30',
      'Link': '</v2/pengiriman>; rel="successor-version"'
    };

    if (pathname === '/v1/pengiriman' && method === 'GET') {
      const list = getAllPengiriman();
      return sendJson(res, 200, { count: list.length, pengiriman: list }, v1Headers);
    }

    if (pathname === '/v1/kurir' && method === 'GET') {
      const list = getAllKurir();
      return sendJson(res, 200, { count: list.length, kurir: list }, v1Headers);
    }

    // =========================================================================
    // LAPIS KEAMANAN 2: WAJIB LOGIN TOKEN UNTUK SELURUH OPERASI /v2/* & /graphql
    // =========================================================================
    const tokenCheck = extractBearerUser(req);
    if (!tokenCheck.valid) {
      return sendJson(res, 401, {
        api_version: 'v2',
        status: 'error',
        code: 'UNAUTHORIZED_TOKEN',
        message: tokenCheck.reason
      });
    }
    const currentUser = tokenCheck.payload;

    // =========================================================================
    // GRAPHQL ENDPOINT (POST /graphql)
    // =========================================================================
    if (pathname === '/graphql' && method === 'POST') {
      const body = await readJsonBody(req);
      if (!body.query) {
        return sendJson(res, 400, {
          status: 'error',
          code: 'MISSING_QUERY',
          message: 'Field query GraphQL wajib diisi.'
        });
      }
      const gqlResult = await executeGraphQL(body, currentUser);
      const hasForbidden = (gqlResult.errors || []).some((e) =>
        String(e.message).includes('FORBIDDEN')
      );
      return sendJson(res, hasForbidden ? 403 : 200, gqlResult);
    }

    // =========================================================================
    // API V2 (ACTIVE - Envelope Standar + Relasi Kurir + 2 Public API)
    // =========================================================================
    const v2Headers = { 'X-API-Version': 'v2', 'X-API-Status': 'active' };

    // 1. Resource Kurir (/v2/kurir)
    if (pathname === '/v2/kurir' && method === 'GET') {
      const kurirList = getAllKurir();
      return sendJson(
        res,
        200,
        {
          api_version: 'v2',
          status: 'success',
          timestamp: new Date().toISOString(),
          meta: { total: kurirList.length },
          data: kurirList
        },
        v2Headers
      );
    }

    // 2. Resource Pengiriman (/v2/pengiriman) - GET & POST
    if (pathname === '/v2/pengiriman') {
      if (method === 'GET') {
        const [bmkgInfo, allList] = await Promise.all([
          getBmkgSultengInfo(3),
          Promise.resolve(getAllPengiriman())
        ]);

        const enriched = allList.map((item) => ({
          ...item,
          kurir: getKurirById(item.kurir_id)
        }));

        return sendJson(
          res,
          200,
          {
            api_version: 'v2',
            status: 'success',
            timestamp: new Date().toISOString(),
            meta: {
              total: enriched.length,
              mitigasi_gempa_bmkg: bmkgInfo
            },
            data: enriched
          },
          v2Headers
        );
      }

      if (method === 'POST') {
        if (currentUser.role !== 'admin') {
          return sendJson(
            res,
            403,
            {
              api_version: 'v2',
              status: 'error',
              code: 'FORBIDDEN_ROLE',
              message: `Akses ditolak (403). Role '${currentUser.role}' tidak memiliki izin membuat data pengiriman (khusus admin).`
            },
            v2Headers
          );
        }

        const body = await readJsonBody(req);
        const created = createPengiriman(body);
        const [osmLokasi, bmkgInfo] = await Promise.all([
          getOsmLokasiSulteng(created.tujuan),
          getBmkgSultengInfo(2)
        ]);

        return sendJson(
          res,
          201,
          {
            api_version: 'v2',
            status: 'success',
            timestamp: new Date().toISOString(),
            data: {
              ...created,
              kurir: getKurirById(created.kurir_id),
              integrasi_public_api: {
                geocoding_osm: osmLokasi,
                peringatan_bmkg_sulteng: bmkgInfo
              }
            }
          },
          v2Headers
        );
      }
    }

    // 3. Resource Pengiriman Spesifik (/v2/pengiriman/:awb) - GET, PUT, DELETE
    const awbMatch = pathname.match(/^\/v2\/pengiriman\/([a-zA-Z0-9_-]+)$/);
    if (awbMatch) {
      const awb = awbMatch[1];

      if (method === 'GET') {
        const item = getPengirimanByAwb(awb);
        if (!item) {
          return sendJson(
            res,
            404,
            {
              api_version: 'v2',
              status: 'error',
              code: 'NOT_FOUND',
              message: `Resi '${awb.toUpperCase()}' tidak ditemukan.`
            },
            v2Headers
          );
        }

        const [osmLokasi, bmkgInfo] = await Promise.all([
          getOsmLokasiSulteng(item.tujuan),
          getBmkgSultengInfo(2)
        ]);

        return sendJson(
          res,
          200,
          {
            api_version: 'v2',
            status: 'success',
            timestamp: new Date().toISOString(),
            data: {
              ...item,
              kurir: getKurirById(item.kurir_id),
              integrasi_public_api: {
                lokasi_tujuan_osm: osmLokasi,
                mitigasi_bmkg_sulteng: bmkgInfo
              }
            }
          },
          v2Headers
        );
      }

      if (method === 'PUT') {
        if (currentUser.role !== 'admin') {
          return sendJson(
            res,
            403,
            {
              api_version: 'v2',
              status: 'error',
              code: 'FORBIDDEN_ROLE',
              message: `Akses ditolak (403). Role '${currentUser.role}' tidak boleh mengubah data (PUT).`
            },
            v2Headers
          );
        }

        const body = await readJsonBody(req);
        const updated = updatePengiriman(awb, body);
        if (!updated) {
          return sendJson(
            res,
            404,
            {
              api_version: 'v2',
              status: 'error',
              code: 'NOT_FOUND',
              message: `Resi '${awb.toUpperCase()}' tidak ditemukan.`
            },
            v2Headers
          );
        }

        return sendJson(
          res,
          200,
          {
            api_version: 'v2',
            status: 'success',
            timestamp: new Date().toISOString(),
            data: {
              ...updated,
              kurir: getKurirById(updated.kurir_id)
            }
          },
          v2Headers
        );
      }

      if (method === 'DELETE') {
        if (currentUser.role !== 'admin') {
          return sendJson(
            res,
            403,
            {
              api_version: 'v2',
              status: 'error',
              code: 'FORBIDDEN_ROLE',
              message: `Akses ditolak (403). Role '${currentUser.role}' tidak boleh menghapus data (DELETE).`
            },
            v2Headers
          );
        }

        const deleted = deletePengiriman(awb);
        if (!deleted) {
          return sendJson(
            res,
            404,
            {
              api_version: 'v2',
              status: 'error',
              code: 'NOT_FOUND',
              message: `Resi '${awb.toUpperCase()}' tidak ditemukan.`
            },
            v2Headers
          );
        }

        return sendJson(
          res,
          200,
          {
            api_version: 'v2',
            status: 'success',
            timestamp: new Date().toISOString(),
            data: { deleted_awb: awb.toUpperCase() }
          },
          v2Headers
        );
      }
    }

    // 4. Endpoint Khusus Cek 2 Public API secara langsung (/v2/integrasi-publik)
    if (pathname === '/v2/integrasi-publik' && method === 'GET') {
      const kota = parsedUrl.query.kota || 'Palu';
      const [bmkg, osm] = await Promise.all([
        getBmkgSultengInfo(5),
        getOsmLokasiSulteng(kota)
      ]);
      return sendJson(
        res,
        200,
        {
          api_version: 'v2',
          status: 'success',
          timestamp: new Date().toISOString(),
          data: {
            public_api_1_bmkg_sulteng: bmkg,
            public_api_2_openstreetmap: osm
          }
        },
        v2Headers
      );
    }

    return sendJson(res, 404, {
      api_version: 'v2',
      status: 'error',
      code: 'ENDPOINT_NOT_FOUND',
      message: `Endpoint '${pathname}' tidak ditemukan.`
    });
  } catch (err) {
    return sendJson(res, 400, {
      api_version: 'v2',
      status: 'error',
      code: 'BAD_REQUEST',
      message: err.message
    });
  }
});

server.listen(PORT, () => {
  console.log(`Server J&T Sulteng (Kelompok 3) berjalan di http://localhost:${PORT}`);
  console.log(`Dokumentasi Swagger UI: http://localhost:${PORT}/docs`);
});
