# AURELIA — Maison de Parfum

> **Project Status:** 🚧 **In Development (Not Finished)** — Core storefront, admin console, and backend APIs are built; live payment gateway testing, shipment carrier integration, and upcoming features (Scent Exchange dynamic pricing) are still in progress.

A single-brand, direct-to-customer luxury **Perfume E-Commerce Platform** tailored for **India** (INR `₹` pricing, Razorpay & Cash on Delivery), built with the **MERN Stack**.

---

## Aim of the Project

To design and develop a secure, scalable, and production-ready single-brand perfume e-commerce website that allows customers to explore, search, filter, and purchase fragrances online under one luxury brand identity (**AURELIA**).

- **Customer Experience:** Secure registration and login, editorial storefront, multi-filter catalog browsing, detailed fragrance profiles (variants, sizes, olfactory notes), persistent shopping cart, wishlist, checkout with **Razorpay** and **Cash on Delivery (COD)**, order tracking, and verified-buyer reviews.
- **Store Administration:** A dedicated Admin Dashboard to manage products, variant inventory, categories, collections, customers, orders, refunds, discount coupons, store settings, and homepage content.
- **Design Philosophy:** Responsive, modern luxury-oriented UI crafted with warm ivory, deep charcoal, and champagne gold accents across desktop, tablet, and mobile devices.

---

## Technology Stack

### Frontend
- **React.js 19** (with **Vite 8**)
- **Tailwind CSS v4** (`@tailwindcss/vite`)
- **Framer Motion** (parallax, scroll reveals, mega-menus, and drawer animations)
- **React Router DOM**
- **Axios** & **Lucide React**

### Backend & Database
- **Node.js** & **Express.js 5**
- **MongoDB Atlas** with **Mongoose 9** (including multi-document transactions & partial unique indexes)

### Security, Payments & Media
- **Authentication & Security:** JWT (with `tokenVersion` revocation), `bcryptjs`, `express-rate-limit`, SHA-256 hashed reset & unsubscribe tokens
- **Payment Gateway:** **Razorpay** (server-side HMAC verification, raw-body webhooks, idempotent refunds) & **Cash on Delivery (COD)**
- **Image Storage:** **Cloudinary** (signed client-side uploads)
- **Email:** **Nodemailer**
- **Version Control:** Git & GitHub

---

## Current Development Progress

- **Backend (`Backend/`):**
  - 18 Mongoose models (`User`, `Product`, `Category`, `Collection`, `Cart`, `Wishlist`, `Order`, `Review`, `Coupon`, `Counter`, `CouponUsage`, `PaymentAnomaly`, `WebhookEvent`, `SiteContent`, `StoreSettings`, `ContactMessage`, `NewsletterSubscriber`, `StockAlert`).
  - REST APIs for Auth, Products, Categories, Collections, Cart, Wishlist, Orders, Payments, Reviews, Coupons, Admin Dashboard/Users/Content/Settings, and Stock Alerts.
  - Transactional email service (`Nodemailer` + DNS MX domain validation) for welcome, order confirmation, status/cancellation updates, password reset, restock alerts (`Notify Me`), contact acknowledgment, and newsletter.
  - Background workers for unpaid order expiry, durable webhook processing, and refund recovery.
- **Frontend (`frontend/`):**
  - ✅ **Auth & Account:** Split-screen Sign In / Sign Up, Forgot & Reset Password, Account profile & Indian address book.
  - ✅ **Navigation & Discovery:** Mega-Menu Navbar (`Fragrances`, `Collections`, `Gift Sets`, `Scent Exchange`), Slide-Over Cart Drawer, Wishlist.
  - ✅ **Home Page:** Dynamic multi-banner hero slider, announcement bar, live categories, Best Sellers, Scent Families, Discovery section, Scent Exchange teaser, and newsletter.
  - ✅ **Shop & Product Details:** URL-synced multi-filter Shop page, Product Detail Page with variant selector, `Notify Me` restock alerts, and Verified Buyer Reviews.
  - ✅ **Cart, Checkout & Orders:** Cart page, Checkout with India PIN auto-lookup, Coupon picker, COD & Razorpay UI, My Orders dashboard (`/orders`), and Order Details & Tracking (`/orders/:orderId`).
  - ✅ **Admin Console (`/admin/*`):** Dashboard, Products & Variant Stock, Categories, Collections, Orders & Refunds, Customers, Coupons, Reviews, Store Settings, and Homepage Content manager.
  - 🚧 *Pending / In Progress:* Live Razorpay gateway end-to-end verification, courier shipment tracking & PDF invoices, **Aurelia Scent Exchange** (dynamic pricing engine), and final production deployment.

---

## Project Structure

```text
fragrance-store/
├── Backend/                 # Express 5 API server, Mongoose models, services & workers
├── frontend/                # React 19 + Tailwind CSS v4 + Framer Motion client
├── .gitignore
└── README.md
```

---

## Local Setup

### 1. Backend
```bash
cd Backend
npm install
# Configure Backend/.env using Backend/.env.example
node scripts/seedAdmin.js
npm run dev
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
