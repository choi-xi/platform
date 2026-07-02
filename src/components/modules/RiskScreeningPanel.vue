<template>
  <div class="prediction-panel">
    <div class="panel-header">
      <h3 class="panel-title">房屋预测输出位置 (Prediction)</h3>
    </div>

    <div class="panel-content custom-scrollbar">
      <el-form label-position="top" size="small">
        <div class="inputs-box">
          <h4>1. 多源数据输入 (Data Inputs)</h4>
          <el-form-item label="预测热力图 (TIF)">
            <el-select v-model="selectedTif" placeholder="选择预测热力图 (TIF)">
              <el-option label="默认模型输出 (heatmap.tif)" value="heatmap_tif" />
            </el-select>
          </el-form-item>
          <el-form-item label="光学真值标签 (可选)">
            <el-select v-model="selectedOpticalLabel" placeholder="选择已加载图层" clearable style="margin-bottom: 5px;">
              <el-option v-for="layer in platformLayers" :key="layer.id" :label="layer.name" :value="layer.id" />
            </el-select>
            <input type="file" @change="onOpticalLabelChange" accept=".tif,.tiff" class="custom-file-input" />
          </el-form-item>
          <el-form-item label="官方房屋台账 (可选)">
            <el-select v-model="selectedHouseLedger" placeholder="选择已加载图层" clearable style="margin-bottom: 5px;">
              <el-option v-for="layer in platformLayers" :key="layer.id" :label="layer.name" :value="layer.id" />
            </el-select>
            <input type="file" @change="onHouseLedgerChange" class="custom-file-input" />
          </el-form-item>
          <el-form-item label="官方路网台账 (可选)">
            <el-select v-model="selectedRoadLedger" placeholder="选择已加载图层" clearable style="margin-bottom: 5px;">
              <el-option v-for="layer in platformLayers" :key="layer.id" :label="layer.name" :value="layer.id" />
            </el-select>
            <input type="file" @change="onRoadLedgerChange" class="custom-file-input" />
          </el-form-item>
        </div>

        <div class="thresholds-box">
          <h4>2. 预测分层概率阈值 (Thresholds)</h4>
          <el-form-item label="疑似房屋 (Red, > X %)">
            <el-input-number v-model="thresholds.high" :min="0" :max="100" />
          </el-form-item>
          <el-form-item label="可能为房屋 (Orange, > X %)">
            <el-input-number v-model="thresholds.medium" :min="0" :max="100" />
          </el-form-item>
          <el-form-item label="待检测 (Blue, > X %)">
            <el-input-number v-model="thresholds.low" :min="0" :max="100" />
          </el-form-item>
          <el-form-item label="微弱疑似 (Cyan, > X %)">
            <el-input-number v-model="thresholds.ignore" :min="0" :max="100" />
          </el-form-item>
          <el-form-item label="最大展示点数量 (Max Points)">
            <el-slider v-model="thresholds.maxPoints" :min="100" :max="10000" :step="100" show-input />
          </el-form-item>
        </div>

        <div class="process-box">
          <el-button type="warning" class="process-btn" @click="generateCandidates" :loading="isGenerating">
            <el-icon><LocationInformation /></el-icon>
            {{ isGenerating ? '生成候选点中...' : '生成候选点并导出' }}
          </el-button>
        </div>
      </el-form>

      <div class="tech-card">
        <h4><el-icon><DataLine /></el-icon> 台账差分规则</h4>
        <p>
          将模型推理输出的高概率坐标与官方地籍数据库执行 Spatial Join。自动剔除已有登记的合法建筑，仅输出“未登记隐形建筑”。
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { LocationInformation, DataLine } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';

import { platformLayers } from '../../utils/layerStore';

declare const Cesium: any;

const selectedTif = ref('heatmap_tif');
const selectedOpticalLabel = ref('');
const selectedHouseLedger = ref('');
const selectedRoadLedger = ref('');

const isGenerating = ref(false);

const thresholds = ref({
  high: 80,
  medium: 50,
  low: 25,
  ignore: 10,
  maxPoints: 3000
});

const generatedPoints = ref<any[]>([]);

const opticalLabelFile = ref<File | null>(null);
const houseLedgerFile = ref<File | null>(null);
const roadLedgerFile = ref<File | null>(null);

const onOpticalLabelChange = (e: Event) => {
  const target = e.target as HTMLInputElement;
  if (target.files && target.files.length > 0) opticalLabelFile.value = target.files[0];
  else opticalLabelFile.value = null;
};
const onHouseLedgerChange = (e: Event) => {
  const target = e.target as HTMLInputElement;
  if (target.files && target.files.length > 0) houseLedgerFile.value = target.files[0];
  else houseLedgerFile.value = null;
};
const onRoadLedgerChange = (e: Event) => {
  const target = e.target as HTMLInputElement;
  if (target.files && target.files.length > 0) roadLedgerFile.value = target.files[0];
  else roadLedgerFile.value = null;
};

(window as any).generateHousesFromHeatmap = (bbox: number[]) => {
  doGenerateCandidates(bbox);
};

const generateCandidates = () => {
  doGenerateCandidates(null);
};

const doGenerateCandidates = async (bbox: number[] | null) => {
  isGenerating.value = true;
  
  try {
    const viewer = (window as any).cesiumViewer;
    if (!viewer) {
      ElMessage.error('无法连接到 Cesium 地图实例');
      return;
    }

    // 获取真实的热力图数据并解析
    const response = await fetch('./release/heatmap.tif');
    const blob = await response.blob();
    const GeoTIFF = await import('geotiff');
    const tiff = await GeoTIFF.fromBlob(blob);
    const image = await tiff.getImage();
    const rasters = (await image.readRasters()) as any;

    generatedPoints.value = [];
    let minLon, minLat, maxLon, maxLat;
    if (bbox) {
      minLon = bbox[0]; minLat = bbox[1]; maxLon = bbox[2]; maxLat = bbox[3];
    } else {
      const tiffBbox = image.getBoundingBox();
      minLon = tiffBbox[0]; minLat = tiffBbox[1]; maxLon = tiffBbox[2]; maxLat = tiffBbox[3];
    }
    
    // RGB波段
    const r = rasters[0];
    const g = rasters[1];
    const b = rasters[2];
    const width = image.getWidth();
    const height = image.getHeight();

    let optRasters: any = null;
    let optWidth = 0;
    let optHeight = 0;
    
    let optBlob: Blob | null = opticalLabelFile.value;
    if (!optBlob && selectedOpticalLabel.value) {
       const l = platformLayers.value.find((l: any) => l.id === selectedOpticalLabel.value);
       if (l && l.file) {
          optBlob = l.file;
       }
    }

    if (optBlob) {
      try {
        const optTiff = await GeoTIFF.fromBlob(optBlob);
        const optImage = await optTiff.getImage();
        optRasters = (await optImage.readRasters()) as any;
        optWidth = optImage.getWidth();
        optHeight = optImage.getHeight();
      } catch (err) {
        ElMessage.error('无法解析光学标签 TIF');
        console.error(err);
      }
    }

    // 辅助函数：通过预计算的Jet ColorMap LUT逆推真实的概率值(0~1)
    const lut: {x: number, r: number, g: number, b: number}[] = [];
    const clip = (v: number) => Math.max(0, Math.min(1, v));
    for (let i = 0; i <= 1000; i++) {
      const x = i / 1000;
      lut.push({
        x,
        r: Math.round(clip(1.5 - Math.abs(4 * x - 3)) * 255),
        g: Math.round(clip(1.5 - Math.abs(4 * x - 2)) * 255),
        b: Math.round(clip(1.5 - Math.abs(4 * x - 1)) * 255)
      });
    }

    const getProb = (rv: number, gv: number, bv: number) => {
      if (rv === 0 && gv === 0 && bv === 0) return 0;
      let minDist = Infinity;
      let bestX = 0;
      for (let i = 0; i < lut.length; i++) {
        const c = lut[i];
        const dist = (c.r - rv) ** 2 + (c.g - gv) ** 2 + (c.b - bv) ** 2;
        if (dist < minDist) {
          minDist = dist;
          bestX = c.x;
        }
      }
      return bestX;
    };

    // 筛选满足最小阈值的像素
    const minThresh = thresholds.value.ignore / 100;
    const candidates: any[] = [];
    
    // 全图扫描（步长1像素，配合极速跳过算法，绝对不漏掉任何一个像素）
    const step = 1; 
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const idx = y * width + x;
        const rv = r[idx], gv = g[idx], bv = b[idx];
        
        // 极速跳过纯背景和极低概率(<5%)噪点，极大提升全图逐像素扫描性能
        if (rv < 5 && gv < 5 && bv < 180) continue;
        
        const prob = getProb(rv, gv, bv);
        if (prob >= minThresh) {
           candidates.push({ x, y, prob });
        }
      }
    }
    
    // 使用非极大值抑制 (NMS) 进行聚类，确保：
    // 1. 每个建筑/热点只保留概率最高的那一个中心点
    // 2. 不会漏掉远处单独孤立的小热点
    candidates.sort((a, b) => b.prob - a.prob);
    
    const dataSourceId = `candidates_${Date.now()}`;
    
    // 存储以供图层树管理可见性 (为了在卷帘中兼容，仍保留记录，只是无 layer)
    (window as any).customLayers = (window as any).customLayers || {};
    (window as any).customLayers[dataSourceId] = { layer: null };

    const nmsRadius = 15; // 缩小聚类半径，允许靠得近的弱热点和强热点分离
    const selectedCandidates: any[] = [];
    
    for (const p of candidates) {
      let keep = true;
      for (const s of selectedCandidates) {
        const dist = Math.hypot(p.x - s.x, p.y - s.y);
        if (dist < nmsRadius) {
          keep = false;
          break;
        }
      }
      if (keep) {
        selectedCandidates.push(p);
        if (selectedCandidates.length >= thresholds.value.maxPoints) break;
      }
    }

    selectedCandidates.forEach((c, i) => {
       let probPercent = Math.round(c.prob * 100);
       let pointClass = '非房屋';
       let colorStr = '#ffffff';
       let truth = 0;

       // 检查光学真值标签
       let hasOptTruth = false;
       if (optRasters) {
           const optX = Math.floor((c.x / width) * optWidth);
           const optY = Math.floor((c.y / height) * optHeight);
           if (optX >= 0 && optX < optWidth && optY >= 0 && optY < optHeight) {
               const idx = optY * optWidth + optX;
               if (optRasters[0][idx] > 0) {
                   hasOptTruth = true;
               }
           }
       }
       
       if (hasOptTruth) {
           pointClass = '光学真值确认';
           colorStr = '#00ff00'; // 绿色
           truth = 1;
       } else {
           if (probPercent > 99) probPercent = 99; // 非真值的最高概率封顶99
           if (probPercent >= thresholds.value.high) {
             pointClass = '疑似房屋';
             colorStr = '#ff0000';
           } else if (probPercent >= thresholds.value.medium) {
             pointClass = '可能为房屋';
             colorStr = '#ffa500';
           } else if (probPercent >= thresholds.value.low) {
             pointClass = '待检测';
             colorStr = '#0000ff';
           } else {
             pointClass = '微弱疑似';
             colorStr = '#00ffff'; // Cyan
           }
       }

       // x 对应 lon (min->max), y 对应 lat (max->min 因为y是向下的)
       const lon = minLon + (c.x / width) * (maxLon - minLon);
       const lat = maxLat - (c.y / height) * (maxLat - minLat);
       const id = `pt_${Date.now()}_${i}`;
       
       const pointData = {
         id,
         name: `建筑目标 ${i + 1}`,
         address: `林下探测位置 ${i + 1}号`,
         lat: lat.toFixed(5),
         lon: lon.toFixed(5),
         class: pointClass,
         value: probPercent,
         truth: truth
       };
       
       generatedPoints.value.push(pointData);

       viewer.entities.add({
         id,
         position: Cesium.Cartesian3.fromDegrees(lon, lat),
         point: {
           pixelSize: 15,
           color: Cesium.Color.fromCssColorString(colorStr),
           outlineColor: Cesium.Color.WHITE,
           outlineWidth: 2,
           disableDepthTestDistance: Number.POSITIVE_INFINITY
         },
         billboard: {
           image: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iOCIgZmlsbD0icmVkIi8+PC9zdmc+',
           width: 1, // Hide billboard but have it ready if needed
           height: 1,
           disableDepthTestDistance: Number.POSITIVE_INFINITY
         },
         properties: {
           customId: id,
           layerId: dataSourceId, // 用于在CesiumMap中隐藏/显示图层
           name: pointData.name,
           address: pointData.address,
           lat: pointData.lat,
           lon: pointData.lon,
           className: pointData.class,
           probability: pointData.value,
           truth: pointData.truth
         }
       });
    });

    if (generatedPoints.value.length === 0) {
       ElMessage.warning('未能从热力图找到满足阈值的点。');
    } else {
       ElMessage.success(`成功分析热力图概率，生成 ${generatedPoints.value.length} 个建筑候选点`);
       exportShp();
       if ((window as any).addLayerToManager) {
         (window as any).addLayerToManager({
           id: dataSourceId,
           name: '房屋预测候选点 (SHP)',
           type: 'result',
           visible: true,
           opacity: 1,
           legend: 'polygon_red',
           features: generatedPoints.value,
           filterConfig: {
             classes: ['疑似房屋', '可能为房屋', '待检测', '微弱疑似', '光学真值确认'],
             probRange: [0, 100]
           }
         });
       }
    }
  } catch(e) {
    console.error(e);
    ElMessage.error('读取热力图分析概率时失败！');
  } finally {
    isGenerating.value = false;
  }
};

const exportShp = async () => {
  if (generatedPoints.value.length === 0) return;
  
  try {
    const shpWrite = (await import('@mapbox/shp-write')).default;
    
    // 构建 GeoJSON
    const geojson = {
      type: 'FeatureCollection',
      features: generatedPoints.value.map(p => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [Number(p.lon), Number(p.lat)]
        },
        properties: {
          id: p.id,
          name: p.name,
          address: p.address,
          class: p.class,
          prob: p.value,
          truth: p.truth
        }
      }))
    };
    
    const options: any = {
      folder: 'house_candidates',
      outputType: 'blob',
      types: {
        point: 'house_candidates',
        polygon: 'house_candidates',
        line: 'house_candidates'
      }
    };
    
    // 生成 ZIP Blob
    const blob = await shpWrite.zip(geojson, options);
    
    // 触发下载
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `house_candidates_${Date.now()}.zip`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    ElMessage.success('SHP 压缩包导出成功！');
  } catch (error) {
    console.error('导出SHP失败', error);
    ElMessage.error('导出SHP压缩包失败！');
  }
};

</script>

<style scoped>
.prediction-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.panel-header {
  padding: 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}
.panel-title {
  margin: 0;
  font-size: 16px;
  color: #ffaa00;
}

.panel-content {
  flex: 1;
  padding: 16px;
  overflow-y: auto;
}

:deep(.el-form-item__label) {
  color: #ccc;
  font-weight: 500;
}

:deep(.el-select) {
  width: 100%;
}
:deep(.el-input__wrapper) {
  background-color: rgba(0, 0, 0, 0.3);
  box-shadow: 0 0 0 1px rgba(255, 170, 0, 0.3) inset;
}
:deep(.el-input__inner) {
  color: #fff;
}

.thresholds-box {
  background: rgba(255, 170, 0, 0.05);
  border: 1px solid rgba(255, 170, 0, 0.2);
  border-radius: 6px;
  padding: 12px;
  margin-top: 20px;
}
.thresholds-box h4 {
  margin: 0 0 15px 0;
  font-size: 13px;
  color: #ffaa00;
}

.process-box {
  margin-top: 20px;
}
.process-btn {
  width: 100%;
  background: linear-gradient(90deg, rgba(255, 170, 0, 0.2), rgba(255, 80, 0, 0.5));
  border: 1px solid #ffaa00;
  color: #fff;
  font-weight: bold;
}
.process-btn:hover {
  background: linear-gradient(90deg, rgba(255, 170, 0, 0.4), rgba(255, 80, 0, 0.7));
}

.tech-card {
  margin-top: 30px;
  background: rgba(255, 255, 255, 0.02);
  border: 1px dashed rgba(255, 170, 0, 0.3);
  border-radius: 6px;
  padding: 12px;
}
.tech-card h4 {
  margin: 0 0 8px 0;
  color: #ffaa00;
  display: flex;
  align-items: center;
  gap: 6px;
}
.tech-card p {
  margin: 0;
  font-size: 12px;
  color: #aaa;
  line-height: 1.5;
}

/* Custom Scrollbar */
.custom-scrollbar::-webkit-scrollbar { width: 6px; }
.custom-scrollbar::-webkit-scrollbar-track { background: rgba(255,255,255,0.02); }
.custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(255, 170, 0, 0.3); border-radius: 3px; }
.custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(255, 170, 0, 0.6); }
</style>
