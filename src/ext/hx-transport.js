(()=>{
    let api;
    const transports = {};

    htmx.registerTransport = (name, fn) => {
        if (typeof name !== "string" || !name.trim()) return false;
        let normalized = name.trim().toLowerCase();
        if (normalized === "fetch") return false;
        if (typeof fn !== "function") return false;
        transports[normalized] = fn;
        return true;
    };

    htmx.unregisterTransport = (name) => {
        if (typeof name !== "string" || !name.trim()) return false;
        let normalized = name.trim().toLowerCase();
        return delete transports[normalized];
    };

    htmx.registerExtension('hx-transport', {
        init: (internalAPI) => {
            api = internalAPI;
        },

        htmx_config_request: (elt, detail) => {
            let {ctx} = detail;
            if (ctx.fetch) return;
            let name = api.attributeValue(elt, "hx-transport");
            if (!name) return;
            let normalized = name.trim().toLowerCase();
            if (normalized === "fetch") return;
            let transport = transports[normalized];
            if (transport) ctx.fetch = transport;
        }
    });
})()