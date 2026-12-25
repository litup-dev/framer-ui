// iOS 홈 화면 웹앱의 시작 화면 이미지(apple-touch-startup-image)를 생성한다.
// iOS 는 이 이미지가 없으면 첫 페인트 전까지 빈(다크 모드에서는 검정) 화면을 보여준다.
// 사용: node scripts/generate-splash.mjs  → public/splash/iphone-<w>x<h>.png
// 기기 목록을 바꾸면 app/splash-images.ts 도 같이 갱신한다(이 파일의 DEVICES 를 그대로 import 해서 쓴다).
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { DEVICES } from "../app/splash-devices.mjs";

const LOGO = "public/images/logo_color.png";
const OUT = "public/splash";
const BG = "#ffffff"; // manifest background_color 와 같아야 한다.
const LOGO_WIDTH_RATIO = 0.42; // 화면 폭 대비 로고 폭

mkdirSync(OUT, { recursive: true });

for (const d of DEVICES) {
  const w = d.width * d.ratio;
  const h = d.height * d.ratio;
  const logoSize = Math.round(w * LOGO_WIDTH_RATIO);
  const logo = await sharp(LOGO).resize(logoSize, logoSize, { fit: "contain", background: BG }).toBuffer();
  await sharp({ create: { width: w, height: h, channels: 3, background: BG } })
    .composite([{ input: logo, gravity: "center" }])
    .png({ compressionLevel: 9, palette: true })
    .toFile(`${OUT}/iphone-${w}x${h}.png`);
  console.log(`${OUT}/iphone-${w}x${h}.png`);
}
