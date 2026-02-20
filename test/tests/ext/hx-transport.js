describe('hx-transport extension', function() {

    let extBackup;

    const transportNames = [
        'test-transport-direct',
        'test-transport-inherited',
        'test-transport-non-inherited',
        'test-transport-parent',
        'test-transport-remove',
        'test-transport-overwrite',
        'test-transport-status',
        'test-transport-throws',
        'test-transport-history',
        'test-transport-indicator',
        'wasm',
        'invalid',
        'valid'
    ]

    before(async () => {
        extBackup = backupExtensions();
        clearExtensions();
        let script = document.createElement('script');
        script.src = '../src/ext/hx-transport.js';
        await new Promise(resolve => {
            script.onload = resolve;
            document.head.appendChild(script);
        });
    })

    after(() => {
        restoreExtensions(extBackup);
    })

    beforeEach(() => {
        setupTest(this.currentTest)
    })

    afterEach(() => {
        transportNames.forEach(name => htmx.unregisterTransport(name))
        cleanupTest(this.currentTest)
    })

    it('uses a registered transport on the triggering element', async function() {
        htmx.registerTransport('test-transport-direct', async (url, request) => {
            assert.equal(url, '/transported')
            assert.equal(request.method, 'GET')
            return new Response('From transport', {
                status: 200,
                headers: {"Content-Type": "text/html"}
            })
        })

        createProcessedHTML('<button id="btn" hx-get="/transported" hx-target="#target" hx-transport="test-transport-direct">Load</button><div id="target"></div>')
        find('#btn').click()
        await forRequest()

        assert.equal(fetchMock.calls.length, 0)
        assert.equal(find('#target').textContent, 'From transport')
    })

    it('inherits transport from parent :inherited attribute', async function() {
        let called = false
        htmx.registerTransport('test-transport-inherited', async () => {
            called = true
            return new Response('Inherited transport', {
                status: 200,
                headers: {"Content-Type": "text/html"}
            })
        })

        createProcessedHTML('<div hx-transport:inherited="test-transport-inherited"><button id="btn" hx-get="/inherited" hx-target="#target">Load</button></div><div id="target"></div>')
        find('#btn').click()
        await forRequest()

        assert.isTrue(called)
        assert.equal(fetchMock.calls.length, 0)
        assert.equal(find('#target').textContent, 'Inherited transport')
    })

    it('does not inherit plain parent transport when implicitInheritance is false', async function() {
        let called = false
        htmx.registerTransport('test-transport-non-inherited', async () => {
            called = true
            return new Response('Should not be used', {
                status: 200,
                headers: {"Content-Type": "text/html"}
            })
        })
        mockResponse('GET', '/default-fetch', 'Default fetch')

        createProcessedHTML('<div hx-transport="test-transport-non-inherited"><button id="btn" hx-get="/default-fetch" hx-target="#target">Load</button></div><div id="target"></div>')
        find('#btn').click()
        await forRequest()

        assert.isFalse(called)
        assert.equal(fetchMock.calls.length, 1)
        assert.equal(find('#target').textContent, 'Default fetch')
    })

    it('can switch back to default fetch transport', async function() {
        let called = false
        htmx.registerTransport('test-transport-parent', async () => {
            called = true
            return new Response('Should not be used', {
                status: 200,
                headers: {"Content-Type": "text/html"}
            })
        })
        mockResponse('GET', '/server', 'From server')

        createProcessedHTML('<div hx-transport:inherited="test-transport-parent"><button id="btn" hx-get="/server" hx-target="#target" hx-transport="fetch">Load</button></div><div id="target"></div>')
        find('#btn').click()
        await forRequest()

        assert.isFalse(called)
        assert.equal(fetchMock.calls.length, 1)
        assert.equal(find('#target').textContent, 'From server')
    })

    it('can unregister a transport', async function() {
        let called = false
        assert.isTrue(htmx.registerTransport('test-transport-remove', async () => {
            called = true
            return new Response('Should not be used', {
                status: 200,
                headers: {"Content-Type": "text/html"}
            })
        }))
        assert.isTrue(htmx.unregisterTransport('test-transport-remove'))

        mockResponse('GET', '/unregistered', 'Default fetch after unregister')
        createProcessedHTML('<button id="btn" hx-get="/unregistered" hx-target="#target" hx-transport="test-transport-remove">Load</button><div id="target"></div>')
        find('#btn').click()
        await forRequest()

        assert.isFalse(called)
        assert.equal(fetchMock.calls.length, 1)
        assert.equal(find('#target').textContent, 'Default fetch after unregister')
    })

    it('falls back to default fetch for unknown transport names', async function() {
        mockResponse('GET', '/fallback', 'Fallback fetch')
        createProcessedHTML('<button id="btn" hx-get="/fallback" hx-target="#target" hx-transport="missing-transport">Load</button><div id="target"></div>')
        find('#btn').click()
        await forRequest()

        assert.equal(fetchMock.calls.length, 1)
        assert.equal(find('#target').textContent, 'Fallback fetch')
    })

    it('registering the same name twice overwrites the previous transport', async function() {
        let firstCalled = false
        let secondCalled = false
        assert.isTrue(htmx.registerTransport('test-transport-overwrite', async () => {
            firstCalled = true
            return new Response('First transport', {
                status: 200,
                headers: {"Content-Type": "text/html"}
            })
        }))
        assert.isTrue(htmx.registerTransport('test-transport-overwrite', async () => {
            secondCalled = true
            return new Response('Second transport', {
                status: 200,
                headers: {"Content-Type": "text/html"}
            })
        }))

        createProcessedHTML('<button id="btn" hx-get="/overwrite" hx-target="#target" hx-transport="test-transport-overwrite">Load</button><div id="target"></div>')
        find('#btn').click()
        await forRequest()

        assert.isFalse(firstCalled)
        assert.isTrue(secondCalled)
        assert.equal(fetchMock.calls.length, 0)
        assert.equal(find('#target').textContent, 'Second transport')
    })

    it('non-200 transport responses still go through normal response/swap pipeline', async function() {
        let status = null
        let errorFired = false
        const afterRequestHandler = (evt) => {
            status = evt.detail.ctx.response.status
        }
        const errorHandler = () => {
            errorFired = true
        }
        document.addEventListener('htmx:after:request', afterRequestHandler)
        document.addEventListener('htmx:error', errorHandler)
        assert.isTrue(htmx.registerTransport('test-transport-status', async () => {
            return new Response('Server Error Body', {
                status: 500,
                headers: {"Content-Type": "text/html"}
            })
        }))

        try {
            createProcessedHTML('<button id="btn" hx-get="/status" hx-target="#target" hx-transport="test-transport-status">Load</button><div id="target"></div>')
            find('#btn').click()
            await forRequest()
        } finally {
            document.removeEventListener('htmx:after:request', afterRequestHandler)
            document.removeEventListener('htmx:error', errorHandler)
        }

        assert.equal(status, 500)
        assert.isFalse(errorFired)
        assert.equal(find('#target').textContent, 'Server Error Body')
    })

    it('transport exceptions trigger htmx:error and still finish request lifecycle', async function() {
        let error = null
        const errorHandler = (evt) => {
            error = evt.detail.error
        }
        document.addEventListener('htmx:error', errorHandler)
        assert.isTrue(htmx.registerTransport('test-transport-throws', async () => {
            throw new Error('transport exploded')
        }))

        try {
            createProcessedHTML('<button id="btn" hx-get="/boom" hx-target="#target" hx-transport="test-transport-throws">Load</button><div id="target">Initial</div>')
            find('#btn').click()
            await forRequest()
        } finally {
            document.removeEventListener('htmx:error', errorHandler)
        }

        assert.instanceOf(error, Error)
        assert.equal(error.message, 'transport exploded')
        assert.equal(find('#target').textContent, 'Initial')
    })

    it('ctx.fetch set via htmx:config:request takes precedence over hx-transport', async function() {
        let transportCalled = false
        htmx.registerTransport('test-transport-direct', async () => {
            transportCalled = true
            return new Response('From transport', {
                status: 200,
                headers: {"Content-Type": "text/html"}
            })
        })

        const configHandler = (evt) => {
            evt.detail.ctx.fetch = async () => {
                return new Response('From ctx.fetch override', {
                    status: 200,
                    headers: {"Content-Type": "text/html"}
                })
            }
        }
        document.addEventListener('htmx:config:request', configHandler, {once: true})

        createProcessedHTML('<button id="btn" hx-get="/override" hx-target="#target" hx-transport="test-transport-direct">Load</button><div id="target"></div>')
        find('#btn').click()
        await forRequest()

        assert.isFalse(transportCalled)
        assert.equal(find('#target').textContent, 'From ctx.fetch override')
    })

    it('transport works with hx-push-url history updates', async function() {
        let historyDetail = null
        const historyHandler = (evt) => {
            historyDetail = evt.detail.history
        }
        document.addEventListener('htmx:after:history:update', historyHandler)
        assert.isTrue(htmx.registerTransport('test-transport-history', async () => {
            return new Response('History transport', {
                status: 200,
                headers: {"Content-Type": "text/html"}
            })
        }))

        try {
            createProcessedHTML('<button id="btn" hx-get="/history-via-transport" hx-target="#target" hx-push-url="true" hx-transport="test-transport-history">Load</button><div id="target"></div>')
            find('#btn').click()
            await forRequest()
        } finally {
            document.removeEventListener('htmx:after:history:update', historyHandler)
        }

        assert.isNotNull(historyDetail)
        assert.equal(historyDetail.type, 'push')
        assert.equal(historyDetail.path, '/history-via-transport')
        assert.equal(find('#target').textContent, 'History transport')
    })

    it('transport works with hx-indicator', async function() {
        assert.isTrue(htmx.registerTransport('test-transport-indicator', async () => {
            await htmx.timeout(25)
            return new Response('Indicator transport', {
                status: 200,
                headers: {"Content-Type": "text/html"}
            })
        }))

        createProcessedHTML('<button id="btn" hx-get="/indicator" hx-target="#target" hx-transport="test-transport-indicator" hx-indicator="#ind">Load</button><div id="ind"></div><div id="target"></div>')
        find('#btn').click()
        await htmx.timeout(1)
        assert.isTrue(find('#ind').classList.contains('htmx-request'))
        await forRequest()

        assert.isFalse(find('#ind').classList.contains('htmx-request'))
        assert.equal(find('#target').textContent, 'Indicator transport')
    })

    it('transport registration and attribute lookup are case-insensitive', async function() {
        assert.isTrue(htmx.registerTransport('WASM', async () => {
            return new Response('Case insensitive transport', {
                status: 200,
                headers: {"Content-Type": "text/html"}
            })
        }))

        createProcessedHTML('<button id="btn" hx-get="/case" hx-target="#target" hx-transport="wasm">Load</button><div id="target"></div>')
        find('#btn').click()
        await forRequest()

        assert.equal(fetchMock.calls.length, 0)
        assert.equal(find('#target').textContent, 'Case insensitive transport')
    })

    it('registerTransport return values are explicit for valid/invalid registrations', function() {
        assert.isFalse(htmx.registerTransport('', async () => new Response('x')))
        assert.isFalse(htmx.registerTransport('invalid', null))
        assert.isFalse(htmx.registerTransport('fetch', async () => new Response('reserved')))
        assert.isFalse(htmx.registerTransport('FETCH', async () => new Response('reserved')))
        assert.isTrue(htmx.registerTransport('valid', async () => new Response('ok')))
    })
})