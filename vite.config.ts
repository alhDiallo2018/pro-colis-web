/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

/** Versionne le worker à partir des bundles et de l'écran de secours, sans
 * dépendance de build supplémentaire ni cache des données de l'utilisateur. */
function pwaPlugin(): Plugin {
  return {
    name: "procolis-pwa",
    transformIndexHtml(html, { server }) {
      // En développement, Vite renvoie index.html sur les routes API non
      // relayées. Utiliser le manifeste de secours local et garder celui de
      // l'API en production, où Caddy relaie cette requête.
      return server
        ? html.replace('href="/api/v1/manifest.webmanifest"', 'href="/manifest.webmanifest"')
        : html;
    },
    generateBundle(_options, bundle) {
      const source = readFileSync(
        new URL("./pwa/sw.js", import.meta.url),
        "utf-8",
      );
      const hash = createHash("sha256").update(
        Object.keys(bundle).sort().join("\n") + source,
      );
      // Les icônes non hashées doivent elles aussi invalider le précache.
      for (const file of [
        "offline.html",
        "favicon.ico",
        "manifest.webmanifest",
        "icons/apple-touch-icon.png",
        "icons/icon-192.png",
        "icons/icon-512.png",
      ]) {
        hash.update(readFileSync(new URL(`./public/${file}`, import.meta.url)));
      }
      const version = hash.digest("hex").slice(0, 16);
      // Le précache ne doit pas télécharger les espaces admin et les cartes
      // différés au premier démarrage. Le worker les met en cache à la demande.
      const shellAssets = new Set<string>();
      const addStatic = (name: string) => {
        if (shellAssets.has(name)) return;
        const item = bundle[name];
        if (!item) return;
        shellAssets.add(name);
        if (item.type === "chunk") item.imports.forEach(addStatic);
      };
      Object.values(bundle).forEach((item) => {
        if (item.type === "chunk" && item.isEntry) addStatic(item.fileName);
        if (item.type === "asset" && /\.css$/.test(item.fileName))
          shellAssets.add(item.fileName);
      });
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: source
          .replace("__BUILD_VERSION__", version)
          .replace(
            "/*__APP_ASSETS__*/ []",
            JSON.stringify([...shellAssets].map((name) => "/" + name)),
          ),
      });
    },
  };
}

function broadcastsPlugin(): Plugin {
  const dataDir = join(process.cwd(), ".broadcasts");
  const dataFile = join(dataDir, "data.json");

  function load(): unknown[] {
    try {
      if (!existsSync(dataFile)) return [];
      return JSON.parse(readFileSync(dataFile, "utf-8"));
    } catch {
      return [];
    }
  }

  function save(body: string) {
    try {
      const parsed = JSON.parse(body);
      if (Array.isArray(parsed.broadcasts)) {
        if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
        writeFileSync(
          dataFile,
          JSON.stringify(parsed.broadcasts, null, 2),
          "utf-8",
        );
      }
    } catch {
      /* ignore */
    }
  }

  return {
    name: "procolis-broadcasts",
    configureServer(server) {
      server.middlewares.use("/api/v1/super-admin/config", (req, res, next) => {
        if (req.method === "GET") {
          const broadcasts = load();
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ success: true, config: { broadcasts } }));
          return;
        }
        if (req.method === "PUT") {
          let body = "";
          req.on("data", (chunk: Buffer) => {
            body += chunk.toString();
          });
          req.on("end", () => {
            save(body);
            res.setHeader("Content-Type", "application/json");
            res.end(
              JSON.stringify({ success: true, config: { broadcasts: load() } }),
            );
          });
          return;
        }
        next();
      });

      server.middlewares.use("/api/v1/public/broadcasts", (req, res) => {
        if (req.method === "GET") {
          const broadcasts = load();
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ success: true, broadcasts }));
          return;
        }
        res.statusCode = 405;
        res.end();
      });
    },
  };
}

// https://vite.dev/config/
// En prévisualisation, le manifeste reste sur la même origine que le worker.
// Utiliser le serveur local configuré pour le Web, sans proxy vers la production.
const apiBase = loadEnv("production", process.cwd(), "VITE_").VITE_API_BASE_URL;
const previewOrigin = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(apiBase || "")
  ? new URL(apiBase).origin
  : undefined;

export default defineConfig({
  preview: {
    proxy: previewOrigin ? { "/api/v1/manifest.webmanifest": previewOrigin } : {},
  },
  plugins: [react(), broadcastsPlugin(), pwaPlugin()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: {
    // `hidden` produit les .map sans les référencer dans les bundles servis :
    // les stacks restent symbolisables par Alloy à partir des source maps
    // copiées côté observabilité, sans jamais exposer le code au navigateur.
    // Ces fichiers ne doivent pas être servis par Caddy (voir Caddyfile).
    sourcemap: "hidden",
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
  },
});
