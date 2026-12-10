import Navbar from "./Navbar";

export default function Layout({ children }) {
    return (
        <div className="min-h-screen flex flex-col bg-surface text-on-surface">
            <Navbar />
            <main className="flex-1">{children}</main>
        </div>
    );
}
