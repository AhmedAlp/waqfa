// Bundles the 3D scenes and the parts of three.js they use into src/ui/world.js.
require('esbuild').buildSync({ entryPoints: [__dirname + '/../src/world/index.js'], outfile: __dirname + '/../src/ui/world.js', bundle: true, minify: true, format: 'iife', target: 'chrome130', legalComments: 'inline' });
