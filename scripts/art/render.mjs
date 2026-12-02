import fs from 'fs';
export default async ({send, wait, args}) => {
  const [url, out, w, h] = args;
  await send('Emulation.setDeviceMetricsOverride', {width: +w, height: +h, deviceScaleFactor: 1, mobile: false});
  await send('Page.navigate', {url}); await wait(2500);
  const s = await send('Page.captureScreenshot', {format: 'png'});
  fs.writeFileSync(out, Buffer.from(s.data, 'base64'));
};
