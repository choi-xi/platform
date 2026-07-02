import * as GeoTIFF from 'geotiff';

/**
 * 读取本地 GeoTIFF 文件，解析其图像像素数据及地理边界
 * 并返回可在 Cesium SingleTileImageryProvider 中使用的 Canvas 和 Rectangle 参数。
 */
export async function parseGeoTiffToCanvas(file: File): Promise<{ canvas: HTMLCanvasElement, bbox: number[] }> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const tiff = await GeoTIFF.fromArrayBuffer(arrayBuffer);
    const image = await tiff.getImage();
    
    // 解析 BoundingBox (前提是 GeoTIFF 包含标准的 ModelTiepoint 等地理信息)
    let bbox = image.getBoundingBox();
    let [minX, minY, maxX, maxY] = bbox;
    
    // 粗略判断：如果坐标范围非常大，可能是 UTM 或其他投影，而不是标准的 EPSG:4326(经纬度)
    // 为了支持前端快速展示，遇到非经纬度投影时，强行重置到一个演示区域(如雅安市)，否则直接使用
    if (minX < -180 || maxX > 180 || minY < -90 || maxY > 90) {
      console.warn('该 TIF 的坐标似乎不是 WGS84(经纬度)，将使用演示区域包围盒代替。', bbox);
      // 雅安某处的一个小区域
      minX = 102.9;
      maxX = 103.1;
      minY = 29.9;
      maxY = 30.1;
      bbox = [minX, minY, maxX, maxY];
    }
    
    const width = image.getWidth();
    const height = image.getHeight();
    
    // 读取全分辨率像素数据
    const rasters = await image.readRasters() as any;
    const rw = rasters.width || width;
    const rh = rasters.height || height;
    
    // 限制最大渲染尺寸
    const MAX_DIM = 2048;
    let finalWidth = rw;
    let finalHeight = rh;
    let scaleDown = false;
    
    if (rw > MAX_DIM || rh > MAX_DIM) {
      const scale = Math.min(MAX_DIM / rw, MAX_DIM / rh);
      finalWidth = Math.floor(rw * scale);
      finalHeight = Math.floor(rh * scale);
      scaleDown = true;
      console.warn(`TIF 图像分辨率 (${rw}x${rh})，将被降采样到 ${finalWidth}x${finalHeight} 进行展示。`);
    }

    // 先在原始尺寸的 ImageData 中绘制
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = rw;
    tempCanvas.height = rh;
    const tempCtx = tempCanvas.getContext('2d');
    if (!tempCtx) throw new Error('无法创建 Canvas 2D 上下文');
    
    const imageData = tempCtx.createImageData(rw, rh);
    const data = imageData.data;
    
    const numBands = rasters.length;
    if (numBands === 1) {
      const r = rasters[0];
      let min = Infinity, max = -Infinity;
      for (let i = 0; i < r.length; i++) {
        if (r[i] !== 0 && !isNaN(r[i])) { // 排除 NoData
          if (r[i] < min) min = r[i];
          if (r[i] > max) max = r[i];
        }
      }
      const range = max - min || 1;
      
      for (let i = 0; i < data.length; i += 4) {
        const idx = i / 4;
        const val = r[idx];
        if (val === 0 || isNaN(val) || val === -9999) {
          data[i+3] = 0; // 完全透明
        } else {
          const c = ((val - min) / range) * 255;
          data[i] = c; data[i+1] = c; data[i+2] = c;
          data[i+3] = 255;
        }
      }
    } else if (numBands >= 3) {
      const r = rasters[0], g = rasters[1], b = rasters[2];
      // 简单判断是否是 16bit
      let needsScaling = false;
      for (let i = 0; i < 1000 && i < r.length; i++) {
        if (r[i] > 255 || g[i] > 255 || b[i] > 255) {
          needsScaling = true; break;
        }
      }
      
      for (let i = 0; i < data.length; i += 4) {
        const idx = i / 4;
        const rv = r[idx], gv = g[idx], bv = b[idx];
        if ((rv === 0 && gv === 0 && bv === 0) || isNaN(rv)) {
          data[i+3] = 0; // 黑边去底
        } else {
          data[i] = needsScaling ? (rv / 256) : rv;
          data[i+1] = needsScaling ? (gv / 256) : gv;
          data[i+2] = needsScaling ? (bv / 256) : bv;
          data[i+3] = 255;
        }
      }
    }

    tempCtx.putImageData(imageData, 0, 0);

    let finalCanvas = tempCanvas;
    if (scaleDown) {
      finalCanvas = document.createElement('canvas');
      finalCanvas.width = finalWidth;
      finalCanvas.height = finalHeight;
      const fCtx = finalCanvas.getContext('2d');
      fCtx?.drawImage(tempCanvas, 0, 0, finalWidth, finalHeight);
    }

    return { canvas: finalCanvas, bbox };
  } catch (error) {
    console.error('GeoTIFF 解析失败:', error);
    throw error;
  }
}
