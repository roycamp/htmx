+++
title = "hx-transport"
description = """\
  The hx-transport attribute in htmx selects which transport function is used to issue a request. Use it with \
  htmx.registerTransport() to route requests through custom transports while preserving the normal htmx response \
  pipeline."""
+++

The `hx-transport` attribute selects the transport function htmx uses for a request.

By default, htmx uses `window.fetch`. You can register named transports with
[`htmx.registerTransport()`](@/api.md#registerTransport), then select one declaratively with `hx-transport`.

## Example

```js
htmx.registerTransport("wasm", async (url, init) => {
  const html = await sendToWasm(url, init);
  return new Response(html, {
    status: 200,
    headers: {"Content-Type": "text/html"}
  });
});
```

```html
<div hx-transport:inherited="wasm">
  <button hx-get="/items" hx-target="#main">Load</button>
  <form hx-post="/items/create">...</form>
</div>

<!-- Explicitly use the default fetch transport -->
<button hx-get="/api/upload" hx-transport="fetch">Upload to Server</button>
```

## Notes

* `hx-transport` follows normal htmx inheritance rules
* Use `:inherited` for explicit inheritance
* Or enable `htmx.config.implicitInheritance` for implicit inheritance
* Transport lookup is case-insensitive (`"WASM"` and `"wasm"` are equivalent)
* `hx-transport="fetch"` explicitly selects the built-in default transport
* Unknown transport names fall back to the default `fetch` transport
