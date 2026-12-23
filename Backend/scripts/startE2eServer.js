require("dotenv").config();
const bcrypt = require("bcryptjs");
const Category = require("../Models/category");
const Product = require("../Models/product");
const StoreSettings = require("../Models/storeSettings");
const User = require("../Models/user");

const testUri = (process.env.TEST_MONGO_URI || "").trim();
const devUri = (process.env.MONGO_URI || "").trim();

if (!testUri) {
    console.error("E2E server blocked: TEST_MONGO_URI must be set in Backend/.env or environment.");
    process.exit(1);
}

if (testUri === devUri) {
    console.error("E2E server blocked: TEST_MONGO_URI must differ from MONGO_URI to protect development data.");
    process.exit(1);
}

// Force isolated test database and dedicated E2E port before importing server.js
process.env.MONGO_URI = testUri;
process.env.NODE_ENV = "test";
process.env.PORT = process.env.E2E_BACKEND_PORT || "5055";
process.env.CORS_ORIGINS = process.env.E2E_CORS_ORIGINS || "http://localhost:5174";
process.env.FRONTEND_URL = process.env.E2E_FRONTEND_URL || "http://localhost:5174";
process.env.E2E_GENERAL_RATE_LIMIT_MAX = process.env.E2E_GENERAL_RATE_LIMIT_MAX || "2000";

const { startServer } = require("../server");

async function seedMinimalE2eFixtures() {
    await StoreSettings.updateOne(
        { key: "global" },
        {
            $setOnInsert: {
                key: "global",
                defaultShippingCharge: 4900,
                freeShippingThreshold: 99900,
                codEnabled: true,
                storeName: "Aurelia E2E"
            }
        },
        { upsert: true }
    );

    const category = await Category.findOneAndUpdate(
        { slug: "e2e-eau-de-parfum" },
        {
            $setOnInsert: {
                name: "Eau de Parfum",
                slug: "e2e-eau-de-parfum",
                description: "E2E test fixture category",
                isActive: true
            }
        },
        { upsert: true, returnDocument: "after" }
    );

    const activeProducts = await Product.countDocuments({ isActive: true });
    if (activeProducts === 0) {
        await Product.findOneAndUpdate(
            { slug: "e2e-royal-oud" },
            {
                $setOnInsert: {
                    name: "E2E Royal Oud",
                    slug: "e2e-royal-oud",
                    description: "Isolated E2E test fragrance fixture.",
                    category: category._id,
                    gender: "Unisex",
                    fragranceFamily: "Woody",
                    images: [],
                    variants: [
                        { size: "50ml", sku: "E2E-RO-50", price: 149900, stock: 10 }
                    ],
                    isFeatured: true,
                    isActive: true
                }
            },
            { upsert: true, returnDocument: "after" }
        );
    }

    // Ensure the homepage & navbar Discovery Set fixture exists in perfume_store_test
    await Product.findOneAndUpdate(
        { slug: "atelier-discovery-set" },
        {
            $setOnInsert: {
                name: "Atelier Discovery Set",
                slug: "atelier-discovery-set",
                description: "Five 2ml signature Aurelia extracts for E2E storefront verification.",
                category: category._id,
                gender: "Unisex",
                fragranceFamily: "Woody",
                images: [],
                variants: [
                    { size: "5 x 2ml", sku: "E2E-ADS-5X2", price: 49900, stock: 25 }
                ],
                isFeatured: false,
                isActive: true
            }
        },
        { upsert: true, returnDocument: "after" }
    );

    const e2eAdminEmail = (process.env.E2E_ADMIN_EMAIL || "").trim().toLowerCase();
    const e2eAdminPassword = (process.env.E2E_ADMIN_PASSWORD || "").trim();
    if (e2eAdminEmail && e2eAdminPassword) {
        const existingAdmin = await User.findOne({ email: e2eAdminEmail });
        if (!existingAdmin) {
            await User.create({
                name: "E2E Admin",
                email: e2eAdminEmail,
                password: await bcrypt.hash(e2eAdminPassword, 10),
                role: "admin",
                isActive: true
            });
        }
    }
}

(async () => {
    await startServer();
    await seedMinimalE2eFixtures();
})();
