require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const connectDB = require("../config/db");
const User = require("../Models/user");

/**
 * Idempotent CLI script to seed the initial administrator account.
 * Reads ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD from Backend/.env.
 */
const seedAdmin = async () => {
    try {
        const adminName = process.env.ADMIN_NAME;
        const adminEmail = process.env.ADMIN_EMAIL;
        const adminPassword = process.env.ADMIN_PASSWORD;

        if (!adminName || !adminEmail || !adminPassword) {
            console.error("ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD must be set in .env");
            process.exit(1);
        }

        if (String(adminPassword).length < 6) {
            console.error("ADMIN_PASSWORD must be at least 6 characters");
            process.exit(1);
        }

        await connectDB();

        const existingAdmin = await User.findOne({ role: "admin" });
        if (existingAdmin) {
            console.log("An admin account already exists. Skipping seed.");
            await mongoose.disconnect();
            process.exit(0);
        }

        const normalizedEmail = String(adminEmail).trim().toLowerCase();
        const existingByEmail = await User.findOne({ email: normalizedEmail });
        if (existingByEmail) {
            console.error("A non-admin user already exists with ADMIN_EMAIL. Aborting seed.");
            await mongoose.disconnect();
            process.exit(1);
        }

        const hashedPassword = await bcrypt.hash(String(adminPassword), 10);

        await User.create({
            name: String(adminName).trim(),
            email: normalizedEmail,
            password: hashedPassword,
            role: "admin",
            isActive: true
        });

        console.log("Initial admin account created successfully.");
        await mongoose.disconnect();
        process.exit(0);
    } catch (error) {
        console.error("Admin seed failed:", error.message);
        await mongoose.disconnect().catch(() => {});
        process.exit(1);
    }
};

seedAdmin();
