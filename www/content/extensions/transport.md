+++
title = "htmx Transport Extension"
+++

The `transport` extension lets you route htmx requests through custom transport functions instead of `window.fetch`. Register named transports in JavaScript, then select them declaratively with the `hx-transport` attribute.

This is useful for:
- **WebAssembly** — route requests to WASM modules in a SharedWorker
- **Electron / Tauri** — IPC to a native backend instead of HTTP
- **Testing / Mocking** — deterministic responses without a server
- **Hybrid routing** — some routes handled locally, some remotely, declared in HTML

## Installing

The fastest way to install the transport extension is to load it via a CDN. Include the core htmx library before the extension:

```html
<head>
    <script src="https://cdn.jsdelivr.net/npm/htmx.org@4/dist/htmx.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/htmx.org@4/dist/ext/hx-transport.min.js"></script>
</head>
```

The extension is automatically active once loaded—no `hx-ext` attribute required.

For npm-style build systems:
```bash
npm install htmx.org
```

Then import in your JavaScript:
```javascript
import 'htmx.org';
import 'htmx.org/dist/ext/hx-transport.js';
```

## Usage

### 1. Register a Transport

```javascript
htmx.registerTransport("wasm", async (url, init) => {
  const html = await sendToWasm(url, init);
  return new Response(html, {
    status: 200,
    headers: { "Content-Type": "text/html" }
  });
});
```

A transport is a fetch-compatible function: `(url: string, init: RequestInit) => Response | Promise<Response>`.

### 2. Select It with `hx-transport`

```html
<div hx-transport:inherited="wasm">
  <button hx-get="/items" hx-target="#main">Load</button>
  <form hx-post="/items/create">...</form>
</div>
```

All requests within the `div` will use the `wasm` transport instead of `window.fetch`.

### Switching Back to Default

Use `hx-transport="fetch"` to explicitly select the built-in default:

```html
<div hx-transport:inherited="wasm">
  <button hx-get="/items" hx-target="#main">Load via WASM</button>
  <button hx-get="/api/upload" hx-transport="fetch">Upload to Server</button>
</div>
```

## API

### `htmx.registerTransport(name, fn)`

Registers a named transport function.

**Parameters:**
- `name` — transport name (case-insensitive). The name `fetch` is reserved.
- `fn` — fetch-compatible function: `(url, init) => Response | Promise<Response>`

**Returns:**
- `true` if the transport was registered
- `false` if the name is invalid/reserved or `fn` is not a function

### `htmx.unregisterTransport(name)`

Removes a previously registered transport.

**Parameters:**
- `name` — transport name (case-insensitive)

**Returns:**
- `true` if a transport was removed
- `false` if no matching transport was found

## How It Works

The extension hooks into `htmx:config:request` and:

1. Reads the `hx-transport` attribute (with standard htmx inheritance via `:inherited`)
2. Looks up the registered transport by name
3. Sets `ctx.fetch` to the transport function

The entire downstream pipeline runs normally — swap, OOB, partials, scripts, history, indicators, and other extensions all work as expected because the transport returns a standard `Response`.

### Precedence

If `ctx.fetch` is already set (e.g., by another extension or a `htmx:config:request` listener), the transport extension will not override it.

## Notes

- `hx-transport` follows standard htmx inheritance rules — use `:inherited` for explicit inheritance
- Transport lookup is case-insensitive (`"WASM"` and `"wasm"` are equivalent)
- Unknown transport names fall back to the default `fetch` transport
- Transport functions receive the same `(url, init)` arguments as `window.fetch`
- Non-200 responses from transports go through the normal response pipeline (swap, error events, etc.)
- If a transport throws, htmx fires `htmx:error` and completes the request lifecycle normally
