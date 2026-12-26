# @ownaii/mcp-bridge

**Stop shipping generic AI slop.** Connect Claude Code, Cursor, OpenAI Codex, Antigravity, or Claude Desktop directly to **OwnAI** — 1,200+ curated frontend visual references, interactive GLSL shaders, physical spring motion tokens, and compact `DESIGN.md` specifications.

Works **instantly with zero signup** in Free Mode, with optional 1-click browser login to unlock all 1,200+ Pro references, full runnable source bundles, and personal favorites.

- **Web Library**: [https://ownai.icu/en](https://ownai.icu/en)
- **Free Interactive Playground**: [https://ownai.icu/en/playground](https://ownai.icu/en/playground)
- **One-Time Pro Passes ($9 / $39 / $79 — No Auto-Renewal)**: [https://ownai.icu/en/pricing](https://ownai.icu/en/pricing)

---

## Quickstart (Zero Login Required)

Add `@ownaii/mcp-bridge` to your AI coding client. On first run with no saved token, it connects automatically in **Free Preview Mode** — no account, API key, or browser popup required.

### Claude Code (CLI)

```bash
claude mcp add ownai-design -- npx -y @ownaii/mcp-bridge
```

### Cursor (`~/.cursor/mcp.json` or Project `.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "ownai-design": {
      "command": "npx",
      "args": ["-y", "@ownaii/mcp-bridge"]
    }
  }
}
```

### Claude Desktop

Add to:
- **macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Windows**: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "ownai-design": {
      "command": "npx",
      "args": ["-y", "@ownaii/mcp-bridge"]
    }
  }
}
```

### OpenAI Codex CLI (`~/.codex/config.toml`)

```toml
[mcp_servers.ownai-design]
command = "npx"
args = ["-y", "@ownaii/mcp-bridge"]
```

### Google Antigravity / Windsurf

Add the standard stdio server entry with `command: "npx"` and `args: ["-y", "@ownaii/mcp-bridge"]` in your MCP configuration.

---

## Try These Prompts Right Away

Once connected, paste any of these into your AI coding agent:

- *"Use OwnAI `get_visual_reference_spec` to find a restrained dark SaaS landing page and return its `DESIGN.md` + preview image before coding."*
- *"Call `find_design_artworks` for 5 minimalist editorial pricing pages so I can pick a visual anchor."*
- *"Call `find_motion_presets` for a crisp tactile spring button press in Framer Motion and Tailwind CSS."*
- *"Fetch a light-mode monochrome dashboard design system via `get_design_system` and follow its exact spacing and contrast guardrails."*

---

## Free Mode vs. Pro Pass

| Capability | Free Mode (Default, Zero Login) | OwnAI Pro (`--login`) |
| --- | --- | --- |
| Instant setup with no account or API key | Yes | 1-click browser OAuth |
| `get_visual_reference_spec` (Visual preview + `DESIGN.md`) | Free catalog | All 1,200+ curated references |
| `find_design_artworks` (Visual browsing with cover screenshots) | Yes | Yes |
| `get_design_system` (Color, typography, layout & motion tokens) | Yes | Full deconstructed tokens |
| `find_motion_presets` (Framer Motion / CSS / Tailwind springs) | Yes | Yes |
| `find_prompts_for_creation` (Public UI prompt templates) | Free prompts | Full Pro prompt library |
| `find_design_components` & full React/HTML/Shader source slices | — | Included |
| Personal saved collections & favorites sync | — | Included |

### Connecting Your Pro Account

If you hold an OwnAI Pro pass (**30-Day $9**, **1-Year $39**, or **Lifetime $79** — one-time payment via Card / Apple Pay, no recurring subscription at [ownai.icu/en/pricing](https://ownai.icu/en/pricing)):

```bash
npx -y @ownaii/mcp-bridge --login
```

This opens a 1-click authorization page in your browser and stores your token locally at `~/.ownai/mcp-auth.json`. Future sessions automatically upgrade to the full Pro MCP endpoint.

---

## CLI Options & Environment Variables

| Option / Env Var | Description |
| --- | --- |
| `--login` / `OWNAI_MCP_LOGIN=1` | Open browser for 1-click Pro OAuth and save `~/.ownai/mcp-auth.json` |
| `--free` / `OWNAI_MCP_FREE=1` | Force zero-login Free Preview Mode (`/mcp/free/sse`) |
| `--logout` | Remove saved local credentials (`~/.ownai/mcp-auth.json`) |
| `OWNAI_MCP_TOKEN` | Provide an `omk_...` token directly via environment variable (CI / headless) |
| `OWNAI_API_URL` | Override API base URL (default: `https://ownai.icu/api`) |
| `OWNAI_WEB_URL` | Override web base URL (default: `https://ownai.icu`) |

---

## License & Support

MIT License. Questions or enterprise inquiries: [xh1092968780@gmail.com](mailto:xh1092968780@gmail.com)
