import Navbar from "./Navbar";
import Footer from "./Footer";
import CartDrawer from "./CartDrawer";
import { useCart } from "../context/CartContext";

export default function Layout({ children }) {
    const { drawerOpen, openDrawer, closeDrawer } = useCart();

    return (
        <div className="min-h-screen flex flex-col bg-surface text-on-surface">
            <Navbar onOpenCart={openDrawer} />
            <main className="flex-1">{children}</main>
            <Footer />
            <CartDrawer open={drawerOpen} onClose={closeDrawer} />
        </div>
    );
}
