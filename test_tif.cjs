const GeoTIFF = require('geotiff');
const fs = require('fs');

async function test() {
  const buffer = fs.readFileSync('c:/Users/ggggg/Desktop/森安遥视/SAR_opt_platform/release/sar_aligned_to_opt_1.8m_aligned.tif');
  const tiff = await GeoTIFF.fromArrayBuffer(buffer.buffer);
  const image = await tiff.getImage();
  const bbox = image.getBoundingBox();
  console.log("BoundingBox:", bbox);
  const rasters = await image.readRasters();
  console.log("Rasters width:", rasters.width, "height:", rasters.height);
  console.log("Number of bands:", rasters.length);
  const r = rasters[0];
  let min = Infinity, max = -Infinity;
  let zeros = 0, valid = 0;
  for (let i = 0; i < 100000; i++) {
    const val = r[i];
    if (val === 0 || isNaN(val) || val === -9999) {
      zeros++;
    } else {
      valid++;
      if (val < min) min = val;
      if (val > max) max = val;
    }
  }
  console.log("First 100000 pixels -> Min:", min, "Max:", max, "Zeros/NoData:", zeros, "Valid:", valid);
}

test().catch(console.error);
