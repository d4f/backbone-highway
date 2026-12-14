(function (global, factory) {
	typeof exports === 'object' && typeof module !== 'undefined' ? module.exports = factory(require('underscore'), require('backbone'), require('url-composer')) :
	typeof define === 'function' && define.amd ? define(['underscore', 'backbone', 'url-composer'], factory) :
	(global.Backbone = global.Backbone || {}, global.Backbone.Highway = factory(global._,global.Backbone,global.urlComposer));
}(this, (function (_,Backbone,urlComposer) { 'use strict';

_ = 'default' in _ ? _['default'] : _;
Backbone = 'default' in Backbone ? Backbone['default'] : Backbone;
urlComposer = 'default' in urlComposer ? urlComposer['default'] : urlComposer;

function createStore () {
  var data = {};
  var keys = {};
  var lastRoute = null;

  function get (key) {
    return keys[key]
  }

  function set (key, value) {
    keys[key] = value;
  }

  function save (route) {
    // Retrieve route name
    var name = route.get('name');

    // If route is already declared throw an error
    if (_.has(data, name)) {
      throw new Error(("[ highway ] Route named " + name + " already declared"))
    }

    // Store new route
    data[name] = route;
  }

  function find (search) {
    if (_.isString(search.path)) {
      var options = get('options') || {};
      search.path = search.path.replace(options.root || '', '').replace(/^(\/|#)/, '');
    }

    if (_.has(data, search.name)) { return data[search.name] }
    if (!_.isString(search.path)) { return }

    return _.find(data, function (route) { return route.pathRegExp && route.pathRegExp.test(search.path); })
  }

  function remove (search) {
    var route = find(search);

    if (!route) { return }

    delete data[route.get('name')];

    return route
  }

  function getDefinitions () {
    var routes = {};
    var controllers = {};

    _.forEach(data, function (route, name) {
      var path = route.get('path');
      // Object keys would silently turn RegExp instances into strings.
      if (!_.isRegExp(path)) { routes[path] = name; }
    });

    _.forEach(data, function (route, name) {
      controllers[name] = route.get('action');
    });

    return _.extend({ routes: routes }, controllers)
  }

  function getRoutes () {
    return _.filter(data, function (route) { return route.get('path') != null; })
  }

  function getLastRoute () {
    return lastRoute
  }

  function setLastRoute (route) {
    lastRoute = route;
  }

  return {
    get: get,
    set: set,
    save: save,
    find: find,
    remove: remove,
    getDefinitions: getDefinitions,
    getRoutes: getRoutes,
    getLastRoute: getLastRoute,
    setLastRoute: setLastRoute
  }
}

var store = createStore();

// Backbone has no unroute method. Track only handlers created by this router,
// so rebuilding it cannot leave a deleted pattern active or remove other routers.
var ownedHandlers = [];

function register (router, route) {
  router.route(route.get('path'), route.get('name'), route.get('action'));
  ownedHandlers.push(Backbone.history.handlers[0]);
}

var BackboneRouter = {
  register: register,

  create: function create () {
    var history = Backbone.history;
    history.handlers = _.difference(history.handlers, ownedHandlers);
    ownedHandlers = [];
    var definitions = store.getDefinitions();
    var Router = Backbone.Router.extend(_.omit(definitions, 'routes'));
    var router = new Router();

    // Bind both kinds of paths in a single pass. Backbone prepends handlers,
    // so the first declaration wins even when string and RegExp paths overlap.
    router.routes = definitions.routes;
    _.each(store.getRoutes().reverse(), function (route) { return register(router, route); });
    return router
  },

  start: function start (options) {
    if (!Backbone.History.started) {
      return Backbone.history.start(
        _.pick(options, ['pushState', 'hashChange', 'silent', 'root'])
      )
    }

    return null
  },

  restart: function restart () {
    Backbone.history.stop();
    Backbone.history.start();
  }
};

var trigger = {
  dispatch: function dispatch (evt, params) {
    var ref = store.get('options');
    var dispatcher = ref.dispatcher;

    if (_.isString(evt)) {
      evt = { name: evt };
    }

    if (!dispatcher) {
      throw new Error(("[ highway ] Event '" + (evt.name) + "' could not be triggered, missing dispatcher"))
    }

    params = evt.params || params;

    console.log(("Trigger event " + (evt.name) + ", params:"), params);

    dispatcher.trigger(evt.name, { params: params });
  },

  exec: function exec (options) {
    var this$1 = this;

    var name = options.name;
    var events = options.events;
    var params = options.params;

    if (!_.isEmpty && !_.isArray(events)) {
      throw new Error(("[ highway ] Route events definition for " + name + " needs to be an Array"))
    }

    if (!_.isArray(events)) { events = [events]; }

    return Promise.all(
      _.map(events, function (evt) {
        if (_.isFunction(evt)) {
          return new Promise(function (resolve, reject) {
            evt({ resolve: resolve, reject: reject, params: params });
            return null
          })
        }

        this$1.dispatch(evt, params);
        return Promise.resolve()
      })
    )
  }
};

var errorRouteNames = ['404'];

var defaultDefinition = {
  name: null,
  path: null,
  action: null
};

var defaultNavigateOptions = {
  trigger: true,
  replace: false
};

function Route (definition) {
  // TODO Verify definition, throw errors if it's not compliant

  // Store route definition
  this.definition = _.extend({}, defaultDefinition, definition);

  this.configure();
}

Route.prototype = {
  get: function get (property) {
    return this.definition[property]
  },

  set: function set (property, value) {
    this.definition[property] = value;
  },

  parse: function parse (ref) {
    var params = ref.params;
    var query = ref.query;

    if (_.isRegExp(this.get('path'))) {
      throw new Error('[ highway.go ] A RegExp route needs a concrete path')
    }
    return urlComposer.build({ path: this.get('path'), params: params, query: query })
  },

  configure: function configure () {
    // Extract relevant parameters from route definition
    var ref = this.definition;
    var name = ref.name;
    var path = ref.path;

    // Check if a path was defined and that the route is not a special error route
    if (path && !_.includes(errorRouteNames, name)) {
      // Remove heading slash from path
      if (_.isString(path)) {
        path = path.replace(/^(\/|#)/, '');
      }

      // A shared pattern must produce the same result on every test and exec.
      if (_.isRegExp(path) && (path.global || path.sticky)) {
        throw new Error('[ highway ] A route cannot use a stateful RegExp (g or y)')
      }
      this.pathRegExp = _.isRegExp(path) ? path : urlComposer.regex(path);

      // Reset path after modifying it
      this.set('path', path);
    }

    // Override the given action with the wrapped action
    this.set('action', this.getActionWrapper());
  },

  execute: function execute () {
    var args = [], len = arguments.length;
    while ( len-- ) args[ len ] = arguments[ len ];

    return this.get('action').apply(void 0, args)
  },

  getActionWrapper: function getActionWrapper () {
    // Extract relevant parameters from route definition
    var ref = this.definition;
    var name = ref.name;
    var path = ref.path;
    var action = ref.action;
    var before = ref.before;
    var after = ref.after;

    // Wrap the route action
    return function actionWrapper () {
      var args = [], len = arguments.length;
      while ( len-- ) args[ len ] = arguments[ len ];

      // Native Backbone RegExp routes have positional captures, not named tokens.
      var params = _.isRegExp(path) ? args : urlComposer.params(path, args);

      // Create promise for async handling of controller execution
      return new Promise(function (resolve, reject) {
        // Trigger `before` events/middlewares
        if (before) {
          return trigger.exec({ name: name, events: before, params: params })
            .then(
              // Execute original route action passing route params and promise flow controls
              function () { return Promise.resolve(
                action({ resolve: resolve, reject: reject, params: params, query: parseQuery() })
              ); },
              function () { return reject(
                new Error(("[ backbone-highway ] Route \"" + name + "\" was rejected by a \"before\" middleware"))
              ); }
            )
        }

        // Just execute action if no `before` events are declared
        return Promise.resolve(
          action({ resolve: resolve, reject: reject, params: params, query: parseQuery() })
        )
      })
        // Wait for promise resolve
        .then(function (result) {
          // Trigger `after` events/middlewares
          if (after) {
            return trigger.exec({ name: name, events: after, params: params })
          }

          return true
        }).catch(function (err) {
          // TODO What should we do when the action is rejected
          console.error('caught action error', err);
        })
    }
  },

  getNavigateOptions: function getNavigateOptions (options) {
    return _.extend({}, defaultNavigateOptions, _.pick(options, ['trigger', 'replace']))
  }
};

function parseQuery () {
  var result = {};
  var query = window.location.search || '';

  query = query.replace(/^.*?\?/, '');

  var pairs = query.split('&');

  _.forEach(pairs, function (pair) {
    var ref = pair.split('=');
    var key = ref[0];
    var value = ref[1];

    result[key] = value;
  });

  return result
}

var defaultOptions = {
  // #### Backbone History options
  // Docs: http://backbonejs.org/#History

  // Use html5 pushState
  pushState: true,

  // Root url for pushState
  root: '',

  // Set to false to force page reloads for old browsers
  hashChange: true,

  // Don't trigger the initial route
  silent: false,

  // #### Backbone.Highway specific options

  // Print out debug information
  debug: false,

  // Event aggregator instance
  dispatcher: null
};

// Method to execute the 404 controller
var error404 = function () {
  // Retrieve the 404 controller
  var error = store.find({ name: '404' });

  // Check if it was actually defined
  if (error) {
    // Execute a 404 controller
    error.execute();
  }
};

// #### Highway public API definition
var highway = {
  // **Initialize the Backbone.Highway router**
  // - *@param {Object} **options** - Object to override default router configuration*
  start: function start (options) {
    // Extend default options
    options = _.extend({}, defaultOptions, options);

    // Store options in global store
    store.set('options', options);

    // Instantiate Backbone.Router
    this.router = BackboneRouter.create();

    // Start Backbone.history
    var existingRoute = BackboneRouter.start(options);

    // Check if the first load route exists, if not and
    // the router is not started silently try to execute 404 controller
    if (!existingRoute && !options.silent) { error404(); }
  },

  // **Register a route to the Backbone.Highway router**
  // - *@param {Object} **definition** - The route definition*
  route: function route (definition) {
    // Create a new route using the given definition
    var route = new Route(definition);

    // Store the route in the global store
    store.save(route);

    // Check if Backbone.Router is already started
    if (this.router && route.get('path')) {
      // Dynamically declare route to Backbone.Router
      BackboneRouter.register(this.router, route);
    }

    return route
  },

  // **Remove a registered route from the router**
  // - *@param {Object} **search** - Object containing the route `name` or a `path` which will be matched against defined routes*
  remove: function remove (definition) {
    // Remove route from store
    var route = store.remove(definition);

    if (!route) { return }

    if (this.router) { this.router = BackboneRouter.create(); }

    return route
  },

  // **Navigate to a declared route using its name or path**
  // - *@param {Mixed} **to** - Route name or Object describing where to navigate*
  go: function go (to) {
    if (!_.isString(to) && !_.isObject(to)) {
      throw new Error(("[ highway.go ] Navigate option needs to be a string or an object, got \"" + to + "\""))
    } else if (_.isObject(to) && !to.name && !to.path) {
      throw new Error('[ highway.go ] Navigate object is missing a "name" or "path" key')
    }

    // Normalize without storing a generated path on the caller's object.
    to = _.isString(to) ? { name: to } : _.clone(to);
    if (to.path != null && !_.isString(to.path)) {
      throw new Error('[ highway.go ] Expected a concrete path string')
    }

    // Find the route instance
    var route = store.find(to);

    // Check if the route exists
    if (!route) {
      error404();
      return false
    }

    if (_.isRegExp(route.get('path')) && to.path != null && !route.pathRegExp.test(to.path)) {
      throw new Error('[ highway.go ] The concrete path does not match the route')
    }

    // Parse the route path passing in arguments
    if (to.path == null) {
      to.path = route.parse({ params: to.args || to.params, query: to.query });
    }

    // Execute Backbone.Router navigate
    this.router.navigate(to.path, route.getNavigateOptions(to));

    // Retrieve last executed route
    var lastRoute = store.getLastRoute();

    // Force re-executing of the same route
    if (to.force && lastRoute && route.get('name') === lastRoute.get('name')) {
      this.reload();
    }

    // Store the last executed route
    store.setLastRoute(route);

    return true
  },

  // return the current route
  currentRoute: function currentRoute () {
    return Backbone.history.getFragment()
  },

  // Reload current route by restarting `Backbone.history`.
  reload: BackboneRouter.restart,

  // Alias for `reload` method.
  restart: BackboneRouter.restart,

  // Export the highway store
  store: store
};

return highway;

})));
