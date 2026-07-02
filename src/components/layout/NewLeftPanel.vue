<template>
  <div class="gis-toc-panel">
    <div class="toc-header">
      <div class="toc-title">
        <el-icon><Menu /></el-icon>
        <span>图层管理 (内容列表)</span>
      </div>
      <div class="toc-toolbar">
        <el-upload
          action="#"
          :auto-upload="false"
          :show-file-list="false"
          @change="handleFileUpload"
          class="upload-btn-wrapper"
        >
          <el-button size="small" type="primary" title="添加数据">
            <el-icon><FolderAdd /></el-icon>
            添加数据
          </el-button>
        </el-upload>
      </div>
    </div>

    <div class="toc-content custom-scrollbar">
      <el-collapse v-model="activeNames" class="gis-collapse">
        <el-collapse-item v-for="group in groupedLayers" :key="group.type" :name="group.type">
          <template #title>
            <div class="group-title">
              <el-icon class="folder-icon"><FolderOpened /></el-icon>
              <span>{{ group.label }}</span>
            </div>
          </template>
          
          <div class="layer-list">
            <div 
              v-for="layer in group.items" 
              :key="layer.id" 
              class="layer-item"
              @contextmenu.prevent="onLayerContextMenu($event, layer)"
            >
              <div class="layer-row">
                <el-checkbox v-model="layer.visible" @change="updateVisibility(layer)" />
                <span class="legend-box" :class="layer.legend"></span>
                <span class="layer-name" :title="layer.name">{{ layer.name }}</span>
              </div>
            </div>
          </div>
        </el-collapse-item>
      </el-collapse>
    </div>

    <!-- 图层右键菜单 -->
    <ul 
      v-show="contextMenu.visible" 
      :style="{ left: contextMenu.x + 'px', top: contextMenu.y + 'px' }" 
      class="context-menu"
      @click="contextMenu.visible = false"
    >
      <li class="menu-header">{{ contextMenu.layer?.name }}</li>
      <li @click="zoomToCurrentLayer"><el-icon><LocationInformation /></el-icon> 缩放至图层</li>
      <li @click="showLayerProperties"><el-icon><Document /></el-icon> 属性</li>
      <li class="menu-divider"></li>
      <li v-if="contextMenu.layer?.name.includes('候选') || contextMenu.layer?.name.includes('房屋预测候选点')" @click="showFilterDialog">
        <el-icon><Filter /></el-icon> 高级筛选
      </li>
      <li @click="exportLayer('shp')"><el-icon><Download /></el-icon> 导出为 SHP</li>
      <li v-if="contextMenu.layer?.id.includes('point') || contextMenu.layer?.name.includes('点') || contextMenu.layer?.name.includes('候选')" @click="exportLayer('csv')">
        <el-icon><Grid /></el-icon> 导出属性表为 CSV
      </li>
      <li class="menu-divider"></li>
      <li class="menu-danger" @click="removeLayer"><el-icon><Delete /></el-icon> 移除图层</li>
    </ul>

    <!-- 图层属性弹窗 -->
    <!-- 图层属性弹窗 -->
    <el-dialog v-model="propDialogVisible" title="图层属性表" width="75vw" top="5vh" append-to-body style="width: 75vw !important;">
      <div v-if="contextMenu.layer">
        <div class="prop-info-bar">
          <span><strong>名称：</strong>{{ contextMenu.layer.name }}</span>
          <span><strong>类型：</strong>{{ contextMenu.layer.type }}</span>
          <span><strong>坐标系：</strong>WGS 1984</span>
          <span v-if="contextMenu.layer.features"><strong>要素数量：</strong>{{ contextMenu.layer.features.length }}</span>
        </div>
        <el-table 
          :data="contextMenu.layer.features ? contextMenu.layer.features : mockTableData" 
          border stripe style="width: 100%; margin-top: 15px;" height="500" size="small">
          <template v-if="contextMenu.layer.features">
            <el-table-column prop="id" label="ID" width="160" />
            <el-table-column prop="name" label="名称 (Name)" width="150" />
            <el-table-column prop="lat" label="纬度 (Lat)" width="100" />
            <el-table-column prop="lon" label="经度 (Lon)" width="100" />
            <el-table-column prop="class" label="分类 (Class)" width="120" />
            <el-table-column prop="value" label="概率 (Prob)" width="100" />
            <el-table-column prop="truth" label="真值 (Truth)" width="100" />
            <el-table-column prop="address" label="地址 (Address)" />
          </template>
          <template v-else>
            <el-table-column prop="id" label="OBJECTID" width="100" />
            <el-table-column prop="name" label="名称 (Name)" width="150" />
            <el-table-column prop="class" label="类别 (Class)" />
            <el-table-column prop="area" label="Shape_Area / Value" />
          </template>
        </el-table>
      </div>
    </el-dialog>
    <!-- 图层筛选弹窗 -->
    <el-dialog v-model="filterDialogVisible" title="候选点图层高级筛选" width="400px" append-to-body>
      <div v-if="currentFilterLayer" class="filter-form">
        <div class="filter-group">
          <h4>1. 分类筛选</h4>
          <el-checkbox-group v-model="currentFilterLayer.filterConfig.classes">
            <el-checkbox label="疑似房屋" />
            <el-checkbox label="可能为房屋" />
            <el-checkbox label="待检测" />
            <el-checkbox label="微弱疑似" />
            <el-checkbox label="光学真值确认" />
          </el-checkbox-group>
        </div>
        
        <div class="filter-group">
          <h4>2. 概率范围 (%)</h4>
          <el-slider v-model="currentFilterLayer.filterConfig.probRange" range :min="0" :max="100" />
        </div>
      </div>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="filterDialogVisible = false">取消</el-button>
          <el-button type="primary" @click="applyFilter">应用筛选</el-button>
        </span>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { Menu, FolderAdd, FolderOpened, Document, Download, Grid, Delete, LocationInformation, Filter } from '@element-plus/icons-vue';
import { type Layer } from '../../utils/newMockData';
import { platformLayers } from '../../utils/layerStore';
import { ElMessage } from 'element-plus';

(window as any).addLayerToManager = (newLayer: Layer) => {
  platformLayers.value.push(newLayer);
  ElMessage.success(`图层添加成功`);
};

const activeNames = ref(['optical', 'sar', 'result', 'custom', 'infrastructure']);

const groupedLayers = computed(() => {
  const groups = [
    { type: 'result', label: '分析结果输出', items: [] as Layer[] },
    { type: 'custom', label: '用户上传图层', items: [] as Layer[] },
    { type: 'infrastructure', label: '官方基础台账', items: [] as Layer[] },
    { type: 'sar', label: 'SAR 影像图层', items: [] as Layer[] },
    { type: 'optical', label: '光学底图图层', items: [] as Layer[] },
    { type: 'dem', label: '高程地形数据', items: [] as Layer[] },
    { type: 'disaster', label: '灾害历史标绘', items: [] as Layer[] }
  ];

  platformLayers.value.forEach(layer => {
    let group = groups.find(g => g.type === layer.type);
    if (!group) {
      group = groups.find(g => g.type === 'custom')!;
    }
    group.items.push(layer);
  });

  return groups.filter(g => g.items.length > 0);
});

const updateVisibility = (layer: Layer) => {
  if (typeof (window as any).setLayerVisibility === 'function') {
    (window as any).setLayerVisibility(layer.id, layer.visible, (layer as any).filterConfig);
  }
};

(window as any).syncAllLayersVisibility = () => {
  platformLayers.value.forEach(layer => {
    if (typeof (window as any).setLayerVisibility === 'function') {
      (window as any).setLayerVisibility(layer.id, layer.visible, (layer as any).filterConfig);
    }
  });
};

import { parseGeoTiffToCanvas } from '../../utils/geotiffHelper';

const handleFileUpload = async (uploadFile: any) => {
  const file = uploadFile.raw;
  if (!file) {
    ElMessage.error('无法读取文件');
    return;
  }
  const fileName = file.name;
  let ext = fileName.split('.').pop()?.toLowerCase();
  let legendType = 'polygon_yellow';
  if (ext === 'shp') legendType = 'polygon_red';
  else if (ext === 'tif' || ext === 'tiff') legendType = 'heatmap';
  else if (ext === 'kml' || ext === 'kmz') legendType = 'line';
  
  const layerId = `custom_${Date.now()}`;
  const newLayer: Layer = {
    id: layerId,
    name: fileName,
    type: 'custom' as any,
    visible: true,
    opacity: 1,
    legend: legendType,
    file: file
  };
  
  platformLayers.value.push(newLayer);
  
  if (ext === 'tif' || ext === 'tiff') {
    if (typeof (window as any).addTifLayer === 'function') {
      const loading = ElMessage.info({ message: '正在解析 TIF 并加载至地球...', duration: 0 });
      try {
        const { canvas, bbox } = await parseGeoTiffToCanvas(file);
        (window as any).addTifLayer(canvas, bbox, layerId);
        loading.close();
        ElMessage.success(`添加数据成功: ${fileName}`);
        (window as any).zoomToLayer(layerId);
      } catch(e) {
        loading.close();
        ElMessage.error('无法解析该 TIF 文件');
        console.error(e);
      }
    } else {
      ElMessage.warning('地图尚未就绪');
    }
  } else {
    ElMessage.success(`添加数据成功: ${fileName}`);
  }
};

const contextMenu = ref<{ visible: boolean; x: number; y: number; layer: Layer | null }>({
  visible: false, x: 0, y: 0, layer: null
});

const onLayerContextMenu = (e: MouseEvent, layer: Layer) => {
  contextMenu.value = {
    visible: true,
    x: e.clientX,
    y: e.clientY,
    layer
  };
};

const closeContextMenu = () => {
  contextMenu.value.visible = false;
};

const zoomToCurrentLayer = () => {
  if (!contextMenu.value.layer) return;
  if (typeof (window as any).zoomToLayer === 'function') {
    (window as any).zoomToLayer(contextMenu.value.layer.id);
  } else {
    ElMessage.warning('地图组件尚未准备好');
  }
};

const filterDialogVisible = ref(false);
const currentFilterLayer = ref<any>(null);

const showFilterDialog = () => {
  if (!contextMenu.value.layer) return;
  const layer = contextMenu.value.layer as any;
  
  if (!layer.filterConfig) {
    layer.filterConfig = {
      classes: ['疑似房屋', '可能为房屋', '待检测', '微弱疑似', '光学真值确认'],
      probRange: [0, 100]
    };
  }
  
  currentFilterLayer.value = layer;
  filterDialogVisible.value = true;
  closeContextMenu();
};

const applyFilter = () => {
  if (currentFilterLayer.value && typeof (window as any).setLayerVisibility === 'function') {
    const layer = currentFilterLayer.value;
    (window as any).setLayerVisibility(layer.id, layer.visible, layer.filterConfig);
  }
  filterDialogVisible.value = false;
};

onMounted(() => document.addEventListener('click', closeContextMenu));
onUnmounted(() => document.removeEventListener('click', closeContextMenu));

const propDialogVisible = ref(false);
const mockTableData = ref([
  { id: '1', name: 'Polygon_01', class: 'Type A', area: '1240.5' },
  { id: '2', name: 'Polygon_02', class: 'Type B', area: '890.2' },
  { id: '3', name: 'Polygon_03', class: 'Type A', area: '150.8' },
  { id: '4', name: 'Polygon_04', class: 'Type C', area: '3200.0' }
]);

const showLayerProperties = () => propDialogVisible.value = true;

const removeLayer = () => {
  if (!contextMenu.value.layer) return;
  const index = platformLayers.value.findIndex(l => l.id === contextMenu.value.layer!.id);
  if (index > -1) {
    platformLayers.value.splice(index, 1);
  }
};

const exportLayer = (format: string) => {
  if (!contextMenu.value.layer) return;
  const fileName = `${contextMenu.value.layer.name}.${format}`;
  
  const blob = new Blob([`Mock ${format.toUpperCase()} data`], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  
  ElMessage.success(`导出完成`);
};
</script>

<style scoped>
.gis-toc-panel {
  position: absolute;
  top: 70px;
  left: 0;
  bottom: 0;
  width: 300px;
  background: rgba(8, 20, 45, 0.95);
  backdrop-filter: blur(12px);
  border-right: 1px solid rgba(0, 180, 255, 0.25);
  display: flex;
  flex-direction: column;
  color: #fff;
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
  z-index: 900;
  box-shadow: 2px 0 5px rgba(0,0,0,0.5);
}

.toc-header {
  background: rgba(0, 0, 0, 0.2);
  border-bottom: 1px solid rgba(0, 180, 255, 0.15);
}

.toc-title {
  padding: 8px 12px;
  font-size: 14px;
  font-weight: bold;
  display: flex;
  align-items: center;
  gap: 6px;
  color: #00e5ff;
}

.toc-toolbar {
  padding: 6px 12px;
  background: rgba(255, 255, 255, 0.02);
  border-top: 1px solid rgba(255, 255, 255, 0.05);
  display: flex;
  gap: 8px;
}

.upload-btn-wrapper :deep(.el-upload) {
  display: block;
}

.toc-content {
  flex: 1;
  overflow-y: auto;
  padding: 5px;
  background: transparent;
}

.gis-collapse {
  border: none;
  --el-collapse-header-bg-color: transparent;
  --el-collapse-content-bg-color: transparent;
  --el-collapse-border-color: transparent;
}

:deep(.el-collapse-item__header) {
  height: 32px;
  line-height: 32px;
  font-size: 13px;
  color: #ccc;
  font-weight: 600;
}
:deep(.el-collapse-item__wrap) {
  border: none;
}
:deep(.el-collapse-item__content) {
  padding-bottom: 5px;
}

.group-title {
  display: flex;
  align-items: center;
  gap: 6px;
}
.folder-icon {
  color: #dcb360;
  font-size: 16px;
}

.layer-list {
  padding-left: 20px;
}

.layer-item {
  padding: 4px 0;
  cursor: pointer;
}

.layer-item:hover {
  background: rgba(0, 150, 255, 0.1);
}

.layer-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.layer-row :deep(.el-checkbox) {
  margin-right: 2px;
  height: 20px;
}
.layer-row :deep(.el-checkbox__inner) {
  background-color: transparent;
  border-color: rgba(255, 255, 255, 0.5);
}

.layer-name {
  font-size: 12px;
  color: #ccc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  user-select: none;
}

.legend-box {
  display: inline-block;
  width: 14px;
  height: 14px;
  border: 1px solid #999;
  flex-shrink: 0;
}
.legend-box.heatmap { background: linear-gradient(90deg, blue, lime, red); border-color: #666; }
.legend-box.elevation { background: linear-gradient(90deg, #115511, #886622, #fff); }
.legend-box.rain { background: #00aaff; }
.legend-box.triangle { border-bottom: 12px solid #ff4444; border-left: 6px solid transparent; border-right: 6px solid transparent; height:0; width:0; background:none; border-top:none; }
.legend-box.circle { border-radius: 50%; background: #ffaa00; }
.legend-box.house { background: #ffaaaa; }
.legend-box.line { height: 2px; background: #555; margin-top: 6px; border:none; }
.legend-box.cluster { background: #ff00ff; border-radius: 2px; }
.legend-box.house_warning { background: #ff0000; border: 1px solid #770000; }
.legend-box.polygon_red { background: rgba(255, 0, 0, 0.3); border: 1px solid red; }
.legend-box.polygon_yellow { background: rgba(255, 255, 0, 0.3); border: 1px solid #cccc00; }
.legend-box.image { background: #aaa; }

.context-menu {
  position: fixed;
  background: #2b2b2b;
  border: 1px solid #444;
  box-shadow: 0 2px 10px rgba(0,0,0,0.5);
  list-style: none;
  padding: 5px 0;
  margin: 0;
  border-radius: 4px;
  z-index: 9999;
  min-width: 150px;
  color: #e0e0e0;
  font-size: 13px;
}
.context-menu li {
  padding: 8px 15px;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
}
.context-menu li:hover:not(.menu-header):not(.menu-divider) {
  background: #00e5ff;
  color: #000;
}
.context-menu .menu-header {
  font-weight: bold;
  color: #aaa;
  cursor: default;
  border-bottom: 1px solid #444;
  padding-bottom: 5px;
  margin-bottom: 5px;
}
.context-menu .menu-divider {
  height: 1px;
  background: #444;
  padding: 0;
  margin: 5px 0;
  cursor: default;
}
.context-menu .menu-danger {
  color: #ff4d4f;
}
.context-menu .menu-danger:hover {
  background: #ff4d4f !important;
  color: #fff !important;
}

.prop-info-bar {
  display: flex;
  gap: 20px;
  margin-bottom: 10px;
  font-size: 13px;
}

.filter-form {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.filter-group h4 {
  margin: 0 0 10px 0;
  color: #606266;
  font-size: 14px;
}
/* Custom Scrollbar */
.custom-scrollbar::-webkit-scrollbar { width: 6px; }
.custom-scrollbar::-webkit-scrollbar-track { background: rgba(255,255,255,0.02); }
.custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(0, 229, 255, 0.3); border-radius: 3px; }
.custom-scrollbar::-webkit-scrollbar-thumb:hover { background: rgba(0, 229, 255, 0.6); }
</style>
