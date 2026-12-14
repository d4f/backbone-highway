const fs = require('fs')
const path = require('path')
const webpack = require('webpack')
const HtmlWebpackPlugin = require('html-webpack-plugin')
const { version } = require('./package.json')

function escape (text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

// Keep links between the public operations and their implementations local
// to this checkout. Reject an unexpected shape instead of publishing empty code.
function annotatedMethods () {
  const lines = fs.readFileSync(path.join(__dirname, 'src/index.js'), 'utf8').split(/\r?\n/)
  return ['start', 'route', 'remove', 'go', 'currentRoute'].map(name => {
    const start = lines.findIndex(line => line.startsWith('  ' + name + ' ('))
    const end = lines.findIndex((line, i) => i > start && /^ {2}},?$/.test(line))
    if (start < 0 || end < 0) throw new Error('No implementation found for highway.' + name)
    const source = lines.slice(start, end + 1).map(line => line.slice(2)).join('\n')
    const summary = lines[start].trim().replace(/\s+\{$/, '').replace(' (', '(')
    const introduction = []
    for (let i = start - 1; i >= 0 && lines[i].startsWith('  //') && !lines[i].startsWith('  // #'); i--) {
      introduction.unshift(lines[i].slice(5).replace(/[\x60*]/g, '').replace(/^- @param /, ''))
    }
    const paragraphs = introduction.map(text => '<p>' + escape(text) + '</p>').join('')
    return '<details><summary><code>highway.' + escape(summary) +
      '</code></summary>' + paragraphs + '<pre><code>' + escape(source) + '</code></pre></details>'
  }).join('\n')
}

module.exports = {
  entry: path.join(__dirname, 'docs/router.js'),
  output: {
    path: path.join(__dirname, 'build/highway'),
    filename: 'router.js'
  },
  module: {
    rules: [{ test: /\.js$/, include: path.join(__dirname, 'docs'), loader: 'babel-loader' }]
  },
  plugins: [
    new webpack.optimize.UglifyJsPlugin({ comments: /^!|@license|@preserve/i }),
    new HtmlWebpackPlugin({
      template: path.join(__dirname, 'docs/index.html'),
      release: version,
      methods: annotatedMethods()
    })
  ]
}
