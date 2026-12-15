require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const { Category, Collection, Product } = require("../Models");

const CATEGORIES = [
    {
        name: "Eau de Parfum",
        slug: "eau-de-parfum",
        description: "Signature 50ml & 100ml Eau de Parfum sprays",
        image: "https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=85",
        isActive: true
    },
    {
        name: "Extrait de Parfum",
        slug: "extrait-de-parfum",
        description: "Rich high-concentration Extrait de Parfum sprays",
        image: "https://images.unsplash.com/photo-1615634260167-c8cdede054de?auto=format&fit=crop&w=800&q=85",
        isActive: true
    },
    {
        name: "Discovery & Gift Sets",
        slug: "gift-sets",
        description: "Curated discovery vials and luxury gifting coffrets",
        image: "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=800&q=85",
        isActive: true
    }
];

const COLLECTIONS = [
    {
        name: "Royal Collection",
        slug: "royal-collection",
        description: "Aged Assam oud and saffron luxury editions",
        image: "https://images.unsplash.com/photo-1615634260167-c8cdede054de?auto=format&fit=crop&w=800&q=85",
        isActive: true
    },
    {
        name: "Signature Line",
        slug: "signature",
        description: "Timeless everyday Aurelia signatures",
        image: "https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=800&q=85",
        isActive: true
    },
    {
        name: "Small-Batch Reserve",
        slug: "reserve",
        description: "Numbered seasonal macerations aged in small runs",
        image: "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=800&q=85",
        isActive: true
    },
    {
        name: "Botanical Collection",
        slug: "botanical",
        description: "Botanical and floral-inspired Indian compositions",
        image: "https://images.unsplash.com/photo-1588405748880-12d1d2a59f75?auto=format&fit=crop&w=800&q=85",
        isActive: true
    },
    {
        name: "Luxury Oud Reserve",
        slug: "luxury-oud",
        description: "Rare wild Assam agarwood and saffron blends",
        image: "https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=85",
        isActive: true
    }
];

const seedCatalog = async () => {
    try {
        await connectDB();

        const categoryBySlug = {};
        for (const cat of CATEGORIES) {
            const doc = await Category.findOneAndUpdate(
                { slug: cat.slug },
                { $setOnInsert: cat },
                { upsert: true, returnDocument: "after", runValidators: true }
            );
            categoryBySlug[cat.slug] = doc._id;
        }

        const collectionBySlug = {};
        for (const col of COLLECTIONS) {
            const doc = await Collection.findOneAndUpdate(
                { slug: col.slug },
                { $setOnInsert: col },
                { upsert: true, returnDocument: "after", runValidators: true }
            );
            collectionBySlug[col.slug] = doc._id;
        }

        const products = [
            {
                name: "Royal Oud",
                slug: "royal-oud",
                description:
                    "A regal woody extrait blending Kashmiri saffron, Damask rose, and aged Assam oud over warm golden amber.",
                category: categoryBySlug["extrait-de-parfum"],
                collections: [
                    collectionBySlug["royal-collection"],
                    collectionBySlug.reserve,
                    collectionBySlug["luxury-oud"]
                ],
                gender: "Unisex",
                fragranceFamily: "Woody",
                topNotes: ["Kashmiri Saffron", "Bergamot", "Pink Pepper"],
                middleNotes: ["Damask Rose", "Atlas Cedarwood"],
                baseNotes: ["Assam Oud", "Golden Amber", "Sandalwood"],
                images: [
                    "https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=900&q=85",
                    "https://images.unsplash.com/photo-1615634260167-c8cdede054de?auto=format&fit=crop&w=900&q=85"
                ],
                variants: [
                    { size: "50ml", sku: "RO-50ML", price: 149900, stock: 30 },
                    { size: "100ml", sku: "RO-100ML", price: 249900, stock: 15 }
                ],
                isFeatured: true,
                isActive: true
            },
            {
                name: "Midnight Amber",
                slug: "midnight-amber",
                description:
                    "Warm spiced cardamom and labdanum resin melting into smoked vanilla bean and Mysore sandalwood.",
                category: categoryBySlug["eau-de-parfum"],
                collections: [collectionBySlug.reserve],
                gender: "Unisex",
                fragranceFamily: "Oriental",
                topNotes: ["Green Cardamom", "Pink Pepper", "Blood Orange"],
                middleNotes: ["Labdanum", "Cinnamon Bark", "Incense"],
                baseNotes: ["Warm Amber", "Madagascar Vanilla", "Sandalwood"],
                images: [
                    "https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=900&q=85",
                    "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=900&q=85"
                ],
                variants: [
                    { size: "50ml", sku: "MA-50ML", price: 179900, stock: 22 },
                    { size: "100ml", sku: "MA-100ML", price: 299900, stock: 12 }
                ],
                isFeatured: true,
                isActive: true
            },
            {
                name: "Gulab-e-Khas",
                slug: "gulab-e-khas",
                description:
                    "Dewy Kannauj rose petals layered with night-blooming mogra jasmine and soft white musk.",
                category: categoryBySlug["eau-de-parfum"],
                collections: [
                    collectionBySlug.signature,
                    collectionBySlug["royal-collection"],
                    collectionBySlug.botanical
                ],
                gender: "Women",
                fragranceFamily: "Floral",
                topNotes: ["Mandarin Zest", "White Peach"],
                middleNotes: ["Kannauj Rose", "Mogra Jasmine", "Peony"],
                baseNotes: ["White Musk", "Cashmere Wood", "Benzoin"],
                images: [
                    "https://images.unsplash.com/photo-1563170351-be82bc888aa4?auto=format&fit=crop&w=900&q=85",
                    "https://images.unsplash.com/photo-1588405748880-12d1d2a59f75?auto=format&fit=crop&w=900&q=85"
                ],
                variants: [
                    { size: "50ml", sku: "GK-50ML", price: 129900, stock: 25 },
                    { size: "100ml", sku: "GK-100ML", price: 219900, stock: 14 }
                ],
                isFeatured: true,
                isActive: true
            },
            {
                name: "Cedar & Bergamot",
                slug: "cedar-bergamot",
                description:
                    "Crisp Calabrian bergamot and crushed coriander over smoky Himalayan cedar and vetiver.",
                category: categoryBySlug["eau-de-parfum"],
                collections: [collectionBySlug.signature],
                gender: "Men",
                fragranceFamily: "Fresh",
                topNotes: ["Bergamot", "Crushed Lemon", "Coriander"],
                middleNotes: ["Clary Sage", "Geranium", "Black Tea"],
                baseNotes: ["Himalayan Cedar", "Haitian Vetiver", "Oakmoss"],
                images: [
                    "https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=900&q=85",
                    "https://images.unsplash.com/photo-1590736704728-f4730bb30770?auto=format&fit=crop&w=900&q=85"
                ],
                variants: [
                    { size: "50ml", sku: "CB-50ML", price: 119900, stock: 30 },
                    { size: "100ml", sku: "CB-100ML", price: 199900, stock: 18 }
                ],
                isFeatured: true,
                isActive: true
            },
            {
                name: "Saffron Velvet",
                slug: "saffron-velvet",
                description:
                    "Opulent saffron threads and roasted tonka bean wrapped in suede leather and ambergris accord.",
                category: categoryBySlug["eau-de-parfum"],
                collections: [collectionBySlug["royal-collection"]],
                gender: "Unisex",
                fragranceFamily: "Oriental",
                topNotes: ["Saffron", "Nutmeg"],
                middleNotes: ["Turkish Rose", "Roasted Tonka"],
                baseNotes: ["Suede Leather", "Ambergris", "Patchouli"],
                images: [
                    "https://images.unsplash.com/photo-1615634260167-c8cdede054de?auto=format&fit=crop&w=900&q=85",
                    "https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=900&q=85"
                ],
                variants: [
                    { size: "50ml", sku: "SV-50ML", price: 189900, stock: 16 },
                    { size: "100ml", sku: "SV-100ML", price: 319900, stock: 10 }
                ],
                isFeatured: false,
                isActive: true
            },
            {
                name: "Mogra Twilight",
                slug: "mogra-twilight",
                description:
                    "Intoxicating Indian jasmine sambac balanced with creamy tuberose and golden sandalwood.",
                category: categoryBySlug["eau-de-parfum"],
                collections: [collectionBySlug.signature, collectionBySlug.botanical],
                gender: "Women",
                fragranceFamily: "Floral",
                topNotes: ["Neroli", "Pear Blossom"],
                middleNotes: ["Mogra Jasmine", "Tuberose", "Ylang-Ylang"],
                baseNotes: ["Creamy Sandalwood", "Vanilla Orchid"],
                images: [
                    "https://images.unsplash.com/photo-1588405748880-12d1d2a59f75?auto=format&fit=crop&w=900&q=85",
                    "https://images.unsplash.com/photo-1563170351-be82bc888aa4?auto=format&fit=crop&w=900&q=85"
                ],
                variants: [
                    { size: "50ml", sku: "MT-50ML", price: 149900, stock: 20 },
                    { size: "100ml", sku: "MT-100ML", price: 249900, stock: 12 }
                ],
                isFeatured: false,
                isActive: true
            },
            {
                name: "Smoked Vetiver",
                slug: "smoked-vetiver",
                description:
                    "Earthy North Indian khus roots charred over dry cedar, black pepper, and dark patchouli.",
                category: categoryBySlug["eau-de-parfum"],
                collections: [collectionBySlug.reserve],
                gender: "Men",
                fragranceFamily: "Woody",
                topNotes: ["Black Pepper", "Grapefruit Peel"],
                middleNotes: ["Roasted Khus", "Cypress"],
                baseNotes: ["Charred Cedar", "Dark Patchouli", "Guaiac Wood"],
                images: [
                    "https://images.unsplash.com/photo-1590736704728-f4730bb30770?auto=format&fit=crop&w=900&q=85",
                    "https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=900&q=85"
                ],
                variants: [
                    { size: "50ml", sku: "SMV-50ML", price: 159900, stock: 18 },
                    { size: "100ml", sku: "SMV-100ML", price: 269900, stock: 9 }
                ],
                isFeatured: false,
                isActive: true
            },
            {
                name: "White Musk Elixir",
                slug: "white-musk-elixir",
                description:
                    "Weightless skin-scent blending clean white musk, iris butter, and warm cashmere woods.",
                category: categoryBySlug["eau-de-parfum"],
                collections: [collectionBySlug.signature],
                gender: "Unisex",
                fragranceFamily: "Musk",
                topNotes: ["Aldehydes", "White Tea"],
                middleNotes: ["Iris Butter", "Ambrette Seed"],
                baseNotes: ["White Musk", "Cashmere Wood", "Soft Amber"],
                images: [
                    "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=900&q=85",
                    "https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=900&q=85"
                ],
                variants: [
                    { size: "50ml", sku: "WME-50ML", price: 139900, stock: 24 },
                    { size: "100ml", sku: "WME-100ML", price: 229900, stock: 15 }
                ],
                isFeatured: false,
                isActive: true
            },
            {
                name: "Assam Agarwood Noir",
                slug: "assam-agarwood-noir",
                description:
                    "Deep wild-harvested Assam oud macerated in oak casks with black cardamom, labdanum, and smoked birch.",
                category: categoryBySlug["extrait-de-parfum"],
                collections: [
                    collectionBySlug["royal-collection"],
                    collectionBySlug.reserve,
                    collectionBySlug["luxury-oud"]
                ],
                gender: "Unisex",
                fragranceFamily: "Woody",
                topNotes: ["Black Cardamom", "Nutmeg"],
                middleNotes: ["Wild Assam Oud", "Turkish Rose"],
                baseNotes: ["Smoked Birch", "Labdanum", "Ambergris"],
                images: [
                    "https://images.unsplash.com/photo-1615634260167-c8cdede054de?auto=format&fit=crop&w=900&q=85",
                    "https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=900&q=85"
                ],
                variants: [
                    { size: "15ml", sku: "AAN-15ML", price: 89900, stock: 25 },
                    { size: "50ml", sku: "AAN-50ML", price: 249900, stock: 14 },
                    { size: "100ml", sku: "AAN-100ML", price: 399900, stock: 8 }
                ],
                isFeatured: true,
                isActive: true
            },
            {
                name: "Cardamom & Vanilla Chai",
                slug: "cardamom-vanilla-chai",
                description:
                    "Cozy gourmand extrait of roasted Madagascar vanilla bean, crushed green elaichi, and caramelized tonka.",
                category: categoryBySlug["extrait-de-parfum"],
                collections: [collectionBySlug.signature],
                gender: "Women",
                fragranceFamily: "Gourmand",
                topNotes: ["Green Cardamom", "Cinnamon Leaf"],
                middleNotes: ["Black Tea", "Almond Milk"],
                baseNotes: ["Madagascar Vanilla", "Tonka Bean", "Benzoin"],
                images: [
                    "https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=900&q=85",
                    "https://images.unsplash.com/photo-1563170351-be82bc888aa4?auto=format&fit=crop&w=900&q=85"
                ],
                variants: [
                    { size: "50ml", sku: "CVC-50ML", price: 139900, stock: 22 },
                    { size: "100ml", sku: "CVC-100ML", price: 229900, stock: 10 }
                ],
                isFeatured: false,
                isActive: true
            },
            {
                name: "Atelier Discovery Set (5 Vials)",
                slug: "atelier-discovery-set",
                description:
                    "Five 2ml Eau de Parfum spray vials featuring Royal Oud, Midnight Amber, Gulab-e-Khas, Cedar & Bergamot, and Mogra Twilight.",
                category: categoryBySlug["gift-sets"],
                collections: [collectionBySlug.signature, collectionBySlug["royal-collection"]],
                gender: "Unisex",
                fragranceFamily: "Oriental",
                topNotes: ["Saffron", "Bergamot", "Mandarin"],
                middleNotes: ["Kannauj Rose", "Mogra Jasmine", "Cardamom"],
                baseNotes: ["Assam Oud", "Sandalwood", "Amber"],
                images: [
                    "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?auto=format&fit=crop&w=900&q=85",
                    "https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=900&q=85"
                ],
                variants: [
                    { size: "5 × 2ml Set", sku: "ADS-10ML", price: 49900, stock: 50 },
                    { size: "5 × 5ml Coffret", sku: "ADS-25ML", price: 109900, stock: 25 }
                ],
                isFeatured: false,
                isActive: true
            }
        ];

        for (const prod of products) {
            await Product.findOneAndUpdate(
                { slug: prod.slug },
                { $setOnInsert: prod },
                { upsert: true, returnDocument: "after", runValidators: true }
            );
        }

        console.log(
            `Synchronized seedCatalog non-destructively (${CATEGORIES.length} categories, ${COLLECTIONS.length} collections, ${products.length} products).`
        );
        await mongoose.disconnect();
        process.exit(0);
    } catch (error) {
        console.error("Catalog seed failed:", error.message);
        await mongoose.disconnect().catch(() => {});
        process.exit(1);
    }
};

seedCatalog();
