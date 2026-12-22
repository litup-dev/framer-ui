import { DEVICES } from "./splash-devices.mjs";

// layout.tsx 의 metadata.appleWebApp.startupImage 에 그대로 넣는다.
// 이미지는 `node scripts/generate-splash.mjs` 로 public/splash 에 만든다.
export const APPLE_STARTUP_IMAGES = DEVICES.map((d) => ({
  url: `/splash/iphone-${d.width * d.ratio}x${d.height * d.ratio}.png`,
  media:
    `(device-width: ${d.width}px) and (device-height: ${d.height}px) ` +
    `and (-webkit-device-pixel-ratio: ${d.ratio}) and (orientation: portrait)`,
}));
