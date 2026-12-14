import _ from 'underscore'
import Backbone from 'backbone'
import store from './store'

// Backbone has no unroute method. Track only handlers created by this router,
// so rebuilding it cannot leave a deleted pattern active or remove other routers.
let ownedHandlers = []

function register (router, route) {
  router.route(route.get('path'), route.get('name'), route.get('action'))
  ownedHandlers.push(Backbone.history.handlers[0])
}

export default {
  register,

  create () {
    const history = Backbone.history
    history.handlers = _.difference(history.handlers, ownedHandlers)
    ownedHandlers = []
    const definitions = store.getDefinitions()
    const Router = Backbone.Router.extend(_.omit(definitions, 'routes'))
    const router = new Router()

    // Bind both kinds of paths in a single pass. Backbone prepends handlers,
    // so the first declaration wins even when string and RegExp paths overlap.
    router.routes = definitions.routes
    _.each(store.getRoutes().reverse(), route => register(router, route))
    return router
  },

  start (options) {
    if (!Backbone.History.started) {
      return Backbone.history.start(
        _.pick(options, ['pushState', 'hashChange', 'silent', 'root'])
      )
    }

    return null
  },

  restart () {
    Backbone.history.stop()
    Backbone.history.start()
  }
}
