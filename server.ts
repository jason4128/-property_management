import express from "express";
import http from "http";
import dotenv from "dotenv";
dotenv.config();

import { createServer as createViteServer } from "vite";
import yahooFinance from 'yahoo-finance2';
import path from "path";
import axios from "axios";
import * as cheerio from "cheerio";
import { GoogleGenAI, Modality } from "@google/genai";
import { WebSocketServer } from "ws";

const yf = new yahooFinance();

// Helper to get or initialize GoogleGenAI client
function getGenAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server. Please check your environment variables or secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
}

// Map requested models to current supported and stable models
function resolveModel(modelName?: string): string {
  if (!modelName) return "gemini-4-hydrogen";
  const m = modelName.trim().toLowerCase();
  if (
    m === "gemini-3.8-flash" ||
    m === "gemini-3.6-flash" ||
    m === "gemini-3.5-flash" ||
    m === "gemini-flash" ||
    m === "gemini-flash-latest" ||
    m.includes("2.5") ||
    m.includes("2.0") ||
    m.includes("1.5")
  ) {
    return "gemini-4-hydrogen";
  }
  if (m === "gemini-flash-lite" || m === "flash-lite") {
    return "gemini-3.1-flash-lite";
  }
  if (m === "gemini-4-hydrogen" || m === "gemini-3.1-flash-lite") {
    return m;
  }
  return "gemini-4-hydrogen";
}

function sanitizeConfigForModel(modelName: string, cfg: Record<string, any>): Record<string, any> {
  const clean = { ...cfg };
  if (modelName.startsWith("gemini-4-")) {
    delete clean.temperature;
    delete clean.topP;
    delete clean.topK;
    delete clean.candidateCount;
    if (clean.thinkingConfig && "thinkingBudget" in clean.thinkingConfig) {
      const { thinkingBudget: _ignored, ...restThinking } = clean.thinkingConfig;
      clean.thinkingConfig = Object.keys(restThinking).length > 0 ? restThinking : undefined;
      if (!clean.thinkingConfig) delete clean.thinkingConfig;
    }
  }
  return clean;
}

function safeParseJson(text: string): any {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    const match = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (match && match[1]) {
      try {
        return JSON.parse(match[1]);
      } catch (e2) {}
    }
    const cleaned = text.replace(/^[^{[]+/, '').replace(/[^}\]]+$/, '');
    try {
      return JSON.parse(cleaned);
    } catch (e3) {
      return null;
    }
  }
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 3, initialDelay = 1000): Promise<T> {
  let lastError: any;
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;
      const msg = error?.message || String(error);
      const isRetryable = msg.includes("503") || msg.includes("429") || msg.includes("UNAVAILABLE") || msg.includes("RESOURCE_EXHAUSTED");
      if (isRetryable && i < maxRetries - 1) {
        await sleep(initialDelay * Math.pow(2, i));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  const args = process.argv.slice(2);
  const portArgIdx = args.indexOf("--port");
  const cliPort = portArgIdx !== -1 && args[portArgIdx + 1] ? Number(args[portArgIdx + 1]) : NaN;
  const PORT = (!isNaN(cliPort) && cliPort > 0) ? cliPort : (Number(process.env.PORT) || 3000);

  const hostArgIdx = args.indexOf("--host");
  const HOST = hostArgIdx !== -1 && args[hostArgIdx + 1] ? args[hostArgIdx + 1] : "0.0.0.0";

  // Support up to 50mb payloads for image and document uploads (e.g. policy PDFs and receipt scans)
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ extended: true, limit: "50mb" }));

  // CORS Middleware to support requests from preview frames or external origins
  app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
    res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS, PUT, DELETE");
    if (req.method === "OPTIONS") {
      res.sendStatus(200);
    } else {
      next();
    }
  });

  // ==========================================
  // GEMINI API SERVER ROUTES
  // ==========================================

  // Unary generation endpoint
  app.post("/api/gemini/generate", async (req, res) => {
    try {
      const ai = getGenAiClient();
      const {
        model,
        prompt,
        contents,
        systemInstruction,
        responseSchema,
        responseMimeType,
        tools,
        config
      } = req.body;

      const targetModel = resolveModel(model);

      // Construct contents
      let resolvedContents: any;
      if (contents) {
        resolvedContents = contents;
      } else if (prompt) {
        resolvedContents = prompt;
      } else {
        res.status(400).json({ error: "Missing 'prompt' or 'contents' parameter in request body" });
        return;
      }

      // Build model configuration
      const mergedConfig: any = {
        ...(config || {})
      };

      if (systemInstruction) {
        mergedConfig.systemInstruction = systemInstruction;
      }

      if (responseSchema) {
        mergedConfig.responseMimeType = "application/json";
        mergedConfig.responseSchema = responseSchema;
      } else if (responseMimeType) {
        mergedConfig.responseMimeType = responseMimeType;
      }

      if (tools) {
        mergedConfig.tools = tools;
      }

      // Candidate models fallback chain using active Gemini 4 / 3.1 models
      const candidateModels = [
        targetModel,
        "gemini-4-hydrogen",
        "gemini-3.1-flash-lite"
      ].filter((m, idx, arr) => arr.indexOf(m) === idx);

      let response: any = null;
      let lastErr: any = null;

      for (const m of candidateModels) {
        try {
          response = await withRetry(
            () =>
              ai.models.generateContent({
                model: m,
                contents: resolvedContents,
                config: sanitizeConfigForModel(m, mergedConfig)
              }),
            2,
            800
          );
          if (response) break;
        } catch (err: any) {
          lastErr = err;
          continue;
        }
      }

      if (!response) {
        throw lastErr || new Error("Failed to generate content with Gemini API");
      }

      const text = response.text || "";
      const parsedData = (responseSchema || responseMimeType === "application/json") ? safeParseJson(text) : undefined;

      res.json({
        text,
        data: parsedData
      });
    } catch (error: any) {
      console.error("Server-side Gemini generation error:", error);
      const status = typeof error?.status === "number" && error.status >= 400 ? error.status : 500;
      res.status(status).json({
        error: error?.message || "Failed to generate content with Gemini API",
        details: String(error)
      });
    }
  });

  // Streaming endpoint using Server-Sent Events (SSE)
  app.post("/api/gemini/stream", async (req, res) => {
    try {
      const ai = getGenAiClient();
      const {
        model,
        prompt,
        contents,
        systemInstruction,
        config
      } = req.body;

      const targetModel = resolveModel(model);

      let resolvedContents: any;
      if (contents) {
        resolvedContents = contents;
      } else if (prompt) {
        resolvedContents = prompt;
      } else {
        res.status(400).json({ error: "Missing 'prompt' or 'contents' parameter" });
        return;
      }

      const mergedConfig: any = {
        ...(config || {})
      };
      if (systemInstruction) {
        mergedConfig.systemInstruction = systemInstruction;
      }

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      const candidateModels = [
        targetModel,
        "gemini-4-hydrogen",
        "gemini-3.1-flash-lite"
      ].filter((m, idx, arr) => arr.indexOf(m) === idx);

      let responseStream: any = null;
      let lastStreamErr: any = null;

      for (const m of candidateModels) {
        try {
          responseStream = await withRetry(
            () =>
              ai.models.generateContentStream({
                model: m,
                contents: resolvedContents,
                config: sanitizeConfigForModel(m, mergedConfig)
              }),
            2,
            800
          );
          if (responseStream) break;
        } catch (err: any) {
          lastStreamErr = err;
          continue;
        }
      }

      if (!responseStream) {
        throw lastStreamErr || new Error("Failed to initialize stream with any available Gemini model");
      }

      for await (const chunk of responseStream) {
        if (chunk.text) {
          res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
        }
      }

      res.write("data: [DONE]\n\n");
      res.end();
    } catch (error: any) {
      console.error("Server-side Gemini streaming error:", error);
      const status = typeof error?.status === "number" && error.status >= 400 ? error.status : 500;
      if (!res.headersSent) {
        res.status(status).json({ error: error?.message || "Failed to stream content with Gemini API" });
      } else {
        res.write(`data: ${JSON.stringify({ error: error?.message || "Stream interrupted" })}\n\n`);
        res.end();
      }
    }
  });

  // AI Scraper endpoint
  app.post("/api/scrape-url", async (req, res) => {
    try {
      const { url } = req.body;
      if (!url) {
        res.status(400).json({ error: "URL is required" });
        return;
      }

      const response = await axios.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
          'Accept-Language': 'zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7',
          'Accept-Encoding': 'gzip, deflate, br',
          'Cache-Control': 'no-cache',
          'Pragma': 'no-cache',
          'Upgrade-Insecure-Requests': '1'
        },
        timeout: 45000,
        maxRedirects: 10
      });

      const $ = cheerio.load(response.data);
      
      // Remove scripts, styles, etc.
      $('script, style, nav, footer, header').remove();
      
      const text = $('body').text().replace(/\s+/g, ' ').trim();
      res.json({ text: text.substring(0, 10000) }); // Limit to avoid hitting context limits
    } catch (error) {
      console.error(`Scraping error:`, error);
      res.status(500).json({ error: "Failed to scrape URL" });
    }
  });

  // Search endpoint
  app.get("/api/stock/search/:query", async (req, res) => {
    try {
      let { query } = req.params;
      const results = await yf.search(query);
      res.json(results);
    } catch (e) {
      console.error(`Failed to search ${req.params.query}:`, e);
      res.status(500).json({ error: "Search failed" });
    }
  });

  // API routes
  app.get("/api/stocks/quotes", async (req, res) => {
    try {
      const { symbols } = req.query;
      if (!symbols || typeof symbols !== 'string') {
        res.status(400).json({ error: "Symbols query parameter is required" });
        return;
      }
      const symbolList = symbols.split(',');
      
      const fullSymbols = await Promise.all(symbolList.map(async (s) => {
        if (/^\d{4,6}[a-zA-Z]?$/.test(s)) {
          try {
            const check = await yf.quote(`${s}.TW`);
            if (check) return `${s}.TW`;
          } catch (e) {
            return `${s}.TWO`;
          }
        }
        return s;
      }));

      const data = await yf.quote(fullSymbols);
      res.json(Array.isArray(data) ? data : [data]);
    } catch (error) {
      console.error(`Error fetching bulk quotes:`, error);
      res.status(500).json({ error: "Failed to fetch bulk stock data" });
    }
  });

  app.get("/api/stock/:symbol", async (req, res) => {
    try {
      let { symbol } = req.params;
      if (/^\d{4,6}[a-zA-Z]?$/.test(symbol)) {
        try {
          const data = await yf.quote(`${symbol}.TW`);
          res.json(data);
          return;
        } catch (e) {
          const data = await yf.quote(`${symbol}.TWO`);
          res.json(data);
          return;
        }
      }
      const data = await yf.quote(symbol);
      res.json(data);
    } catch (error) {
      console.error(`Error fetching ${req.params.symbol}:`, error);
      res.status(500).json({ error: "Failed to fetch stock data" });
    }
  });

  app.get("/api/stock/history/:symbol", async (req, res) => {
    try {
      let { symbol } = req.params;
      if (/^\d{4,6}[a-zA-Z]?$/.test(symbol)) {
        try {
          const data = await yf.chart(`${symbol}.TW`, { period1: '2020-01-01' });
          res.json(data.quotes);
          return;
        } catch (e) {
          try {
            const data = await yf.chart(`${symbol}.TWO`, { period1: '2020-01-01' });
            res.json(data.quotes);
            return;
          } catch (e2) {
            console.error(`Failed with .TWO for ${symbol}:`, e2);
            throw e2;
          }
        }
      }
      const data = await yf.chart(symbol, { period1: '2020-01-01' });
      res.json(data.quotes);
    } catch (error) {
      console.error(`Error fetching history for ${req.params.symbol}:`, error);
      res.status(500).json({ error: "Failed to fetch historical data", details: error instanceof Error ? error.message : String(error) });
    }
  });

  app.get("/api/stock/dividends/:symbol", async (req, res) => {
    try {
      let { symbol } = req.params;
      const getDividends = async (sym: string) => {
        const data = await yf.chart(sym, { period1: '2019-01-01' });
        return { events: data.events, meta: data.meta };
      };

      if (/^\d{4,6}[a-zA-Z]?$/.test(symbol)) {
        try {
          res.json(await getDividends(`${symbol}.TW`));
          return;
        } catch (e) {
          try {
             res.json(await getDividends(`${symbol}.TWO`));
             return;
          } catch(e2) {
             throw e2;
          }
        }
      }
      res.json(await getDividends(symbol));
    } catch (error) {
      console.error(`Error fetching dividends for ${req.params.symbol}:`, error);
      res.status(500).json({ error: "Failed to fetch dividend data", details: error instanceof Error ? error.message : String(error) });
    }
  });

  app.get("/sw.js", (req, res) => {
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
    res.setHeader("Clear-Site-Data", '"cache"');
    res.send(`
      self.addEventListener('install', () => { self.skipWaiting(); });
      self.addEventListener('activate', (event) => {
        event.waitUntil((async () => {
          try {
            const keys = await caches.keys();
            await Promise.all(keys.map(k => caches.delete(k)));
          } catch (e) {}
          try { await self.clients.claim(); } catch (e) {}
          try { await self.registration.unregister(); } catch (e) {}
          try {
            const clients = await self.clients.matchAll({ type: 'window' });
            for (const client of clients) client.navigate(client.url);
          } catch (e) {}
        })());
      });
    `);
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { 
        middlewareMode: true,
        hmr: false
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Create HTTP server to attach both Express and WebSocket (for Live API)
  const server = http.createServer(app);

  // Live API WebSocket Bridge
  const wss = new WebSocketServer({ server, path: "/live" });

  wss.on("connection", async (clientWs) => {
    let session: any = null;
    try {
      const ai = getGenAiClient();
      session = await ai.live.connect({
        model: "gemini-3.8-live",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
          },
          systemInstruction: "你是一個專業的個人財務與保險助理。",
        },
        callbacks: {
          onmessage: (message: any) => {
            const audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (audio) {
              clientWs.send(JSON.stringify({ audio }));
            }
            if (message.serverContent?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
          },
          onclose: () => {
            try {
              clientWs.close();
            } catch (e) {}
          }
        },
      });

      clientWs.on("message", (data) => {
        try {
          const parsed = JSON.parse(data.toString());
          if (parsed.audio) {
            session.sendRealtimeInput({
              audio: { data: parsed.audio, mimeType: "audio/pcm;rate=16000" },
            });
          } else if (parsed.text) {
            session.sendRealtimeInput({
              text: parsed.text
            });
          }
        } catch (err) {
          console.error("Error processing Live client message:", err);
        }
      });

      clientWs.on("close", () => {
        try {
          if (session) session.close();
        } catch (e) {}
      });
    } catch (e: any) {
      console.error("Live API connection failed:", e);
      try {
        clientWs.send(JSON.stringify({ error: e?.message || "Live API session initialization failed" }));
        clientWs.close();
      } catch (err) {}
    }
  });

  server.on("error", (err: any) => {
    if (err.code === "EADDRINUSE") {
      console.warn(`Port ${PORT} is currently in use, retrying in 1s...`);
      setTimeout(() => {
        try {
          server.close();
        } catch (e) {}
        server.listen(PORT, HOST);
      }, 1000);
    } else {
      console.error("Server error:", err);
    }
  });

  server.listen(PORT, HOST, () => {
    console.log(`Server running on http://${HOST}:${PORT}`);
  });
}

startServer();
