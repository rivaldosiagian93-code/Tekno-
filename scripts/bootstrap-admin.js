async function bootstrap() {
    const email = String(process.env.SUPER_ADMIN_EMAIL || "").trim().toLowerCase();
    const password = String(process.env.SUPER_ADMIN_INITIAL_PASSWORD || "");
    const databaseUrl = String(process.env.DATABASE_URL || "").trim();

    if (!email) throw new Error("SUPER_ADMIN_EMAIL belum diatur.");
    if (password.length < 12) throw new Error("SUPER_ADMIN_INITIAL_PASSWORD minimal 12 karakter.");
    if (!databaseUrl) throw new Error("DATABASE_URL belum diatur.");

    const {
        pool,
        initializeDatabase
    } = require("../database");

    await initializeDatabase();
    const result = await pool.query(
        "SELECT id, email, role, active FROM users WHERE email=$1",
        [email]
    );

    if (!result.rows[0]) {
        throw new Error("Akun super administrator tidak berhasil dibuat. Periksa database dan konfigurasi.");
    }

    console.log(`Bootstrap selesai: ${result.rows[0].email} (${result.rows[0].role}, active=${result.rows[0].active}).`);
    await pool.end();
}

bootstrap().catch(error => {
    console.error(error.message);
    process.exit(1);
});
