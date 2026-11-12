import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.js'],
  format: ['cjs', 'esm'],
  dts: false,
  clean: true,
  sourcemap: true,
  injectStyle: true,
  loader: {
    '.js': 'jsx',
    '.jsx': 'jsx',
  },
  esbuildOptions(options) {
    options.jsx = 'automatic';
  },
  external: [
    'react',
    'react-dom',
    'react-bootstrap',
    'bootstrap',
    'react-youtube',
    'react-webcam',
    '@mediapipe/tasks-vision',
  ],
});

