import {
    BarChart3,
    FileText,
    FolderTree,
    Layers,
    LayoutDashboard,
    MessageSquareQuote,
    Package,
    Settings,
    ShoppingCart,
    TicketPercent,
    Users,
    Warehouse
} from "lucide-react";

export const ADMIN_NAV_ITEMS = [
    {
        path: "/admin/dashboard",
        label: "Dashboard",
        subtitle: "Store performance, revenue, and operational overview",
        icon: LayoutDashboard
    },
    {
        path: "/admin/analytics",
        label: "Analytics",
        subtitle: "Sales trends, hot products, top cities, and coupon reports",
        icon: BarChart3
    },
    {
        path: "/admin/products",
        label: "Products",
        subtitle: "Fragrance catalog, variants, pricing, and inventory",
        icon: Package
    },
    {
        path: "/admin/inventory",
        label: "Inventory",
        subtitle: "Variant stock on hand, low-stock alerts, and restocking",
        icon: Warehouse
    },
    {
        path: "/admin/categories",
        label: "Categories",
        subtitle: "Perfume formats and category visibility",
        icon: FolderTree
    },
    {
        path: "/admin/collections",
        label: "Collections",
        subtitle: "Curated brand lines and seasonal releases",
        icon: Layers
    },
    {
        path: "/admin/orders",
        label: "Orders",
        subtitle: "Order fulfillment, COD status, cancellations, and refunds",
        icon: ShoppingCart
    },
    {
        path: "/admin/customers",
        label: "Customers",
        subtitle: "Customer directory and account access control",
        icon: Users
    },
    {
        path: "/admin/coupons",
        label: "Coupons",
        subtitle: "Promotional discount codes and usage limits",
        icon: TicketPercent
    },
    {
        path: "/admin/reviews",
        label: "Reviews",
        subtitle: "Verified customer reviews and moderation",
        icon: MessageSquareQuote
    },
    {
        path: "/admin/settings",
        label: "Store Settings",
        subtitle: "Shipping thresholds, COD availability, and store contact details",
        icon: Settings
    },
    {
        path: "/admin/content",
        label: "Homepage Content",
        subtitle: "Announcement bar, hero banners, and featured sections",
        icon: FileText
    }
];
