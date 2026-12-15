require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const { Category, Collection, Product } = require("../Models");

const FINAL_CATEGORIES = [
    {
        name: "Eau de Parfum",
        slug: "eau-de-parfum",
        description: "Signature 50ml & 100ml Eau de Parfum sprays",
        isActive: true
    },
    {
        name: "Extrait de Parfum",
        slug: "extrait-de-parfum",
        description: "Rich high-concentration Extrait de Parfum sprays",
        isActive: true
    },
    {
        name: "Discovery & Gift Sets",
        slug: "gift-sets",
        description: "Curated discovery vials and luxury gifting coffrets",
        isActive: true
    }
];

const FINAL_COLLECTIONS = [
    {
        name: "Royal Collection",
        slug: "royal-collection",
        description: "Aged Assam oud and saffron luxury editions",
        isActive: true
    },
    {
        name: "Signature Line",
        slug: "signature",
        description: "Timeless everyday Aurelia signatures",
        isActive: true
    },
    {
        name: "Small-Batch Reserve",
        slug: "reserve",
        description: "Numbered seasonal macerations aged in small runs",
        isActive: true
    },
    {
        name: "Botanical Collection",
        slug: "botanical",
        description: "Botanical and floral-inspired Indian compositions",
        isActive: true
    },
    {
        name: "Luxury Oud Reserve",
        slug: "luxury-oud",
        description: "Rare wild Assam agarwood and saffron blends",
        isActive: true
    }
];

const PRODUCT_TAXONOMY = [
    {
        slug: "royal-oud",
        categorySlug: "extrait-de-parfum",
        collectionSlugs: ["royal-collection", "reserve", "luxury-oud"]
    },
    {
        slug: "midnight-amber",
        categorySlug: "eau-de-parfum",
        collectionSlugs: ["reserve"]
    },
    {
        slug: "gulab-e-khas",
        categorySlug: "eau-de-parfum",
        collectionSlugs: ["signature", "royal-collection", "botanical"]
    },
    {
        slug: "cedar-bergamot",
        categorySlug: "eau-de-parfum",
        collectionSlugs: ["signature"]
    },
    {
        slug: "saffron-velvet",
        categorySlug: "eau-de-parfum",
        collectionSlugs: ["royal-collection"]
    },
    {
        slug: "mogra-twilight",
        categorySlug: "eau-de-parfum",
        collectionSlugs: ["signature", "botanical"]
    },
    {
        slug: "smoked-vetiver",
        categorySlug: "eau-de-parfum",
        collectionSlugs: ["reserve"]
    },
    {
        slug: "white-musk-elixir",
        categorySlug: "eau-de-parfum",
        collectionSlugs: ["signature"]
    },
    {
        slug: "assam-agarwood-noir",
        categorySlug: "extrait-de-parfum",
        collectionSlugs: ["royal-collection", "reserve", "luxury-oud"]
    },
    {
        slug: "cardamom-vanilla-chai",
        categorySlug: "extrait-de-parfum",
        collectionSlugs: ["signature"]
    },
    {
        slug: "atelier-discovery-set",
        categorySlug: "gift-sets",
        collectionSlugs: ["signature", "royal-collection"]
    }
];

const OBSOLETE_CATEGORY_SLUGS = ["men", "women", "unisex", "luxury-oud"];
const OBSOLETE_COLLECTION_SLUGS = ["men"];

async function runMigration() {
    const isDryRun = process.argv.includes("--dry-run");
    const skipBackup = process.argv.includes("--skip-backup");

    await connectDB();

    const [existingCategories, existingCollections, existingProducts] = await Promise.all([
        Category.find({}).lean(),
        Collection.find({}).lean(),
        Product.find({}).populate("category", "slug name").populate("collections", "slug name").lean()
    ]);

    const productBySlug = new Map(existingProducts.map((p) => [p.slug, p]));
    const missingSlugs = PRODUCT_TAXONOMY.filter((t) => !productBySlug.has(t.slug)).map((t) => t.slug);

    if (missingSlugs.length > 0) {
        throw new Error(`Missing expected product slugs in DB: ${missingSlugs.join(", ")}`);
    }

    console.log(`Verified all ${PRODUCT_TAXONOMY.length} product slugs exist.`);

    if (!isDryRun && !skipBackup) {
        const backupDir = path.join(__dirname, "backups");
        fs.mkdirSync(backupDir, { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        const backupFile = path.join(backupDir, `taxonomy-backup-${stamp}.json`);
        fs.writeFileSync(
            backupFile,
            JSON.stringify(
                {
                    exportedAt: new Date().toISOString(),
                    categories: existingCategories,
                    collections: existingCollections,
                    products: existingProducts
                },
                null,
                2
            ),
            "utf8"
        );
        console.log(`Backup exported to ${backupFile}`);
    }

    console.log("--- Dry-Run / Proposed Product Updates ---");
    for (const plan of PRODUCT_TAXONOMY) {
        const current = productBySlug.get(plan.slug);
        console.log(
            `${plan.slug}: category [${current.category?.slug} -> ${plan.categorySlug}], collections [${(current.collections || [])
                .map((c) => c.slug)
                .join(",")} -> ${plan.collectionSlugs.join(",")}]`
        );
    }

    if (isDryRun) {
        console.log("Dry-run complete. No database writes performed.");
        await mongoose.disconnect();
        return;
    }

    // 1. Upsert final categories (preserving ObjectId of existing gift-sets)
    const categoryIdBySlug = {};
    for (const cat of FINAL_CATEGORIES) {
        const doc = await Category.findOneAndUpdate(
            { slug: cat.slug },
            {
                $set: {
                    name: cat.name,
                    isActive: true
                },
                $setOnInsert: {
                    slug: cat.slug,
                    description: cat.description
                }
            },
            { upsert: true, returnDocument: "after", runValidators: true }
        );
        categoryIdBySlug[cat.slug] = doc._id;
    }

    // 2. Upsert final collections (preserving ObjectId of existing botanical, royal-collection, signature, reserve)
    const collectionIdBySlug = {};
    for (const col of FINAL_COLLECTIONS) {
        const doc = await Collection.findOneAndUpdate(
            { slug: col.slug },
            {
                $set: {
                    name: col.name,
                    isActive: true
                },
                $setOnInsert: {
                    slug: col.slug,
                    description: col.description
                }
            },
            { upsert: true, returnDocument: "after", runValidators: true }
        );
        collectionIdBySlug[col.slug] = doc._id;
    }

    // 3. Update only category & collections on all 11 products
    for (const plan of PRODUCT_TAXONOMY) {
        const targetCategoryId = categoryIdBySlug[plan.categorySlug];
        const targetCollectionIds = plan.collectionSlugs.map((s) => collectionIdBySlug[s]);

        await Product.updateOne(
            { slug: plan.slug },
            {
                $set: {
                    category: targetCategoryId,
                    collections: targetCollectionIds
                }
            }
        );
    }

    // 4. Verify zero dependencies before deleting obsolete categories & collection
    const obsoleteCats = await Category.find({ slug: { $in: OBSOLETE_CATEGORY_SLUGS } }).lean();
    if (obsoleteCats.length > 0) {
        const obsoleteCatIds = obsoleteCats.map((c) => c._id);
        const dependentProducts = await Product.countDocuments({ category: { $in: obsoleteCatIds } });
        if (dependentProducts > 0) {
            throw new Error(`Aborting category deletion: ${dependentProducts} product(s) still reference obsolete categories.`);
        }
        const catDel = await Category.deleteMany({ _id: { $in: obsoleteCatIds } });
        console.log(`Deleted ${catDel.deletedCount} obsolete categories.`);
    }

    const obsoleteCols = await Collection.find({ slug: { $in: OBSOLETE_COLLECTION_SLUGS } }).lean();
    if (obsoleteCols.length > 0) {
        const obsoleteColIds = obsoleteCols.map((c) => c._id);
        const dependentProducts = await Product.countDocuments({ collections: { $in: obsoleteColIds } });
        if (dependentProducts > 0) {
            throw new Error(`Aborting collection deletion: ${dependentProducts} product(s) still reference obsolete collections.`);
        }
        const colDel = await Collection.deleteMany({ _id: { $in: obsoleteColIds } });
        console.log(`Deleted ${colDel.deletedCount} obsolete collections.`);
    }

    // 5. Post-migration integrity verification
    const [finalCats, finalCols, finalProds] = await Promise.all([
        Category.find({}).sort({ name: 1 }).lean(),
        Collection.find({}).sort({ name: 1 }).lean(),
        Product.find({}).populate("category", "slug name").populate("collections", "slug name").lean()
    ]);

    const edpCount = finalProds.filter((p) => p.category?.slug === "eau-de-parfum").length;
    const extraitCount = finalProds.filter((p) => p.category?.slug === "extrait-de-parfum").length;
    const giftCount = finalProds.filter((p) => p.category?.slug === "gift-sets").length;
    const brokenCats = finalProds.filter((p) => !p.category).length;

    console.log(
        `Integrity Check -> Categories: ${finalCats.length}, Collections: ${finalCols.length}, Products: ${finalProds.length} (EDP=${edpCount}, Extrait=${extraitCount}, GiftSets=${giftCount}, Broken=${brokenCats})`
    );

    if (brokenCats > 0 || edpCount !== 7 || extraitCount !== 3 || giftCount !== 1) {
        throw new Error("Post-migration integrity check failed!");
    }

    await mongoose.disconnect();
}

runMigration()
    .then(() => {
        console.log("Taxonomy migration finished successfully.");
        process.exit(0);
    })
    .catch(async (err) => {
        console.error("Taxonomy migration failed:", err.message);
        await mongoose.disconnect().catch(() => {});
        process.exit(1);
    });
