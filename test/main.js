// glob pattern for all test files
var context = require.context('.', true, /.+\.spec\.js$/)

// Magic happening here !
context.keys().forEach(context)

module.exports = context
