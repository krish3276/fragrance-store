import { Link } from "react-router-dom";

export default function Footer() {
    return (
        <footer className="bg-charcoal text-on-charcoal pt-16 pb-10 border-t border-champagne-gold/30">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-2 md:grid-cols-12 gap-8 pb-12 border-b border-on-charcoal/15">
                    <div className="col-span-2 md:col-span-4 flex flex-col gap-3">
                        <span className="font-display text-3xl text-gold-on-dark tracking-[0.26em] uppercase">
                            AURELIA
                        </span>
                        <p className="font-body text-xs sm:text-[13px] leading-relaxed text-on-charcoal/75 max-w-xs">
                            Fine Indian Eau de Parfums and aged botanical extraits, blended in small batches for enduring 8+ hour sillage.
                        </p>
                    </div>

                    <div className="col-span-1 md:col-span-2 flex flex-col gap-2.5">
                        <h3 className="font-label text-[11px] font-semibold text-gold-on-dark uppercase tracking-[0.16em] mb-1">
                            Shop
                        </h3>
                        <Link to="/shop" className="text-xs text-on-charcoal/80 hover:text-gold-on-dark transition-colors">
                            All Fragrances
                        </Link>
                        <Link to="/shop?gender=Men" className="text-xs text-on-charcoal/80 hover:text-gold-on-dark transition-colors">
                            Men&apos;s Reserve
                        </Link>
                        <Link to="/shop?gender=Women" className="text-xs text-on-charcoal/80 hover:text-gold-on-dark transition-colors">
                            Women&apos;s Atelier
                        </Link>
                        <Link to="/shop?gender=Unisex" className="text-xs text-on-charcoal/80 hover:text-gold-on-dark transition-colors">
                            Unisex Editions
                        </Link>
                        <Link
                            to="/scent-exchange"
                            className="inline-flex items-center gap-1.5 text-xs text-gold-on-dark hover:text-on-charcoal transition-colors pt-0.5"
                        >
                            <span>Scent Exchange</span>
                            <span className="px-1.5 py-0.5 rounded-[2px] border border-champagne-gold/40 text-[8px] uppercase tracking-wider">
                                Soon
                            </span>
                        </Link>
                    </div>

                    <div className="col-span-1 md:col-span-3 flex flex-col gap-2.5">
                        <h3 className="font-label text-[11px] font-semibold text-gold-on-dark uppercase tracking-[0.16em] mb-1">
                            Client Care
                        </h3>
                        <Link to="/orders" className="text-xs text-on-charcoal/80 hover:text-gold-on-dark transition-colors">
                            Track Your Order
                        </Link>
                        <Link to="/contact" className="text-xs text-on-charcoal/80 hover:text-gold-on-dark transition-colors">
                            Contact Concierge
                        </Link>
                        <Link to="/account" className="text-xs text-on-charcoal/80 hover:text-gold-on-dark transition-colors">
                            Saved Addresses
                        </Link>
                    </div>

                    <div className="col-span-2 md:col-span-3 flex flex-col gap-2.5">
                        <h3 className="font-label text-[11px] font-semibold text-gold-on-dark uppercase tracking-[0.16em] mb-1">
                            Authenticity &amp; Payments
                        </h3>
                        <p className="text-xs text-on-charcoal/70 leading-relaxed">
                            100% authentic small-batch formulations crafted and dispatched across India.
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            {["UPI", "RAZORPAY", "VISA", "RUPAY", "COD"].map((badge) => (
                                <span
                                    key={badge}
                                    className="px-2.5 py-1 rounded-sm border border-on-charcoal/20 font-label text-[10px] tracking-[0.12em] text-on-charcoal/85"
                                >
                                    {badge}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[11px] text-on-charcoal/65">
                    <p>© {new Date().getFullYear()} Aurelia Maison de Parfum. All rights reserved.</p>
                    <p>Crafted in India • Priced in INR (₹)</p>
                </div>
            </div>
        </footer>
    );
}
