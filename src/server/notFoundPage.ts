import type { FastifyRequest } from "fastify";

export function isBrowserRequest(request: FastifyRequest): boolean {
  const accept = String(request.headers["accept"] || "").toLowerCase();
  if (accept.includes("text/html") || accept.includes("application/xhtml+xml")) {
    return true;
  }
  const ua = String(request.headers["user-agent"] || "").toLowerCase();
  const looksLikeBrowser =
    ua.includes("mozilla/") &&
    !accept.includes("application/json");
  return looksLikeBrowser;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderNotFoundHtml(brandHomeUrl = "https://scalyfied.com"): string {
  const safeHomeUrl = escapeHtml(brandHomeUrl);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow" />
  <title>404 — Page Not Found | ScalyFied Render Engine</title>
  <style>
    :root {
      --bg-deep: #041d14;
      --bg-surface: #07281c;
      --bg-card: rgba(13, 46, 33, 0.72);
      --border-subtle: rgba(255, 255, 255, 0.11);
      --border-lime: rgba(158, 240, 26, 0.28);
      --lime: #9ef01a;
      --lime-hover: #b3f73b;
      --mint: #5eead4;
      --text-primary: #ffffff;
      --text-muted: #a7c4b5;
      --text-dark: #041d14;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      min-height: 100vh;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      background-color: var(--bg-deep);
      background-image:
        radial-gradient(circle at 72% 28%, rgba(22, 163, 74, 0.22) 0%, rgba(4, 29, 20, 0) 52%),
        radial-gradient(circle at 18% 80%, rgba(158, 240, 26, 0.08) 0%, rgba(4, 29, 20, 0) 45%);
      color: var(--text-primary);
      display: flex;
      flex-direction: column;
      -webkit-font-smoothing: antialiased;
    }

    .topbar {
      width: 100%;
      border-bottom: 1px solid var(--border-subtle);
      background: rgba(3, 21, 14, 0.78);
      backdrop-filter: blur(10px);
    }

    .topbar-inner {
      max-width: 1120px;
      margin: 0 auto;
      padding: 16px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }

    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      text-decoration: none;
      color: var(--text-primary);
      font-weight: 700;
      font-size: 22px;
      letter-spacing: -0.02em;
    }

    .brand-icon {
      width: 28px;
      height: 28px;
      border-radius: 8px;
      background: rgba(158, 240, 26, 0.14);
      border: 1px solid var(--border-lime);
      display: grid;
      place-items: center;
    }

    .nav-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 14px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid var(--border-subtle);
      color: var(--text-muted);
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--lime);
      box-shadow: 0 0 10px var(--lime);
    }

    main {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 48px 24px;
    }

    .hero {
      max-width: 720px;
      width: 100%;
      text-align: center;
    }

    .pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 7px 16px;
      border-radius: 999px;
      background: rgba(13, 46, 33, 0.85);
      border: 1px solid var(--border-lime);
      color: #d9f99d;
      font-size: 13px;
      font-weight: 500;
      margin-bottom: 28px;
    }

    .code-tag {
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--lime);
      margin-bottom: 12px;
    }

    h1 {
      font-size: clamp(38px, 6vw, 64px);
      line-height: 1.08;
      font-weight: 800;
      letter-spacing: -0.03em;
      margin-bottom: 20px;
    }

    .gradient-text {
      background: linear-gradient(90deg, var(--lime) 0%, var(--mint) 100%);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
    }

    .subtitle {
      font-size: 17px;
      line-height: 1.65;
      color: var(--text-muted);
      max-width: 580px;
      margin: 0 auto 34px;
    }

    .subtitle strong {
      color: var(--text-primary);
      font-weight: 600;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 14px;
      margin-bottom: 40px;
    }

    .btn-primary {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 14px 26px;
      border-radius: 10px;
      background: var(--lime);
      color: var(--text-dark);
      font-size: 15px;
      font-weight: 700;
      text-decoration: none;
      transition: transform 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
      box-shadow: 0 8px 28px rgba(158, 240, 26, 0.22);
    }

    .btn-primary:hover {
      background: var(--lime-hover);
      transform: translateY(-1px);
      box-shadow: 0 12px 34px rgba(158, 240, 26, 0.3);
    }

    .btn-secondary {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 14px 24px;
      border-radius: 10px;
      background: var(--bg-card);
      border: 1px solid var(--border-subtle);
      color: var(--text-primary);
      font-size: 15px;
      font-weight: 600;
      text-decoration: none;
      transition: border-color 0.15s ease, background-color 0.15s ease;
    }

    .btn-secondary:hover {
      border-color: rgba(158, 240, 26, 0.45);
      background: rgba(16, 56, 40, 0.9);
    }

    .trust-row {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 12px 26px;
      padding-top: 24px;
      border-top: 1px solid var(--border-subtle);
      color: var(--text-muted);
      font-size: 13px;
    }

    .trust-item {
      display: inline-flex;
      align-items: center;
      gap: 7px;
    }

    .check {
      color: var(--lime);
      font-weight: 700;
    }

    @media (max-width: 520px) {
      .topbar-inner {
        padding: 14px 16px;
      }
      .nav-badge {
        display: none;
      }
      .actions a {
        width: 100%;
        justify-content: center;
      }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <a class="brand" href="${safeHomeUrl}">
        <span class="brand-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9EF01A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="22 7 13.5 15.5 8.5 10.5 2 17"></polyline>
            <polyline points="16 7 22 7 22 13"></polyline>
          </svg>
        </span>
        ScalyFied
      </a>
      <span class="nav-badge">
        <span class="dot"></span>
        Render Engine • Private API
      </span>
    </div>
  </header>

  <main>
    <section class="hero">
      <div class="pill">
        <span class="dot"></span>
        Error 404 • Route Not Available
      </div>

      <div class="code-tag">404 — Page Not Found</div>
      <h1>
        This Route Isn’t<br />
        <span class="gradient-text">Publicly Accessible</span>
      </h1>

      <p class="subtitle">
        You’ve reached the <strong>ScalyFied Reel Render Engine</strong>. This endpoint does not exist or is restricted to authenticated API requests only.
      </p>

      <div class="actions">
        <a class="btn-primary" href="${safeHomeUrl}">
          Go to ScalyFied.com
          <span aria-hidden="true">→</span>
        </a>
        <a class="btn-secondary" href="/v1/health">
          Service Status
        </a>
      </div>

      <div class="trust-row">
        <span class="trust-item"><span class="check">✓</span> API Key Authenticated</span>
        <span class="trust-item"><span class="check">✓</span> SSRF &amp; Rate-Limit Protected</span>
        <span class="trust-item"><span class="check">✓</span> 9:16 Deterministic Rendering</span>
      </div>
    </section>
  </main>
</body>
</html>`;
}
