import { Bricolage_Grotesque, Geist, Public_Sans } from "next/font/google";

/*
 * The fonts of the admin theme (the first Drone Games design system): Geist
 * for text and Bricolage Grotesque for headings. Geist Mono comes from the
 * root layout. Put `adminFonts` on the element with data-theme="admin".
 */
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

export const adminFonts = `${geistSans.variable} ${bricolage.variable}`;

/** The text font of the light admin pages (data-skin="light"), next to adminFonts. */
const publicSans = Public_Sans({ variable: "--font-public-sans", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
export const adminPageFonts = publicSans.variable;
