import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
export default function sitemap(): MetadataRoute.Sitemap { return ["", "/signup", "/login", "/privacy"].map((p) => ({ url: `${SITE}${p}` })); }
