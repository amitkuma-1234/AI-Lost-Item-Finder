import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Blifark AI", short_name: "Blifark", description: "Lost items, found intelligently.", id: "/home", start_url: "/spaces", display: "standalone", background_color: "#03040f", theme_color: "#03040f",
    icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }],
    shortcuts: [{ name: "Before I leave", url: "/leaving" }, { name: "Add photos", url: "/spaces" }],
  };
}
