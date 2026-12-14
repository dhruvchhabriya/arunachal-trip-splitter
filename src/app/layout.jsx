import { DM_Sans, Nunito } from "next/font/google";
import "./globals.css";

const nunito = Nunito({
  subsets: ["latin"],
  variable: "--font-nunito",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
});

export const metadata = {
  title: "Arunachal Trip Expense Splitter",
  description:
    "Track group trip expenses, split bills accurately to the paisa, and view instant net balances.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${nunito.variable} ${dmSans.variable}`}>
      <body className="min-h-screen antialiased selection:bg-sky-400/30 selection:text-slate-50">
        {children}
      </body>
    </html>
  );
}
