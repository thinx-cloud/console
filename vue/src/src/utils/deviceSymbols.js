// Device symbol images, shared by Devices and DeviceDetail (D-04, D-06).
//
// import.meta.glob replaces the frozen tree's webpack context loader. The pattern is relative
// and matches exactly b_medium_01.png .. b_medium_73.png; Vite resolves each to a hashed asset
// URL (assetsInlineLimit is 0, so they stay files and satisfy the CSP img-src).
const modules = import.meta.glob('../assets/thinx/ioticons/b_medium_[0-9][0-9].png', {
  eager: true,
  query: '?url',
  import: 'default',
});

// File name (b_medium_NN.png) -> asset URL.
export const DEVICE_SYMBOLS = Object.fromEntries(
  Object.entries(modules).map(([path, url]) => [path.split('/').pop(), url]),
);
