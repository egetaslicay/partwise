import type { Metadata } from "next";
import { StoreProvider } from "@/store/provider";
import { Nav, Toasts } from "./nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Partwise",
  description: "BOM rollups and engineering change requests",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <StoreProvider>
          <div className="shell">
            <Nav />
            <main>{children}</main>
          </div>
          <Toasts />
        </StoreProvider>
      </body>
    </html>
  );
}
