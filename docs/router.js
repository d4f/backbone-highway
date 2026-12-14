/* global document */
const highway = require('../dist/backbone-highway')
const Backbone = require('backbone')

const output = document.getElementById('result')
const trace = document.getElementById('trace')
const note = document.getElementById('note')
const call = document.getElementById('call')
const buttons = document.querySelectorAll('button[data-route]')

function select (name) {
  buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.route === name)))
}

function register (name, path, describe) {
  highway.route({
    name,
    path,
    before (state) {
      trace.textContent = 'before'
      state.resolve()
    },
    action (state) {
      const fragment = highway.currentRoute()
      select(name)
      output.textContent = fragment ? '#' + fragment : 'Home (empty fragment)'
      trace.textContent += ' → action'
      note.textContent = describe(state.params)
      call.textContent = name === 'invoice'
        ? 'highway.go({ path: ' + JSON.stringify('/' + fragment) + ' })'
        : 'highway.go(' + JSON.stringify({ name, params: state.params }, null, 2) + ')'
      state.resolve()
    },
    after (state) {
      trace.textContent += ' → after'
      state.resolve()
    }
  })
}

register('home', '/', () => 'The root path uses the home action.')
register('profile', '/users/:id', params => 'Named parameter: state.params.id = ' + params.id)
register('invoice', /^invoice\/(\d+)$/, params => 'RegExp capture: state.params[0] = ' + params[0])

const destinations = {
  home: 'home',
  profile: { name: 'profile', params: { id: 42 } },
  invoice: { path: '/invoice/81' },
  missing: 'unregistered'
}

buttons.forEach(button => button.addEventListener('click', () => {
  const name = button.dataset.route
  const previous = highway.currentRoute()
  const found = highway.go(destinations[name])
  if (!found) {
    select('missing')
    output.textContent = 'No matching route'
    trace.textContent = 'go → false'
    note.textContent = 'No controller ran. The address stays unchanged.'
    call.textContent = "highway.go('unregistered') // false"
  } else if (previous === highway.currentRoute()) {
    // Backbone does not trigger an unchanged fragment. Replay it for the demo.
    Backbone.history.loadUrl()
  }
}))

// Handle links to routes that are not in this guide, including old bookmarks.
Backbone.history.on('notfound', () => {
  select('missing')
  output.textContent = 'Unknown fragment'
  trace.textContent = 'No controller ran.'
  note.textContent = 'Choose a destination above to resume the demo.'
  call.textContent = 'highway.currentRoute() // ' + JSON.stringify(highway.currentRoute())
})

// Use hash history so static hosting under a subdirectory needs no rewrite rule.
highway.start({ pushState: false })
