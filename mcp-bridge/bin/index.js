#!/usr/bin/env node

/**
 * OwnAI MCP Server Stdio Bridge (@ownaii/mcp-bridge)
 *
 * Modes:
 * 1. Default (`npx -y @ownaii/mcp-bridge`):
 *    - If a Pro token exists (OWNAI_MCP_TOKEN or ~/.ownai/mcp-auth.json), connects to /sse (full 1,200+ Pro catalog).
 *    - If no token exists, connects immediately to /mcp/free/sse in Zero-Login Free Preview Mode (no browser popup).
 * 2. Explicit Pro login (`npx -y @ownaii/mcp-bridge --login`):
 *    - Starts a temporary 127.0.0.1 callback server, opens the browser 1-click OAuth page, and saves ~/.ownai/mcp-auth.json.
 * 3. `--free`: Always connects in Free Preview Mode.
 * 4. `--logout`: Deletes ~/.ownai/mcp-auth.json and exits.
 */

const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { exec } = require("child_process");
const readline = require("readline");

const API_BASE_URL = (process.env.OWNAI_API_URL || "https://ownai.icu/api").replace(/\/+$/, "");
const WEB_BASE_URL = (process.env.OWNAI_WEB_URL || "https://ownai.icu").replace(/\/+$/, "");
const CONFIG_DIR = path.join(os.homedir(), ".ownai");
const CONFIG_FILE = path.join(CONFIG_DIR, "mcp-auth.json");

const argv = new Set(process.argv.slice(2));
const FLAG_LOGIN = argv.has("--login") || process.env.OWNAI_MCP_LOGIN === "1";
const FLAG_FREE = argv.has("--free") || process.env.OWNAI_MCP_FREE === "1";
const FLAG_LOGOUT = argv.has("--logout");
const FLAG_HELP = argv.has("--help") || argv.has("-h");

if (!fs.existsSync(CONFIG_DIR)) {
  try {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  } catch (_) {}
}

function log(msg) {
  // Stdout is reserved strictly for MCP JSON-RPC frames; all diagnostics go to stderr.
  process.stderr.write(`[OwnAI-MCP] ${msg}\n`);
}

function isChineseEnvironment() {
  const lang = String(process.env.LC_ALL || process.env.LANG || Intl.DateTimeFormat().resolvedOptions().locale || "");
  return lang.toLowerCase().startsWith("zh");
}

function loadSavedToken() {
  if (process.env.OWNAI_MCP_TOKEN) {
    return process.env.OWNAI_MCP_TOKEN.trim();
  }
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      const data = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8"));
      if (data && typeof data.token === "string" && data.token.trim()) {
        return data.token.trim();
      }
    } catch (_) {}
  }
  return null;
}

function saveToken(token) {
  try {
    fs.writeFileSync(
      CONFIG_FILE,
      JSON.stringify({ token, savedAt: new Date().toISOString() }, null, 2),
      { mode: 0o600 }
    );
    log(`Saved Pro credentials to ${CONFIG_FILE}`);
  } catch (err) {
    log(`Failed to save credentials: ${err.message}`);
  }
}

function clearSavedToken() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      fs.unlinkSync(CONFIG_FILE);
    }
  } catch (_) {}
}

function openBrowser(url) {
  const platform = process.platform;
  let cmd = "";
  if (platform === "win32") {
    cmd = `start "" "${url}"`;
  } else if (platform === "darwin") {
    cmd = `open "${url}"`;
  } else {
    cmd = `xdg-open "${url}"`;
  }
  exec(cmd, (err) => {
    if (err) {
      log(`Unable to launch browser automatically. Open this URL manually to authorize:\n${url}`);
    }
  });
}

function requestBrowserAuth() {
  return new Promise((resolve, reject) => {
    const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url, "http://127.0.0.1");

      if (reqUrl.pathname === "/callback") {
        const token = reqUrl.searchParams.get("token");
        const returnedState = reqUrl.searchParams.get("state");

        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
        res.setHeader("Content-Type", "text/html; charset=utf-8");

        if (token && (!returnedState || returnedState === state)) {
          saveToken(token);
          res.writeHead(200);
          res.end(`
            <!DOCTYPE html>
            <html lang="en">
            <head>
              <meta charset="utf-8" />
              <title>Connected — OwnAI MCP</title>
              <style>
                body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0a0a0b; color: #f4f4f5; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
                .card { text-align: center; padding: 40px 36px; background: #141416; border-radius: 16px; border: 1px solid rgba(255,255,255,0.1); max-width: 420px; }
                h2 { margin: 0 0 10px 0; color: #34d399; font-size: 20px; font-weight: 600; }
                p { margin: 0; color: #a1a1aa; font-size: 14px; line-height: 1.6; }
              </style>
            </head>
            <body>
              <div class="card">
                <h2>OwnAI Pro MCP Connected</h2>
                <p>Your credentials are saved locally. You can close this tab and return to Claude Code, Cursor, Codex, or Antigravity.</p>
              </div>
            </body>
            </html>
          `);

          setTimeout(() => {
            server.close();
            resolve(token);
          }, 400);
        } else {
          res.writeHead(400);
          res.end("Authorization failed: missing or mismatched token/state.");
        }
      } else {
        res.writeHead(404);
        res.end("Not Found");
      }
    });

    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      const authPath = isChineseEnvironment() ? "/mcp/auth" : "/en/mcp/auth";
      const authUrl = `${WEB_BASE_URL}${authPath}?port=${port}&state=${state}&client=${encodeURIComponent("Claude / Cursor / Codex")}`;
      log(`Opening browser authorization page: ${authUrl}`);
      openBrowser(authUrl);
    });

    server.on("error", (err) => {
      reject(err);
    });
  });
}

let currentMessageEndpoint = null;
let currentToken = null;
let currentFreeMode = false;
const pendingMessages = [];
let isRlSetup = false;
let currentSseReq = null;

const pendingRequests = new Map();
const REQUEST_TIMEOUT_MS = 20000;

function trackRequest(jsonStr) {
  try {
    const parsed = JSON.parse(jsonStr);
    if (parsed && parsed.id !== undefined && parsed.method) {
      const id = parsed.id;
      const timer = setTimeout(() => {
        if (pendingRequests.has(id)) {
          pendingRequests.delete(id);
          const errPayload = {
            jsonrpc: "2.0",
            id: id,
            error: {
              code: -32000,
              message: `OwnAI MCP request timed out after ${REQUEST_TIMEOUT_MS / 1000}s. Reconnecting session; please retry.`,
            },
          };
          process.stdout.write(JSON.stringify(errPayload) + "\n");
          log(`Request timed out [id=${id}, method=${parsed.method}]`);
        }
      }, REQUEST_TIMEOUT_MS);

      pendingRequests.set(id, { timer, method: parsed.method });
    }
  } catch (_) {}
}

function resolveRequest(jsonStr) {
  try {
    const parsed = JSON.parse(jsonStr);
    if (parsed && parsed.id !== undefined && pendingRequests.has(parsed.id)) {
      const item = pendingRequests.get(parsed.id);
      clearTimeout(item.timer);
      pendingRequests.delete(parsed.id);
    }
  } catch (_) {}
}

function failAllPendingRequests(reason) {
  for (const [id, item] of pendingRequests.entries()) {
    clearTimeout(item.timer);
    const errPayload = {
      jsonrpc: "2.0",
      id: id,
      error: {
        code: -32000,
        message: `OwnAI MCP transport interrupted: ${reason}`,
      },
    };
    process.stdout.write(JSON.stringify(errPayload) + "\n");
    log(`Failed pending request [id=${id}]: ${reason}`);
  }
  pendingRequests.clear();
}

function flushPendingMessages() {
  if (!currentMessageEndpoint) return;
  while (pendingMessages.length > 0) {
    const msg = pendingMessages.shift();
    sendJsonRpcMessage(currentMessageEndpoint, currentToken, msg);
  }
}

function setupStdinHandler() {
  if (isRlSetup) return;
  isRlSetup = true;

  const rl = readline.createInterface({
    input: process.stdin,
    terminal: false,
  });

  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    if (!currentMessageEndpoint) {
      pendingMessages.push(trimmed);
      return;
    }

    sendJsonRpcMessage(currentMessageEndpoint, currentToken, trimmed);
  });
}

async function startMcpBridge(token, freeMode) {
  const useFree = Boolean(freeMode || !token);
  const sseUrl = useFree ? `${API_BASE_URL}/mcp/free/sse` : `${API_BASE_URL}/sse`;

  currentToken = useFree ? null : token;
  currentFreeMode = useFree;
  currentMessageEndpoint = null;

  if (useFree) {
    log(
      'Connecting in Free Preview Mode (zero login required). Run "npx -y @ownaii/mcp-bridge --login" anytime to unlock all 1,200+ Pro specs & source bundles.'
    );
  } else {
    log("Connecting to OwnAI Pro MCP service...");
  }

  const urlObj = new URL(sseUrl);
  const clientMod = urlObj.protocol === "https:" ? https : http;
  const headers = {
    Accept: "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  };
  if (currentToken) {
    headers.Authorization = `Bearer ${currentToken}`;
  }

  const req = clientMod.request(
    {
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname + urlObj.search,
      method: "GET",
      headers,
    },
    (res) => {
      if ((res.statusCode === 401 || res.statusCode === 403) && !useFree) {
        log(
          'Saved Pro token expired or membership inactive — falling back to Free Preview Mode. Run "npx -y @ownaii/mcp-bridge --login" to reconnect Pro.'
        );
        clearSavedToken();
        startMcpBridge(null, true);
        return;
      }

      if (res.statusCode !== 200) {
        log(`SSE connection failed with HTTP ${res.statusCode}. Retrying in 3s...`);
        setTimeout(() => startMcpBridge(currentToken, currentFreeMode), 3000);
        return;
      }

      log(useFree ? "Free Preview SSE channel ready." : "Pro SSE channel ready.");

      let buffer = "";
      res.on("data", (chunk) => {
        buffer += chunk.toString();
        const lines = buffer.split("\n");
        buffer = lines.pop();

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;

          if (trimmed.startsWith("data:")) {
            const dataStr = trimmed.replace(/^data:\s*/, "");
            if (dataStr.startsWith("/") || dataStr.startsWith("http")) {
              currentMessageEndpoint = dataStr.startsWith("http")
                ? dataStr
                : `${urlObj.protocol}//${urlObj.host}${dataStr.startsWith("/api") ? "" : "/api"}${dataStr}`;
              flushPendingMessages();
            } else {
              resolveRequest(dataStr);
              process.stdout.write(dataStr + "\n");
            }
          }
        }
      });

      res.on("end", () => {
        log("SSE stream closed. Reconnecting in 2s...");
        currentMessageEndpoint = null;
        currentSseReq = null;
        setTimeout(() => startMcpBridge(currentToken, currentFreeMode), 2000);
      });
    }
  );

  req.on("error", (err) => {
    log(`SSE connection error: ${err.message}. Retrying in 2s...`);
    currentMessageEndpoint = null;
    currentSseReq = null;
    setTimeout(() => startMcpBridge(currentToken, currentFreeMode), 2000);
  });

  currentSseReq = req;
  req.end();
  setupStdinHandler();
}

function sendJsonRpcMessage(endpointUrl, token, jsonStr) {
  trackRequest(jsonStr);

  let parsedId = null;
  try {
    const parsed = JSON.parse(jsonStr);
    if (parsed && parsed.id !== undefined) {
      parsedId = parsed.id;
    }
  } catch (_) {}

  const urlObj = new URL(endpointUrl);
  const clientMod = urlObj.protocol === "https:" ? https : http;
  const postData = Buffer.from(jsonStr, "utf-8");

  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": postData.length,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const req = clientMod.request(
    {
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname + urlObj.search,
      method: "POST",
      headers,
      timeout: 15000,
    },
    (res) => {
      let body = "";
      res.on("data", (d) => {
        body += d;
      });
      res.on("end", () => {
        if (res.statusCode === 400 || res.statusCode === 404) {
          log(`MCP session expired (HTTP ${res.statusCode}). Re-establishing SSE session...`);
          currentMessageEndpoint = null;
          failAllPendingRequests("MCP session expired; reconnecting, please retry.");
          if (currentSseReq) {
            try {
              currentSseReq.destroy();
            } catch (_) {}
          }
          return;
        }

        if (body.trim()) {
          resolveRequest(body.trim());
          process.stdout.write(body.trim() + "\n");
        }
      });
    }
  );

  req.on("timeout", () => {
    req.destroy(new Error("POST request timed out (15s)"));
  });

  req.on("error", (err) => {
    log(`Message dispatch error: ${err.message}`);
    if (parsedId !== null && pendingRequests.has(parsedId)) {
      const item = pendingRequests.get(parsedId);
      clearTimeout(item.timer);
      pendingRequests.delete(parsedId);
      const errPayload = {
        jsonrpc: "2.0",
        id: parsedId,
        error: {
          code: -32000,
          message: `Network transport error: ${err.message}`,
        },
      };
      process.stdout.write(JSON.stringify(errPayload) + "\n");
    }
  });

  req.write(postData);
  req.end();
}

async function main() {
  if (FLAG_HELP) {
    process.stderr.write(
      [
        "OwnAI MCP Server Bridge (@ownaii/mcp-bridge)",
        "",
        "Usage:",
        "  npx -y @ownaii/mcp-bridge           Start MCP server (Pro if logged in, otherwise Zero-Login Free Preview Mode)",
        "  npx -y @ownaii/mcp-bridge --login   Authorize your OwnAI Pro account in the browser",
        "  npx -y @ownaii/mcp-bridge --free    Force Zero-Login Free Preview Mode",
        "  npx -y @ownaii/mcp-bridge --logout  Remove saved credentials (~/.ownai/mcp-auth.json)",
        "",
        "Docs & Pricing: https://ownai.icu/en/pricing",
      ].join("\n") + "\n"
    );
    process.exit(0);
  }

  if (FLAG_LOGOUT) {
    clearSavedToken();
    log("Removed local OwnAI MCP credentials.");
    process.exit(0);
  }

  if (FLAG_LOGIN) {
    const token = await requestBrowserAuth();
    if (process.stdin.isTTY) {
      log("Pro authorization complete. Restart your MCP client or run without --login to connect.");
      process.exit(0);
    }
    await startMcpBridge(token, false);
    return;
  }

  if (FLAG_FREE) {
    await startMcpBridge(null, true);
    return;
  }

  const savedToken = loadSavedToken();
  if (savedToken) {
    log("Loaded saved Pro credentials.");
    await startMcpBridge(savedToken, false);
  } else {
    await startMcpBridge(null, true);
  }
}

main().catch((err) => {
  log(`Fatal error: ${err.message}`);
  process.exit(1);
});
