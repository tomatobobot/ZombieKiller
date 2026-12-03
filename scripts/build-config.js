// Identifiers and strings may change; public DOM/Three.js/iframe properties must not.
const obfuscation = {
  compact: true,
  seed: 1022,
  target: 'browser-no-eval',
  identifierNamesGenerator: 'hexadecimal',
  renameGlobals: true,
  renameProperties: false,
  ignoreImports: true,
  stringArray: true,
  stringArrayThreshold: 0.75,
  stringArrayEncoding: [],
  stringArrayCallsTransform: false,
  controlFlowFlattening: false,
  deadCodeInjection: false,
  debugProtection: false,
  selfDefending: false,
  disableConsoleOutput: false,
  sourceMap: false,
  log: false
};

const htmlMinification = {
  collapseWhitespace: true,
  conservativeCollapse: true,
  collapseBooleanAttributes: true,
  removeComments: true,
  removeRedundantAttributes: true,
  removeAttributeQuotes: false,
  minifyJS: false
};

export { obfuscation, htmlMinification };
