const { promisify } = require("node:util");
const {
    createHash,
    randomBytes,
    scrypt: scryptCallback,
    timingSafeEqual
} = require("node:crypto");
const { Pool } = require("pg");

const scrypt = promisify(scryptCallback);

if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL wajib diatur untuk menghubungkan database PostgreSQL.");
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

pool.on("error", error => {
    console.error("Koneksi database PostgreSQL mengalami kesalahan.", error);
});
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const {
    pool,
    initializeDatabase,
    createUser,
    verifyUser,
    createSession,
    findSession,
    deleteSession,
    listProducts,
    createProduct,
    updateProduct,
    listOrders,
    createOrder,
    updateOrderStatus,
    listMessages,
    createMessage
} = require("./database");

const host = process.env.HOST || "0.0.0.0";
const port = Number(process.env.PORT) || 8000;
const clientPath = path.join(__dirname, "app.js");
const isProduction = process.env.NODE_ENV === "production";

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function sendJson(response, status, value, headers = {}) {
    response.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        ...headers
    });
    response.end(JSON.stringify(value));
}

function sessionCookie(token, maxAge = 604800) {
    return `agrimatch_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${isProduction ? "; Secure" : ""}`;
}

function getSessionToken(request) {
    const cookieHeader = request.headers.cookie || "";
    const match = cookieHeader.match(/(?:^|;\s*)agrimatch_session=([a-f0-9]{64})(?:;|$)/);
    return match ? match[1] : null;
}

async function readJsonBody(request) {
    if (!String(request.headers["content-type"] || "").toLowerCase().startsWith("application/json")) {
        throw new HttpError(415, "Permintaan harus menggunakan format JSON.");
    }
    let body = "";
    for await (const chunk of request) {
        body += chunk;
        if (Buffer.byteLength(body) > 16_384) throw new HttpError(413, "Data permintaan terlalu besar.");
    }
    try {
        const parsed = JSON.parse(body);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Object JSON diperlukan.");
        return parsed;
    } catch {
        throw new HttpError(400, "Format data permintaan tidak valid.");
    }
}

function requiredText(value, label, maxLength) {
    if (typeof value !== "string") throw new HttpError(400, `${label} wajib diisi.`);
    const normalized = value.trim();
    if (!normalized || normalized.length > maxLength) throw new HttpError(400, `${label} wajib diisi dan maksimal ${maxLength} karakter.`);
    return normalized;
}

async function handleApi(request, response, pathname) {
    if (!pathname.startsWith("/api/")) return false;

    try {
        if (pathname === "/api/me" && request.method === "GET") {
            const user = await findSession(getSessionToken(request));
            sendJson(response, 200, { user }, user ? {} : { "Set-Cookie": sessionCookie("", 0) });
            return true;
        }

        if (pathname === "/api/register" && request.method === "POST") {
            const body = await readJsonBody(request);
            const name = requiredText(body.name, "Nama", 100);
            const business = requiredText(body.business, "Nama usaha", 120);
            const phone = requiredText(body.phone, "Nomor WhatsApp", 30);
            const email = requiredText(body.email, "Email", 254).toLowerCase();
            const password = body.password;
            const role = body.role;
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Format email tidak valid.");
            if (typeof password !== "string" || password.length < 8 || Buffer.byteLength(password) > 128) {
                throw new HttpError(400, "Kata sandi harus memiliki 8–128 byte.");
            }
            if (role !== "buyer" && role !== "supplier") throw new HttpError(400, "Peran akun tidak valid.");

            try {
                const user = await createUser({ name, business, phone, email, password, role });
                const token = await createSession(user.id);
                sendJson(response, 201, { user }, { "Set-Cookie": sessionCookie(token) });
            } catch (error) {
                if (error.code === "23505") throw new HttpError(409, "Email tersebut sudah terdaftar.");
                throw error;
            }
            return true;
        }

        if (pathname === "/api/login" && request.method === "POST") {
            const body = await readJsonBody(request);
            const email = requiredText(body.email, "Email", 254).toLowerCase();
            if (typeof body.password !== "string" || !body.password || Buffer.byteLength(body.password) > 128) {
                throw new HttpError(400, "Email atau kata sandi tidak valid.");
            }
            const user = await verifyUser(email, body.password);
            if (!user) throw new HttpError(401, "Email atau kata sandi salah.");
            const token = await createSession(user.id);
            sendJson(response, 200, { user }, { "Set-Cookie": sessionCookie(token) });
            return true;
        }

        if (pathname === "/api/logout" && request.method === "POST") {
            await deleteSession(getSessionToken(request));
            sendJson(response, 200, { ok: true }, { "Set-Cookie": sessionCookie("", 0) });
            return true;
        }

        if (pathname === "/api/products" && request.method === "GET") {
            sendJson(response, 200, { products: await listProducts() });
            return true;
        }

        if (pathname === "/api/products" && request.method === "POST") {
            const user = await findSession(getSessionToken(request));
            if (!user || user.role !== "supplier") throw new HttpError(403, "Masuk dengan akun pemasok untuk menambah produk.");
            const body = await readJsonBody(request);
            const price = Number(body.price);
            const stock = Number(body.stock);
            if (!Number.isFinite(price) || price < 0 || !Number.isFinite(stock) || stock < 0) {
                throw new HttpError(400, "Harga dan stok harus berupa angka yang valid.");
            }
            const product = await createProduct({
                name: requiredText(body.name, "Nama produk", 120),
                category: requiredText(body.category, "Kategori", 60),
                location: "Kabupaten Toba",
                area: requiredText(body.area, "Lokasi", 120),
                seller: user.business || user.name,
                sellerUserId: user.id,
                price,
                stock,
                unit: "kg",
                availableOn: body.availableOn,
                image: typeof body.image === "string" ? body.image : null,
                description: typeof body.description === "string" ? body.description : ""
            });
            sendJson(response, 201, { product });
            return true;
        }

        if (/^\/api\/products\/\d+$/.test(pathname) && request.method === "PUT") {
            const user = await findSession(getSessionToken(request));
            if (!user || user.role !== "supplier") throw new HttpError(403, "Masuk dengan akun pemasok untuk mengubah produk.");
            const body = await readJsonBody(request);
            const price = Number(body.price);
            const stock = Number(body.stock);
            if (!Number.isFinite(price) || price < 0 || !Number.isFinite(stock) || stock < 0) {
                throw new HttpError(400, "Harga dan stok harus berupa angka yang valid.");
            }
            const product = await updateProduct(Number(pathname.split("/").pop()), user.id, {
                name: requiredText(body.name, "Nama produk", 120),
                category: requiredText(body.category, "Kategori", 60),
                location: "Kabupaten Toba",
                area: requiredText(body.area, "Lokasi", 120),
                price,
                stock,
                unit: "kg",
                availableOn: body.availableOn,
                image: typeof body.image === "string" ? body.image : null,
                description: typeof body.description === "string" ? body.description : ""
            });
            if (!product) throw new HttpError(404, "Produk tidak ditemukan atau bukan milik akun ini.");
            sendJson(response, 200, { product });
            return true;
        }

        if (pathname === "/api/orders" && ["GET", "POST"].includes(request.method)) {
            const user = await findSession(getSessionToken(request));
            if (!user) throw new HttpError(401, "Masuk untuk mengakses pesanan.");
            if (request.method === "GET") {
                sendJson(response, 200, { orders: await listOrders(user) });
                return true;
            }
            const body = await readJsonBody(request);
            const quantity = Number(body.quantity);
            const price = Number(body.price);
            if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(price) || price < 0) {
                throw new HttpError(400, "Data pesanan tidak valid.");
            }
            await createOrder({
                id: requiredText(body.id, "ID pesanan", 40),
                productId: body.productId ? Number(body.productId) : null,
                product: requiredText(body.product, "Nama produk", 120),
                seller: requiredText(body.seller, "Nama pemasok", 120),
                quantity,
                unit: requiredText(body.unit, "Satuan", 20),
                price,
                total: quantity * price,
                status: "Menunggu konfirmasi",
                date: requiredText(body.date, "Tanggal", 40),
                buyer: user.business || user.name,
                buyerUserId: user.id,
                sellerUserId: body.sellerUserId ? String(body.sellerUserId) : null
            });
            sendJson(response, 201, { ok: true });
            return true;
        }

        if (/^\/api\/orders\/.+\/status$/.test(pathname) && request.method === "PUT") {
            const user = await findSession(getSessionToken(request));
            if (!user || user.role !== "supplier") throw new HttpError(403, "Hanya pemasok yang dapat mengubah pesanan.");
            const body = await readJsonBody(request);
            const id = pathname.split("/")[3];
            const updated = await updateOrderStatus(id, user.id, requiredText(body.status, "Status", 40));
            if (!updated) throw new HttpError(404, "Pesanan tidak ditemukan.");
            sendJson(response, 200, { ok: true });
            return true;
        }

        if (pathname === "/api/messages" && ["GET", "POST"].includes(request.method)) {
            const user = await findSession(getSessionToken(request));
            if (!user) throw new HttpError(401, "Masuk untuk mengakses pesan.");
            if (request.method === "GET") {
                sendJson(response, 200, { messages: await listMessages(user.id) });
                return true;
            }
            const body = await readJsonBody(request);
            const message = await createMessage(user.id, requiredText(body.text, "Pesan", 2000));
            sendJson(response, 201, { message });
            return true;
        }

        if (["/api/me", "/api/register", "/api/login", "/api/logout"].includes(pathname)) {
            sendJson(response, 405, { error: "Metode tidak diizinkan." }, { Allow: pathname === "/api/me" ? "GET" : "POST" });
            return true;
        }
        sendJson(response, 404, { error: "Endpoint tidak ditemukan." });
    } catch (error) {
        if (error instanceof HttpError) {
            sendJson(response, error.status, { error: error.message });
            return true;
        }
        console.error("Permintaan API gagal.", error);
        sendJson(response, 500, { error: "Terjadi kesalahan server. Silakan coba lagi." });
    }
    return true;
}

const server = http.createServer(async (request, response) => {
    const allowedOrigin = process.env.FRONTEND_ORIGIN;
    if (allowedOrigin && request.headers.origin === allowedOrigin) {
        response.setHeader("Access-Control-Allow-Origin", allowedOrigin);
        response.setHeader("Access-Control-Allow-Credentials", "true");
        response.setHeader("Vary", "Origin");
    }
    if (request.method === "OPTIONS") {
        response.writeHead(204, {
            "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type"
        });
        response.end();
        return;
    }
    const pathname = new URL(request.url, `http://${host}`).pathname;
    if (await handleApi(request, response, pathname)) return;

    if (request.method !== "GET" && request.method !== "HEAD") {
        response.writeHead(405, { Allow: "GET, HEAD" });
        response.end("Method not allowed");
        return;
    }

    if (pathname === "/healthz") {
        try {
            await pool.query("SELECT 1");
            response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
            response.end(request.method === "HEAD" ? undefined : "ok");
        } catch (error) {
            console.error("Pemeriksaan database gagal.", error);
            response.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
            response.end(request.method === "HEAD" ? undefined : "database unavailable");
        }
        return;
    }

    if (pathname === "/app.js") {
        fs.readFile(clientPath, (error, contents) => {
            if (error) {
                console.error("Tidak dapat membaca app.js.", error);
                response.writeHead(500);
                response.end("Aplikasi tidak dapat dimuat.");
                return;
            }
            response.writeHead(200, {
                "Content-Type": "text/javascript; charset=utf-8",
                "Cache-Control": "no-store"
            });
            response.end(request.method === "HEAD" ? undefined : contents);
        });
        return;
    }

    if (pathname === "/" || pathname === "/index") {
        const document = `<!doctype html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#174c35">
    <title>AgriMatch — Hasil panen lokal, lebih mudah ditemukan</title>
    <script src="/app.js" defer></script>
</head>
<body>
    <div id="app"></div>
</body>
</html>`;
        response.writeHead(200, {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store"
        });
        response.end(request.method === "HEAD" ? undefined : document);
        return;
    }

    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Halaman tidak ditemukan.");
});

initializeDatabase().then(() => {
    server.listen(port, host, () => {
        console.log(`AgriMatch tersedia di http://${host}:${port}`);
    });
}).catch(error => {
    console.error("Database AgriMatch tidak dapat disiapkan.", error);
    process.exit(1);
});

server.on("error", error => {
    console.error("Server tidak dapat dijalankan.", error);
    process.exitCode = 1;
});

async function initializeDatabase() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
            id BIGSERIAL PRIMARY KEY,
            name TEXT NOT NULL,
            business TEXT NOT NULL,
            phone TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            password_salt TEXT NOT NULL,
            role TEXT NOT NULL CHECK (role IN ('buyer', 'supplier')),
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    await pool.query(`
        CREATE TABLE IF NOT EXISTS sessions (
            token_hash TEXT PRIMARY KEY,
            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            expires_at TIMESTAMPTZ NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    await pool.query("CREATE INDEX IF NOT EXISTS sessions_expires_at_idx ON sessions (expires_at)");
    await pool.query(`
        CREATE TABLE IF NOT EXISTS products (
            id BIGSERIAL PRIMARY KEY,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            location TEXT NOT NULL,
            area TEXT NOT NULL,
            seller TEXT NOT NULL,
            seller_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
            price NUMERIC NOT NULL,
            stock NUMERIC NOT NULL,
            unit TEXT NOT NULL,
            available_on DATE,
            image TEXT,
            description TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    await pool.query(`
        CREATE TABLE IF NOT EXISTS orders (
            id TEXT PRIMARY KEY,
            product_id BIGINT REFERENCES products(id) ON DELETE SET NULL,
            product TEXT NOT NULL,
            seller TEXT NOT NULL,
            quantity NUMERIC NOT NULL,
            unit TEXT NOT NULL,
            price NUMERIC NOT NULL,
            total NUMERIC NOT NULL,
            status TEXT NOT NULL,
            date TEXT NOT NULL,
            buyer TEXT NOT NULL,
            buyer_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            seller_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    await pool.query(`
        CREATE TABLE IF NOT EXISTS messages (
            id BIGSERIAL PRIMARY KEY,
            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            text TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    const productCount = await pool.query("SELECT COUNT(*)::INTEGER AS count FROM products");
    if (productCount.rows[0].count === 0) {
        await pool.query(`
            INSERT INTO products
            (name, category, location, area, seller, price, stock, unit, available_on, image, description)
            VALUES
            ('Cabai keriting merah','Bumbu','Kabupaten Toba','Balige','Kelompok Tani Balige',38000,120,'kg','2026-11-24','https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=850&q=80','Cabai keriting merah segar dari petani Balige.'),
            ('Bawang merah','Bumbu','Kabupaten Toba','Laguboti','Tani Sejahtera',32000,200,'kg','2026-11-25','https://images.unsplash.com/photo-1508747703725-719777637510?auto=format&fit=crop&w=850&q=80','Bawang merah lokal pilihan.'),
            ('Tomat segar','Sayuran','Kabupaten Toba','Porsea','Kebun Lestari',12000,150,'kg','2026-11-26','https://images.unsplash.com/photo-1546094096-0df4bcaaa337?auto=format&fit=crop&w=850&q=80','Tomat segar dari kebun lokal.'),
            ('Sayuran segar','Sayuran','Kabupaten Toba','Siantar Narumonda','Koperasi Tani Narumonda',8000,80,'kg','2026-11-26','https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=850&q=80','Aneka sayuran hijau lokal.'),
            ('Cabai keriting merah','Bumbu','Kabupaten Toba','Laguboti','Tani Sejahtera',39000,85,'kg','2026-11-24','https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=850&q=80','Cabai keriting merah segar.'),
            ('Cabai keriting merah','Bumbu','Kabupaten Toba','Porsea','Kebun Lestari',40000,60,'kg','2026-11-25','https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=850&q=80','Cabai keriting lokal.')
        `);
    }
}

function publicUser(row) {
    return {
        id: String(row.id),
        name: row.name,
        business: row.business,
        phone: row.phone,
        email: row.email,
        role: row.role
    };
}

async function createUser({ name, business, phone, email, password, role }) {
    const salt = randomBytes(16);
    const passwordHash = await scrypt(password, salt, 64);
    const result = await pool.query(
        `INSERT INTO users (name, business, phone, email, password_hash, password_salt, role)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, name, business, phone, email, role`,
        [name, business, phone, email, passwordHash.toString("hex"), salt.toString("hex"), role]
    );
    return publicUser(result.rows[0]);
}

async function verifyUser(email, password) {
    const result = await pool.query(
        "SELECT id, name, business, phone, email, role, password_hash, password_salt FROM users WHERE email = $1",
        [email]
    );
    const row = result.rows[0];
    if (!row) return null;

    const salt = Buffer.from(row.password_salt, "hex");
    const expectedHash = Buffer.from(row.password_hash, "hex");
    const actualHash = await scrypt(password, salt, expectedHash.length);
    if (actualHash.length !== expectedHash.length || !timingSafeEqual(actualHash, expectedHash)) return null;
    return publicUser(row);
}

const hashToken = token => createHash("sha256").update(token).digest("hex");

async function createSession(userId) {
    const token = randomBytes(32).toString("hex");
    await pool.query("DELETE FROM sessions WHERE expires_at <= NOW()");
    await pool.query(
        "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '7 days')",
        [hashToken(token), userId]
    );
    return token;
}

async function findSession(token) {
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
    const result = await pool.query(
        `SELECT users.id, users.name, users.business, users.phone, users.email, users.role
         FROM sessions JOIN users ON users.id = sessions.user_id
         WHERE sessions.token_hash = $1 AND sessions.expires_at > NOW()`,
        [hashToken(token)]
    );
    return result.rows[0] ? publicUser(result.rows[0]) : null;
}

async function deleteSession(token) {
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
    await pool.query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
}

function publicProduct(row) {
    const availableOn = row.available_on
        ? (typeof row.available_on === "string" ? row.available_on.slice(0, 10) : row.available_on.toISOString().slice(0, 10))
        : null;
    return {
        id: Number(row.id),
        name: row.name,
        category: row.category,
        location: row.location,
        area: row.area,
        seller: row.seller,
        sellerUserId: row.seller_user_id ? String(row.seller_user_id) : null,
        price: Number(row.price),
        stock: Number(row.stock),
        unit: row.unit,
        availableOn,
        image: row.image,
        description: row.description
    };
}

async function listProducts() {
    const result = await pool.query("SELECT * FROM products ORDER BY created_at DESC");
    return result.rows.map(publicProduct);
}

async function createProduct({ name, category, location, area, seller, sellerUserId, price, stock, unit, availableOn, image, description }) {
    const result = await pool.query(
        `INSERT INTO products
         (name, category, location, area, seller, seller_user_id, price, stock, unit, available_on, image, description)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         RETURNING *`,
        [name, category, location, area, seller, sellerUserId, price, stock, unit, availableOn, image, description]
    );
    return publicProduct(result.rows[0]);
}

async function updateProduct(id, sellerUserId, fields) {
    const result = await pool.query(
        `UPDATE products SET name=$2, category=$3, location=$4, area=$5, price=$6, stock=$7,
         unit=$8, available_on=$9, image=$10, description=$11
         WHERE id=$1 AND seller_user_id=$12 RETURNING *`,
        [id, fields.name, fields.category, fields.location, fields.area, fields.price, fields.stock,
         fields.unit, fields.availableOn, fields.image, fields.description, sellerUserId]
    );
    return result.rows[0] ? publicProduct(result.rows[0]) : null;
}

async function listOrders(user) {
    const query = user.role === "supplier"
        ? "SELECT * FROM orders WHERE seller_user_id=$1 ORDER BY created_at DESC"
        : "SELECT * FROM orders WHERE buyer_user_id=$1 ORDER BY created_at DESC";
    const result = await pool.query(query, [user.id]);
    return result.rows.map(row => ({
        id: row.id,
        productId: row.product_id ? Number(row.product_id) : null,
        product: row.product,
        seller: row.seller,
        quantity: Number(row.quantity),
        unit: row.unit,
        price: Number(row.price),
        total: Number(row.total),
        status: row.status,
        date: row.date,
        buyer: row.buyer
    }));
}

async function createOrder({ id, productId, product, seller, quantity, unit, price, total, status, date, buyer, buyerUserId, sellerUserId }) {
    await pool.query(
        `INSERT INTO orders
         (id, product_id, product, seller, quantity, unit, price, total, status, date, buyer, buyer_user_id, seller_user_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [id, productId, product, seller, quantity, unit, price, total, status, date, buyer, buyerUserId, sellerUserId]
    );
}

async function updateOrderStatus(id, sellerUserId, status) {
    const result = await pool.query(
        "UPDATE orders SET status=$3 WHERE id=$1 AND seller_user_id=$2",
        [id, sellerUserId, status]
    );
    return result.rowCount > 0;
}

async function listMessages(userId) {
    const result = await pool.query(
        "SELECT text, created_at FROM messages WHERE user_id=$1 ORDER BY created_at ASC",
        [userId]
    );
    return result.rows.map(row => ({ text: row.text, createdAt: row.created_at.toISOString() }));
}

async function createMessage(userId, text) {
    const result = await pool.query(
        "INSERT INTO messages (user_id, text) VALUES ($1,$2) RETURNING text, created_at",
        [userId, text]
    );
    return { text: result.rows[0].text, createdAt: result.rows[0].created_at.toISOString() };
}

module.exports = {
    pool,
    initializeDatabase,
    createUser,
    verifyUser,
    createSession,
    findSession,
    deleteSession,
    listProducts,
    createProduct,
    updateProduct,
    listOrders,
    createOrder,
    updateOrderStatus,
    listMessages,
    createMessage
};
