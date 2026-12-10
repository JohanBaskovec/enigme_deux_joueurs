# Vendored libraries

Copied unmodified from npm, so the game keeps working without a build step.

| File | Package | License |
| --- | --- | --- |
| `qrcode.mjs` | [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4 (`dist/qrcode.mjs`) | MIT (header in the file) |
| `jsQR.js` | [jsQR](https://github.com/cozmo/jsQR) 1.4.0 (`dist/jsQR.js`) | Apache-2.0 (`LICENSE-jsQR.txt`) |

`jsQR.js` is only loaded when the browser has no built-in QR reader (`BarcodeDetector`), e.g. Safari on iPhone.
