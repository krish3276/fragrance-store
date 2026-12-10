import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Award, Droplets, Leaf, Sparkles } from "lucide-react";
import atelierCraftImg from "../assets/atelier-craft.jpg";
import heroBannerImg from "../assets/hero-banner.jpg";

const EASE_LUXURY = [0.22, 1, 0.36, 1];

export default function AtelierPage() {
    return (
        <div className="bg-surface text-on-surface">
            {/* Hero */}
            <section className="relative bg-charcoal text-on-charcoal overflow-hidden">
                <img
                    src={heroBannerImg}
                    alt="Aurelia Atelier"
                    className="absolute inset-0 w-full h-full object-cover opacity-35"
                />
                <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28 text-center flex flex-col items-center gap-4">
                    <span className="inline-flex items-center gap-2 font-label text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-on-dark">
                        <Sparkles className="w-3.5 h-3.5" /> Our Atelier
                    </span>
                    <h1 className="font-display text-4xl sm:text-6xl font-semibold leading-tight">
                        Indian Botanicals. Fine Extrait Craft.
                    </h1>
                    <p className="text-sm sm:text-base text-on-charcoal/80 max-w-2xl leading-relaxed">
                        Born in India for discerning noses, Aurelia unites heritage hydro-distillation with contemporary perfumery architecture—bottled in small runs without inflated luxury markups.
                    </p>
                </div>
            </section>

            {/* Craft Story */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.7, ease: EASE_LUXURY }}
                    className="lg:col-span-6 overflow-hidden rounded-xl border border-outline-variant"
                >
                    <img
                        src={atelierCraftImg}
                        alt="Aurelia perfumer organ and botanicals"
                        className="w-full h-full object-cover aspect-[4/3]"
                    />
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.7, delay: 0.1, ease: EASE_LUXURY }}
                    className="lg:col-span-6 flex flex-col gap-5"
                >
                    <span className="font-label text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-text">
                        60-Day Maceration
                    </span>
                    <h2 className="font-headline text-3xl sm:text-4xl font-semibold text-on-surface">
                        Composed to Endure Indian Climates
                    </h2>
                    <p className="text-sm sm:text-[15px] text-on-surface-variant leading-relaxed">
                        Every bottle is blended at 25%–30% parfum oil concentration using Kashmiri saffron, Damask rose, aged Assam oud, and Mysore sandalwood—then rested in cool dark vaults for 60 days so top, heart, and base notes marry seamlessly.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3">
                        {[
                            { icon: Droplets, title: "25%+ Extrait", desc: "High oil concentration" },
                            { icon: Award, title: "IFRA Certified", desc: "Skin-safe formulations" },
                            { icon: Leaf, title: "100% Vegan", desc: "Zero animal musks" }
                        ].map(({ icon: Icon, title, desc }) => (
                            <div
                                key={title}
                                className="p-4 rounded-lg bg-surface-container-lowest border border-outline-variant"
                            >
                                <Icon className="w-5 h-5 text-primary-text mb-2" />
                                <p className="font-headline text-lg font-semibold">{title}</p>
                                <p className="text-xs text-on-surface-variant">{desc}</p>
                            </div>
                        ))}
                    </div>

                    <Link
                        to="/shop"
                        className="mt-2 w-fit inline-flex items-center gap-2 px-7 py-3.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary font-label text-xs font-semibold uppercase tracking-[0.16em] transition-colors"
                    >
                        <span>Explore the Collection</span>
                        <ArrowRight className="w-4 h-4" />
                    </Link>
                </motion.div>
            </section>
        </div>
    );
}
