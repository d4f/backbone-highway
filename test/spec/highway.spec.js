const assert = require('assert')
const isFunction = require('lodash/isFunction')
const isObject = require('lodash/isObject')

const highway = require('../../dist/backbone-highway')

const location = window.location

const definitions = {
  home: {
    name: 'home',
    path: '/',
    action (state) {
      return state.resolve()
    }
  },
  profile: {
    name: 'profile',
    path: '/users/:id',
    action (state) {
      return state.resolve(state.params.id)
    }
  },
  optional: {
    name: 'optional',
    path: '/optional(/path/:param)',
    action (state) {
      return state.resolve(state.params.param)
    }
  }
}

describe('Backbone.Highway', () => {
  it('should expose a public API', () => {
    assert.ok(isFunction(highway.start))
    assert.ok(highway.start.length === 1)

    assert.ok(isFunction(highway.route))
    assert.ok(highway.route.length === 1)

    assert.ok(isFunction(highway.go))
    assert.ok(highway.go.length === 1)

    assert.ok(isFunction(highway.reload))
    assert.ok(isFunction(highway.restart))

    assert.ok(isObject(highway.store))
  })

  it('should register routes using the `route` method', () => {
    // Declare some routes
    const homeRoute = highway.route(definitions.home)
    const profileRoute = highway.route(definitions.profile)
    const optionalRoute = highway.route(definitions.optional)

    assert.ok(isFunction(homeRoute.get))
    assert.ok(isFunction(homeRoute.set))
    assert.ok(isFunction(homeRoute.parse))
    assert.ok(isFunction(homeRoute.configure))
    assert.ok(isFunction(homeRoute.execute))
    assert.ok(isFunction(homeRoute.getActionWrapper))
    assert.ok(isFunction(homeRoute.getNavigateOptions))

    assert.equal(homeRoute.get('name'), 'home')
    assert.equal(homeRoute.get('path'), '')
    assert.ok(isFunction(homeRoute.get('action')))

    assert.equal(profileRoute.get('name'), 'profile')
    assert.equal(profileRoute.get('path'), 'users/:id')
    assert.ok(isFunction(profileRoute.get('action')))

    assert.equal(optionalRoute.get('name'), 'optional')
    assert.equal(optionalRoute.get('path'), 'optional(/path/:param)')
    assert.ok(isFunction(optionalRoute.get('action')))
  })

  const matches = []
  it('accepts a RegExp definition before startup', () => {
    const pattern = /^reports\/(\d+)\/(summary|detail)$/i
    const route = highway.route({
      name: 'reports',
      path: pattern,
      action (state) {
        matches.push(state.params)
        state.resolve()
      }
    })
    assert.strictEqual(route.get('path'), pattern)
  })

  const fallback = []
  it('registers a pattern after a more specific string definition', () => {
    highway.route({
      name: 'users-fallback',
      path: /^users\/(.*)$/,
      action (state) {
        fallback.push(state.params[0])
        state.resolve()
      }
    })
  })

  it('should start the router using `start` method', () => {
    highway.start()
  })

  it('preserves declaration order across string and pattern routes', () => {
    assert.strictEqual(highway.go({ path: '/users/88' }), true)
    assert.deepStrictEqual(fallback, [])
    assert.strictEqual(highway.go({ path: '/users/88/detail' }), true)
    assert.deepStrictEqual(fallback, ['88/detail'])
    highway.remove({ name: 'users-fallback' })
  })

  it('uses a concrete path and passes captures in order for pattern routes', () => {
    assert.strictEqual(highway.go({ path: '/reports/12/summary' }), true)
    assert.deepStrictEqual(matches, [['12', 'summary']])
    assert.strictEqual(highway.go({ path: '/reports/not-a-number/detail' }), false)
    assert.strictEqual(highway.go({ name: 'reports', path: '/Reports/73/detail' }), true)
    assert.deepStrictEqual(matches, [['12', 'summary'], ['73', 'detail']])
    assert.throws(() => highway.go('reports'), /concrete path/)
    assert.throws(() => highway.go({ name: 'reports', path: '/unrelated' }), /does not match/)
    assert.strictEqual(location.pathname, '/Reports/73/detail')
  })

  it('registers and removes a dynamic RegExp without leaving a stale history handler', () => {
    const backbone = require('backbone')
    const seen = []
    const external = new backbone.Router()
    external.route(/^outside$/, 'external', () => seen.push('outside'))
    highway.route({
      name: 'invoice',
      path: /^invoice\/(\d+)$/,
      action (state) {
        seen.push(state.params[0])
        state.resolve()
      }
    })
    assert.strictEqual(highway.go({ path: '/invoice/501' }), true)
    highway.remove({ name: 'invoice' })
    assert.strictEqual(highway.go({ path: '/invoice/502' }), false)
    assert.strictEqual(backbone.history.loadUrl('invoice/503'), false)
    assert.strictEqual(backbone.history.loadUrl('outside'), true)
    assert.deepStrictEqual(seen, ['501', 'outside'])
    assert.strictEqual(highway.go({ path: '/reports/77/detail' }), true)
    assert.deepStrictEqual(matches[matches.length - 1], ['77', 'detail'])
  })

  it('matches a root fragment without mutating the navigation object', () => {
    const to = { name: 'pattern-root', path: '/' }
    let captures
    highway.route({
      name: 'pattern-root',
      path: /^$/,
      action (state) {
        captures = state.params
        state.resolve()
      }
    })
    assert.strictEqual(highway.go(to), true)
    assert.deepStrictEqual(to, { name: 'pattern-root', path: '/' })
    assert.deepStrictEqual(captures, [])
    highway.remove({ name: 'pattern-root' })
  })

  it('rejects stateful patterns before registering a handler', () => {
    assert.throws(() => highway.route({ name: 'global', path: /invoice/g, action () {} }), /stateful/)
    assert.strictEqual(highway.store.find({ name: 'global' }), undefined)
  })

  it('should execute routes using the `go` method', () => {
    assert.ok(
      highway.go({ name: 'profile', params: { id: 42 } })
    )
    assert.equal(location.pathname, '/users/42')

    assert.ok(
      highway.go({ name: 'home' })
    )
    assert.equal(location.pathname, '/')

    assert.ok(
      highway.go({ name: 'optional', params: { param: 'param' } })
    )
    assert.equal(location.pathname, '/optional/path/param')

    assert.ok(
      !highway.go({ name: 'inexisting-route' })
    )

    assert.ok(
      highway.go({ name: 'optional' })
    )
    assert.equal(location.pathname, '/optional')

    assert.ok(
      highway.go({ path: '/users/42' })
    )
    assert.equal(location.pathname, '/users/42')

    assert.ok(
      highway.go({ name: 'home', query: { test: 'query' } })
    )
    assert.equal(location.pathname, '/')
    assert.equal(location.search, '?test=query')
  })

  it('should remove an existing route using the `remove` method', () => {
    highway.route({
      name: 'simple',
      path: '/simple',
      action () {}
    })

    const simpleRoute = highway.remove({ name: 'simple' })
    checkRoute(simpleRoute, 'simple')

    highway.route({
      name: 'params',
      path: '/path/:control/params',
      action () {}
    })

    const paramsRoute = highway.remove({ path: '/path/with/params' })
    checkRoute(paramsRoute, 'params')

    function checkRoute (route, name) {
      assert.ok(route)

      const routeName = route.get('name')
      const routePath = route.get('path')

      assert.equal(routeName, name)
      assert.equal(highway.router[routeName], undefined)
      assert.equal(highway.router.routes[routePath], undefined)
    }
  })

  it('rejects duplicate names without replacing the original route', () => {
    const original = highway.store.find({ name: 'profile' })
    assert.throws(() => highway.route(definitions.profile), /already declared/)
    assert.strictEqual(highway.store.find({ name: 'profile' }), original)
  })

  it('rejects invalid navigation and distinguishes unknown routes', () => {
    assert.throws(() => highway.go(null), /string or an object/)
    assert.throws(() => highway.go({}), /missing a "name" or "path"/)
    const previous = location.href
    assert.strictEqual(highway.go('unregistered'), false)
    assert.strictEqual(location.href, previous)
  })

  it('updates the address silently when trigger is disabled', () => {
    let calls = 0
    highway.route({
      name: 'silent',
      path: '/silent/:id',
      action (state) {
        calls++
        state.resolve()
      }
    })
    assert.strictEqual(highway.go({ name: 'silent', params: { id: 8 }, trigger: false }), true)
    assert.strictEqual(location.pathname, '/silent/8')
    assert.strictEqual(calls, 0)
    assert.strictEqual(highway.go({ path: '/silent/9' }), true)
    assert.strictEqual(calls, 1)
  })

  it('waits for v2 middleware and action callbacks in order', () => {
    const calls = []
    let proceed
    const route = highway.route({
      name: 'ordered',
      path: '/ordered/:id',
      before: [state => {
        calls.push('before:' + state.params.id)
        proceed = state.resolve
      }],
      action (state) {
        calls.push('action:' + state.params.id)
        state.resolve()
      },
      after: [state => {
        calls.push('after:' + state.params.id)
        state.resolve()
      }]
    })
    const pending = route.execute('42')
    assert.deepStrictEqual(calls, ['before:42'])
    proceed()
    return pending.then(() => {
      assert.deepStrictEqual(calls, ['before:42', 'action:42', 'after:42'])
    })
  })

  it('does not execute the controller or after hooks after a rejected before hook', () => {
    const calls = []
    const errors = []
    const route = highway.route({
      name: 'guarded',
      path: '/guarded',
      before: [state => state.reject(new Error('denied'))],
      action (state) {
        calls.push('action')
        state.resolve()
      },
      after: [state => {
        calls.push('after')
        state.resolve()
      }]
    })
    const original = console.error
    console.error = (label, error) => errors.push(error.message)
    const restore = () => { console.error = original }
    return Promise.resolve().then(() => route.execute()).then(() => {
      restore()
      assert.deepStrictEqual(calls, [])
      assert.strictEqual(errors.length, 1)
      assert.ok(/guarded.*before/.test(errors[0]))
    }, error => {
      restore()
      throw error
    })
  })

  it('should receive query params in route `action` method', (done) => {
    highway.route({
      name: 'test-action-query',
      path: '/test/action/query',
      action (state) {
        assert.ok(isObject(state.query))
        assert.equal(state.query.hello, 'world')

        state.resolve()
        done()
      }
    })

    assert.ok(
      highway.go({ name: 'test-action-query', query: { hello: 'world' } })
    )
  })
})
