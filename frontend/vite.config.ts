/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Makes ArthSaathi installable on a phone and lets it open without internet (it then says it is offline).
    // Only the app's own files are kept on the phone. Money data from the server is never stored by it.
    VitePWA({
      registerType: "prompt", // a new version waits until the person taps Refresh, so nothing reloads mid-entry
      injectRegister: false, // registered in src/pwa/register.ts
      manifest: {
        id: "/",
        name: "ArthSaathi",
        short_name: "ArthSaathi",
        description: "Your money, finally understood. See where your money goes, plan what matters, in simple English and Hindi.",
        lang: "en",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#121212",
        theme_color: "#121212",
        categories: ["finance", "productivity"],
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        // Skip the share picture and font letters for alphabets the app doesn't use.
        globIgnores: ["og.png", "**/*-cyrillic*", "**/*-greek*", "**/*-vietnamese*"],
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  server: {
    port: 5173,
    // In development, forward /api calls to the backend server.
    proxy: { "/api": "http://localhost:8000" },
  },
  build: {
    rollupOptions: {
      output: {
        // Split big libraries into their own files: they change rarely, so browsers keep them cached between updates.
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("@supabase")) return "supabase";
          if (/node_modules[\/](react|react-dom|react-router|react-router-dom|scheduler)[\/]/.test(id)) return "react";
          return undefined;
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
  },
});
