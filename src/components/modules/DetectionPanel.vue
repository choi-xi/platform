<template>
  <div class="detection-panel">
    <div class="panel-header">
      <h3 class="panel-title">林下房屋识别 (Detection)</h3>
    </div>

    <div class="panel-content custom-scrollbar">
      <el-form label-position="top" size="small">
        <el-form-item label="1. 模型选择 (Model Selection)">
          <el-select v-model="selectedModel" placeholder="选择预训练权重">
            <el-option label="Swin-Unet (v2.1_best.pth)" value="swin_unet" />
            <el-option label="MA-Unet (attention_base.pth)" value="ma_unet" />
            <el-option label="Base U-Net (baseline.pth)" value="unet" />
          </el-select>
        </el-form-item>

        <el-form-item label="2. 数据输入 (SAR Layer)">
          <el-select v-model="selectedLayer" placeholder="选择用户上传图层或SAR图层">
            <el-option
              v-for="layer in availableSarLayers"
              :key="layer.id"
              :label="layer.name"
              :value="layer.id"
            />
          </el-select>
        </el-form-item>

        <div class="process-box">
          <el-button type="primary" class="process-btn" @click="startProcessing" :loading="isProcessing">
            <el-icon><VideoPlay /></el-icon>
            {{ isProcessing ? '模型推理中...' : '执行目标提取' }}
          </el-button>
        </div>

        <div v-if="isProcessing || progress > 0" class="progress-box">
          <div class="progress-info">
            <span>{{ statusText }}</span>
            <span>{{ progress }}%</span>
          </div>
          <el-progress :percentage="progress" :show-text="false" :stroke-width="8" color="#00e5ff" />
        </div>

        <div v-if="resultReady" class="result-box">
          <el-alert
            title="提取完成"
            type="success"
            description="热力图 (TIF) 已生成，已自动在地图叠加并开始下载。"
            show-icon
            :closable="false"
          />
          <div class="result-actions">
            <el-button size="small" type="success" plain @click="downloadTif">
              <el-icon><Download /></el-icon> 重新下载 TIF
            </el-button>
          </div>
        </div>
      </el-form>

      <div class="tech-card">
        <h4><el-icon><Cpu /></el-icon> 物理先验提取原理</h4>
        <p>
          结合物理极化分解（如 Freeman-Durden 分解），在网络深层注入林冠体散射特征掩膜，强制压制林冠噪声，放大林下二次散射（即房屋建筑）特征。
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { VideoPlay, Download, Cpu } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import { platformLayers } from '../../utils/layerStore';

const selectedModel = ref('swin_unet');
const selectedLayer = ref('');

const availableSarLayers = computed(() => {
  return platformLayers.value.filter(l => l.type === 'custom' || l.type === 'sar');
});

const isProcessing = ref(false);
const progress = ref(0);
const statusText = ref('准备中...');
const resultReady = ref(false);

const startProcessing = () => {
  if (!selectedModel.value || !selectedLayer.value) {
    ElMessage.warning('请选择模型和输入图层');
    return;
  }

  isProcessing.value = true;
  progress.value = 0;
  resultReady.value = false;
  statusText.value = '加载模型权重 (U-Net)...';

  let timer = setInterval(() => {
    progress.value += Math.floor(Math.random() * 10) + 5;
    
    if (progress.value >= 30 && progress.value < 60) {
      statusText.value = '执行极化特征剥离...';
    } else if (progress.value >= 60 && progress.value < 90) {
      statusText.value = '特征图生成与解码...';
    } else if (progress.value >= 100) {
      progress.value = 100;
      statusText.value = '热力图输出完成';
      clearInterval(timer);
      isProcessing.value = false;
      resultReady.value = true;
      
      onProcessComplete();
    }
  }, 400);
};

const onProcessComplete = async () => {
  const activeLayer = platformLayers.value.find(l => l.id === selectedLayer.value);
  const isTargetFile = activeLayer && activeLayer.name.includes('sar_aligned_to_opt_1.8m_aligned.tif');

  if (isTargetFile) {
    const loading = ElMessage.info({ message: '正在加载高精度热力图...', duration: 0 });
    try {
      const response = await fetch('./release/heatmap.tif');
      const blob = await response.blob();
      const file = new File([blob], 'heatmap.tif', { type: 'image/tiff' });
      
      const { parseGeoTiffToCanvas } = await import('../../utils/geotiffHelper');
      const { canvas, bbox } = await parseGeoTiffToCanvas(file);
      
      const layerId = `heatmap_${Date.now()}`;
      if (typeof (window as any).addTifLayer === 'function') {
        (window as any).addTifLayer(canvas, bbox, layerId);
      }
      
      platformLayers.value.push({
        id: layerId,
        name: 'heatmap.tif',
        type: 'result',
        visible: true,
        opacity: 0.8,
        legend: 'heatmap'
      });
      
      loading.close();
      ElMessage.success('预测热力图已生成并叠加至地图！');
      
      if (typeof (window as any).zoomToLayer === 'function') {
        (window as any).zoomToLayer(layerId);
      }
      
      // 下载
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'heatmap.tif';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);


    } catch (err) {
      loading.close();
      ElMessage.error('加载热力图失败');
      console.error(err);
    }
  } else {
    // 默认 Mock
    downloadTif();
    if ((window as any).addLayerToManager) {
      (window as any).addLayerToManager({
        id: `heatmap_${Date.now()}`,
        name: '预测热力图 (TIF)',
        type: 'result',
        visible: true,
        opacity: 0.8,
        legend: 'heatmap'
      });
    }
  }
};

const downloadTif = () => {
  const blob = new Blob(['Mock TIF data bytes...'], { type: 'image/tiff' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `heatmap_result_${selectedModel.value}.tif`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  ElMessage.success('热力图 TIF 文件已下载');
};
</script>

<style scoped>
.detection-panel {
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
  color: #00e5ff;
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
  box-shadow: 0 0 0 1px rgba(0, 229, 255, 0.3) inset;
}
:deep(.el-input__inner) {
  color: #fff;
}

.process-box {
  margin-top: 20px;
}
.process-btn {
  width: 100%;
  background: linear-gradient(90deg, rgba(0, 229, 255, 0.2), rgba(0, 150, 255, 0.5));
  border: 1px solid #00e5ff;
  color: #fff;
  font-weight: bold;
}
.process-btn:hover {
  background: linear-gradient(90deg, rgba(0, 229, 255, 0.4), rgba(0, 150, 255, 0.7));
}

.progress-box {
  margin-top: 20px;
  background: rgba(0, 0, 0, 0.2);
  padding: 12px;
  border-radius: 4px;
}
.progress-info {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #00e5ff;
  margin-bottom: 8px;
}

.result-box {
  margin-top: 20px;
}
.result-actions {
  margin-top: 10px;
  display: flex;
  justify-content: flex-end;
}

.tech-card {
  margin-top: 30px;
  background: rgba(255, 255, 255, 0.02);
  border: 1px dashed rgba(0, 229, 255, 0.3);
  border-radius: 6px;
  padding: 12px;
}
.tech-card h4 {
  margin: 0 0 8px 0;
  color: #00e5ff;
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
.custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(0, 229, 255, 0.3); border-radius: 3px; }
.custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(0, 229, 255, 0.6); }
</style>
