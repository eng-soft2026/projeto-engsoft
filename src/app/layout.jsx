import { Toaster } from "sonner";
import { Footer } from "../components/layout/footer.jsx";
import { Header } from "../components/layout/header.jsx";
import { getCurrentUser } from "../modules/auth/guards.js";
import { NotificationProvider } from "../modules/notifications/notification-provider.jsx";
import "./globals.css";

export const metadata = {
    title: "Reserva de Hotéis",
    description: "Plataforma de reservas de hotéis no Brasil.",
};

export default async function RootLayout({ children }) {
    const user = await getCurrentUser();
    const content = (
        <>
            <Header user={user} />
            <main className="flex flex-1 flex-col">{children}</main>
            <Footer />
        </>
    );

    return (
        <html lang="pt-BR">
            <body className="bg-background text-foreground flex min-h-screen flex-col antialiased">
                {user ? (
                    <NotificationProvider key={user.id}>
                        {content}
                    </NotificationProvider>
                ) : (
                    content
                )}
                <Toaster position="top-right" richColors closeButton />
            </body>
        </html>
    );
}
