import _ from 'underscore'

function createStore () {
  const data = {}
  const keys = {}
  let lastRoute = null

  function get (key) {
    return keys[key]
  }

  function set (key, value) {
    keys[key] = value
  }

  function save (route) {
    // Retrieve route name
    const name = route.get('name')

    // If route is already declared throw an error
    if (_.has(data, name)) {
      throw new Error(`[ highway ] Route named ${name} already declared`)
    }

    // Store new route
    data[name] = route
  }

  function find (search) {
    if (_.isString(search.path)) {
      const options = get('options') || {}
      search.path = search.path.replace(options.root || '', '').replace(/^(\/|#)/, '')
    }

    if (_.has(data, search.name)) return data[search.name]
    if (!_.isString(search.path)) return

    return _.find(data, route => route.pathRegExp && route.pathRegExp.test(search.path))
  }

  function remove (search) {
    const route = find(search)

    if (!route) return

    delete data[route.get('name')]

    return route
  }

  function getDefinitions () {
    const routes = {}
    const controllers = {}

    _.forEach(data, (route, name) => {
      const path = route.get('path')
      // Object keys would silently turn RegExp instances into strings.
      if (!_.isRegExp(path)) routes[path] = name
    })

    _.forEach(data, (route, name) => {
      controllers[name] = route.get('action')
    })

    return _.extend({ routes }, controllers)
  }

  function getRoutes () {
    return _.filter(data, route => route.get('path') != null)
  }

  function getLastRoute () {
    return lastRoute
  }

  function setLastRoute (route) {
    lastRoute = route
  }

  return {
    get,
    set,
    save,
    find,
    remove,
    getDefinitions,
    getRoutes,
    getLastRoute,
    setLastRoute
  }
}

export default createStore()
