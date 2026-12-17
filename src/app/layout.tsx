import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./sky.css";

export const metadata: Metadata = {
    title: "Arctic Typhoon",
    description: "Arctic Typhoon — a top-down 3D mobile game",
    appleWebApp: { capable: true, statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
    width: "device-width",
    initialScale: 1,
    maximumScale: 1,
    userScalable: false,
    viewportFit: "cover",
    themeColor: "#06121f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
    return (
        <html lang="en">
            <body>{children}</body>
        </html>
    );
}
