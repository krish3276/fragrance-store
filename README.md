# AURELIA — Maison de Parfum

> **Project Status:** 🚧 **In Development** — Backend APIs complete; Frontend storefront & admin dashboard actively being built.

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
  - 17 Mongoose models (`User`, `Product`, `Category`, `Collection`, `Cart`, `Wishlist`, `Order`, `Review`, `Coupon`, `Counter`, `CouponUsage`, `PaymentAnomaly`, `WebhookEvent`, `SiteContent`, `StoreSettings`, `ContactMessage`, `NewsletterSubscriber`).
  - All 13 API modules implemented per [API_DOCUMENTATION_V17.md](Backend/API_DOCUMENTATION_V17.md).
  - Background workers for unpaid order expiry, durable webhook processing, and refund recovery.
- **Frontend (`frontend/`):**
  - ✅ Luxury **Sign In / Create Account** split-screen auth (`AuthPage.jsx`)
  - ✅ **Mega-Menu Navbar** (`Fragrances`, `Collections`, `Gift Sets`, `Our Atelier`) & **Slide-Over Cart Drawer**
  - ✅ Animated **Home Page** (sunlit parallax hero, bundle offers, categories, best sellers, scent families, atelier story, reviews, newsletter)
  - ✅ **Collection / Catalog Page** with URL-synced filters, variant quick-select, and pagination
  - 🚧 *Up Next:* Product Detail Page (notes pyramid & verified reviews), Checkout & Razorpay flow, Customer Orders/Account, and Admin Dashboard.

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
