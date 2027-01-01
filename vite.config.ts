import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [react()],
  base: "/",
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "/rsi-proxy": {
        target: "https://robertsspaceindustries.com",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/rsi-proxy/, ""),
      },
      "/rsi-status-proxy": {
        target: "https://status.robertsspaceindustries.com",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/rsi-status-proxy/, ""),
      },
      "/uex-proxy": {
        target: "https://uexcorp.space",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/uex-proxy/, ""),
      },
    },
  },
  preview: {
    proxy: {
      "/rsi-proxy": {
        target: "https://robertsspaceindustries.com",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/rsi-proxy/, ""),
      },
      "/rsi-status-proxy": {
        target: "https://status.robertsspaceindustries.com",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/rsi-status-proxy/, ""),
      },
      "/uex-proxy": {
        target: "https://uexcorp.space",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/uex-proxy/, ""),
      },
    },
  },
  build: {
    target: "es2022",
    outDir: "dist",
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2500,
    rolldownOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        entertainment: resolve(__dirname, "entertainment.html"),
      },
    },
  },
});
