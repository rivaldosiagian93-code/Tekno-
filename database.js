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
    await pool.query("ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check");
    await pool.query("ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('buyer', 'supplier', 'admin'))");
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
            payment_status TEXT NOT NULL DEFAULT 'Belum dibayar',
            date TEXT NOT NULL,
            buyer TEXT NOT NULL,
            buyer_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            seller_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    await pool.query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'Tidak tercatat'");
    await pool.query("UPDATE orders SET payment_status='Dibayar' WHERE payment_status='Dibayar (simulasi)'");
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
            ('Sayuran segar','Sayuran','Kabupaten Toba','Siantar Narumonda','Koperasi Tani Narumonda',8000,80,'kg','2026-11-26','https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=850&q=80','Aneka sayuran hijau lokal.')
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
        paymentStatus: row.payment_status,
        date: row.date,
        buyer: row.buyer
    }));
}

async function getAdminOverview() {
    const [userResult, orderResult, productCountResult] = await Promise.all([
        pool.query(
            `SELECT id, name, business, phone, email, role, created_at
             FROM users
             ORDER BY created_at DESC`
        ),
        pool.query(
            `SELECT orders.id, orders.product, orders.seller, orders.quantity, orders.unit, orders.price, orders.total,
                    orders.status, orders.payment_status, orders.date, orders.created_at,
                    buyers.id AS buyer_user_id, buyers.name AS buyer_name, buyers.business AS buyer_business,
                    buyers.email AS buyer_email,
                    suppliers.id AS seller_user_id, suppliers.name AS seller_name,
                    suppliers.business AS seller_business, suppliers.email AS seller_email
             FROM orders
             JOIN users AS buyers ON buyers.id = orders.buyer_user_id
             LEFT JOIN users AS suppliers ON suppliers.id = orders.seller_user_id
             ORDER BY orders.created_at DESC`
        ),
        pool.query("SELECT COUNT(*)::INTEGER AS count FROM products")
    ]);

    const users = userResult.rows.map(row => ({
        id: String(row.id),
        name: row.name,
        business: row.business,
        phone: row.phone,
        email: row.email,
        role: row.role,
        createdAt: row.created_at.toISOString()
    }));
    const orders = orderResult.rows.map(row => ({
        id: row.id,
        product: row.product,
        quantity: Number(row.quantity),
        unit: row.unit,
        price: Number(row.price),
        total: Number(row.total),
        status: row.status,
        paymentStatus: row.payment_status,
        date: row.date,
        createdAt: row.created_at.toISOString(),
        buyerUserId: String(row.buyer_user_id),
        buyerName: row.buyer_business || row.buyer_name,
        buyerEmail: row.buyer_email,
        sellerUserId: row.seller_user_id ? String(row.seller_user_id) : null,
        sellerName: row.seller_business || row.seller_name || row.seller,
        sellerEmail: row.seller_email || ""
    }));

    return {
        users,
        orders,
        stats: {
            totalUsers: users.length,
            buyers: users.filter(user => user.role === "buyer").length,
            suppliers: users.filter(user => user.role === "supplier").length,
            totalProducts: productCountResult.rows[0].count,
            totalOrders: orders.length,
            completedOrders: orders.filter(order => order.status === "Selesai").length,
            completedSales: orders
                .filter(order => order.status === "Selesai")
                .reduce((sum, order) => sum + order.total, 0)
        }
    };
}

function orderError(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
}

async function createOrder({ id, productId, quantity, date, buyer, buyerUserId, sellerUserId }) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const productResult = await client.query(
            "SELECT id, name, seller, seller_user_id, price, stock, unit FROM products WHERE id=$1 FOR SHARE",
            [productId]
        );
        const product = productResult.rows[0];
        if (!product) throw orderError("ORDER_PRODUCT_NOT_FOUND", "Produk tidak ditemukan.");
        if (!product.seller_user_id || String(product.seller_user_id) !== String(sellerUserId)) {
            throw orderError("ORDER_SELLER_UNAVAILABLE", "Produk ini belum terhubung ke akun pemasok aktif dan belum dapat dipesan.");
        }
        if (Number(product.stock) < quantity) {
            throw orderError("ORDER_STOCK_UNAVAILABLE", "Stok produk tidak mencukupi.");
        }

        const price = Number(product.price);
        await client.query(
            `INSERT INTO orders
             (id, product_id, product, seller, quantity, unit, price, total, status, payment_status, date, buyer, buyer_user_id, seller_user_id)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
            [id, product.id, product.name, product.seller, quantity, product.unit, price,
                quantity * price, "Menunggu pembayaran", "Belum dibayar", date, buyer, buyerUserId, product.seller_user_id]
        );
        await client.query("COMMIT");
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

async function updateOrderStatus(id, user, status) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const orderResult = await client.query("SELECT * FROM orders WHERE id=$1 FOR UPDATE", [id]);
        const order = orderResult.rows[0];
        if (!order) {
            await client.query("ROLLBACK");
            return false;
        }

        if (user.role === "buyer" && status === "Dibayar"
            && String(order.buyer_user_id) === String(user.id)
            && order.status === "Menunggu pembayaran"
            && order.payment_status === "Belum dibayar") {
            await client.query(
                "UPDATE orders SET status='Menunggu konfirmasi', payment_status='Dibayar' WHERE id=$1",
                [id]
            );
            await client.query("COMMIT");
            return true;
        } else if (user.role === "supplier" && status === "Dikonfirmasi"
            && String(order.seller_user_id) === String(user.id)
            && order.status === "Menunggu konfirmasi"
            && order.payment_status !== "Belum dibayar") {
            const stockResult = await client.query(
                "UPDATE products SET stock=stock-$2 WHERE id=$1 AND stock >= $2 RETURNING id",
                [order.product_id, order.quantity]
            );
            if (!stockResult.rowCount) {
                throw orderError("ORDER_STOCK_UNAVAILABLE", "Stok sudah tidak mencukupi untuk mengonfirmasi pesanan ini.");
            }
        } else if (user.role !== "buyer" || status !== "Selesai"
            || String(order.buyer_user_id) !== String(user.id)
            || order.status !== "Dikonfirmasi"
            || order.payment_status === "Belum dibayar") {
            await client.query("ROLLBACK");
            return false;
        }

        await client.query("UPDATE orders SET status=$2 WHERE id=$1", [id, status]);
        await client.query("COMMIT");
        return true;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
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
    getAdminOverview,
    createOrder,
    updateOrderStatus,
    listMessages,
    createMessage
};
