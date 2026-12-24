/* global process */
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "../../../Backend");
const requireFromBackend = createRequire(path.join(backendRoot, "package.json"));

const dotenv = requireFromBackend("dotenv");
const mongoose = requireFromBackend("mongoose");
const bcrypt = requireFromBackend("bcryptjs");
const jwt = requireFromBackend("jsonwebtoken");

dotenv.config({ path: path.join(backendRoot, ".env") });

const User = requireFromBackend("./Models/user");
const Category = requireFromBackend("./Models/category");
const Collection = requireFromBackend("./Models/collection");
const Product = requireFromBackend("./Models/product");
const Coupon = requireFromBackend("./Models/coupon");
const CouponUsage = requireFromBackend("./Models/couponUsage");
const Cart = requireFromBackend("./Models/cart");
const Wishlist = requireFromBackend("./Models/wishlist");
const Order = requireFromBackend("./Models/order");

let connected = false;

export async function connectE2eDb() {
    if (connected && mongoose.connection.readyState === 1) {
        return;
    }
    const testUri = (process.env.TEST_MONGO_URI || "").trim();
    const devUri = (process.env.MONGO_URI || "").trim();

    if (!testUri) {
        throw new Error("E2E DB helper blocked: TEST_MONGO_URI must be set.");
    }
    if (testUri === devUri) {
        throw new Error("E2E DB helper blocked: TEST_MONGO_URI must differ from MONGO_URI.");
    }

    await mongoose.connect(testUri);
    if (mongoose.connection.name === "test") {
        await mongoose.disconnect();
        throw new Error("E2E DB helper blocked: refused to connect to development 'test' database.");
    }
    connected = true;
}

export async function disconnectE2eDb() {
    if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
        connected = false;
    }
}

export async function ensureE2eCatalogFixtures() {
    await connectE2eDb();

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

    const royalOud = await Product.findOneAndUpdate(
        { slug: "e2e-royal-oud" },
        {
            $set: {
                name: "E2E Royal Oud",
                slug: "e2e-royal-oud",
                description: "Isolated E2E test woody extrait.",
                category: category._id,
                gender: "Unisex",
                fragranceFamily: "Woody",
                images: [],
                variants: [
                    { size: "50ml", sku: "E2E-RO-50", price: 149900, stock: 25 },
                    { size: "100ml", sku: "E2E-RO-100", price: 249900, stock: 15 }
                ],
                isFeatured: true,
                isActive: true
            }
        },
        { upsert: true, returnDocument: "after" }
    );

    const velvetMist = await Product.findOneAndUpdate(
        { slug: "e2e-velvet-mist" },
        {
            $set: {
                name: "E2E Velvet Mist",
                slug: "e2e-velvet-mist",
                description: "Isolated E2E test floral parfum.",
                category: category._id,
                gender: "Women",
                fragranceFamily: "Floral",
                images: [],
                variants: [
                    { size: "15ml", sku: "E2E-VM-15", price: 59900, stock: 25 }
                ],
                isFeatured: false,
                isActive: true
            }
        },
        { upsert: true, returnDocument: "after" }
    );

    return { category, royalOud, velvetMist };
}

export async function createE2eCustomer({ name, email, password = "E2ePass@123" }) {
    await connectE2eDb();
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
        name,
        email: email.toLowerCase(),
        password: hashedPassword,
        phone: "9876543210",
        role: "customer",
        isActive: true
    });
    const token = jwt.sign(
        { id: user._id, tokenVersion: user.tokenVersion ?? 0 },
        process.env.JWT_SECRET,
        { expiresIn: "1h" }
    );
    return { user, token, password };
}

export function signExpiredJwt({ userId, role = "customer", tokenVersion = 0 }) {
    return jwt.sign(
        { id: userId, role, tokenVersion },
        process.env.JWT_SECRET,
        { expiresIn: "-10s" }
    );
}

export async function getE2eAdminSession() {
    await connectE2eDb();
    const email = (process.env.E2E_ADMIN_EMAIL || "").trim().toLowerCase();
    const password = (process.env.E2E_ADMIN_PASSWORD || "").trim();
    if (!email || !password) {
        throw new Error("E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD must be set for admin E2E tests.");
    }
    let admin = await User.findOne({ email });
    if (!admin) {
        admin = await User.create({
            name: "E2E Admin",
            email,
            password: await bcrypt.hash(password, 10),
            role: "admin",
            isActive: true
        });
    }
    const token = jwt.sign(
        { id: admin._id, role: admin.role, tokenVersion: admin.tokenVersion ?? 0 },
        process.env.JWT_SECRET,
        { expiresIn: "1h" }
    );
    return { admin, token, email, password };
}

export async function createE2eCoupon({
    code,
    discountType = "percentage",
    discountValue = 10,
    minimumOrderAmount = 0,
    maxDiscount = 50000,
    startDate = new Date(Date.now() - 60 * 60 * 1000),
    expiryDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    isActive = true
}) {
    await connectE2eDb();
    return Coupon.create({
        code: code.toUpperCase(),
        discountType,
        discountValue,
        minimumOrderAmount,
        maxDiscount,
        startDate,
        expiryDate,
        isActive
    });
}

export async function createE2eOrder({
    userId,
    product,
    orderNumber,
    orderStatus = "Confirmed",
    paymentMethod = "COD",
    paymentStatus = "Pending"
}) {
    await connectE2eDb();
    const variant = product.variants[0];
    return Order.create({
        orderNumber,
        user: userId,
        items: [
            {
                product: product._id,
                variantId: variant._id,
                productName: product.name,
                size: variant.size,
                sku: variant.sku,
                unitPrice: variant.price,
                quantity: 1,
                totalPrice: variant.price
            }
        ],
        shippingAddress: {
            fullName: "E2E Customer",
            phone: "9876543210",
            addressLine1: "42 MG Road",
            city: "Mumbai",
            state: "Maharashtra",
            postalCode: "400001",
            country: "India"
        },
        subtotal: variant.price,
        discount: 0,
        shippingCharge: 0,
        totalAmount: variant.price,
        orderStatus,
        paymentMethod,
        paymentStatus
    });
}

export async function cleanupE2eRecords({
    userIds = [],
    emails = [],
    couponIds = [],
    orderNumbers = [],
    productIds = [],
    categoryIds = [],
    collectionIds = []
} = {}) {
    await connectE2eDb();

    if (emails.length > 0) {
        const matchedUsers = await User.find({
            email: { $in: emails.map((e) => e.toLowerCase()) }
        }).select("_id");
        for (const u of matchedUsers) {
            userIds.push(u._id);
        }
    }

    if (userIds.length > 0) {
        await Cart.deleteMany({ user: { $in: userIds } });
        await Wishlist.deleteMany({ user: { $in: userIds } });
        await CouponUsage.deleteMany({ user: { $in: userIds } });
        await Order.deleteMany({ user: { $in: userIds } });
        await User.deleteMany({ _id: { $in: userIds } });
    }

    if (orderNumbers.length > 0) {
        await Order.deleteMany({ orderNumber: { $in: orderNumbers } });
    }

    if (couponIds.length > 0) {
        await CouponUsage.deleteMany({ coupon: { $in: couponIds } });
        await Coupon.deleteMany({ _id: { $in: couponIds } });
    }

    if (productIds.length > 0) {
        await Product.deleteMany({ _id: { $in: productIds } });
    }

    if (categoryIds.length > 0) {
        await Category.deleteMany({ _id: { $in: categoryIds } });
    }

    if (collectionIds.length > 0) {
        await Collection.deleteMany({ _id: { $in: collectionIds } });
    }
}
