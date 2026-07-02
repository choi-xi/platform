<template>
  <div class="map-wrapper">
    <div id="cesiumContainer" class="cesium-container"></div>
    
    <!-- 卷帘滑块 -->
    <div v-show="isSwipeActive" id="slider" class="swipe-slider"></div>

    <!-- 实体属性弹窗 (类GIS软件设计) -->
    <el-dialog
      v-model="showPropDialog"
      title="点要素属性编辑"
      width="30%"
      :modal="false"
      draggable
      class="gis-prop-dialog"
    >
      <div v-if="selectedPoint" class="prop-form">
        <div class="prop-item">
          <span class="label">ID:</span>
          <span class="value">{{ selectedPoint.id }}</span>
        </div>
        <div class="prop-item">
          <span class="label">名字(Name):</span>
          <span class="value">{{ selectedPoint.name }}</span>
        </div>
        <div class="prop-item">
          <span class="label">详细地址(Address):</span>
          <span class="value">{{ selectedPoint.address }}</span>
        </div>
        <div class="prop-item">
          <span class="label">经度(Lon):</span>
          <span class="value">{{ selectedPoint.lon }}</span>
        </div>
        <div class="prop-item">
          <span class="label">纬度(Lat):</span>
          <span class="value">{{ selectedPoint.lat }}</span>
        </div>
        <div class="prop-item">
          <span class="label">类别(Class):</span>
          <span class="value">{{ selectedPoint.class }}</span>
        </div>
        <div class="prop-item">
          <span class="label">概率值(Value):</span>
          <span class="value">{{ selectedPoint.value }}</span>
        </div>
      </div>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="showPropDialog = false">关闭</el-button>
          <el-button type="danger" @click="deleteSelectedPoint">剔除该点</el-button>
        </span>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, watch, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';

declare const Cesium: any;

let viewer: any = null;
let sarLayer: any = null;
let sliderHandler: any = null;

const props = defineProps<{
  activePhase?: any;
  activeLayer?: any;
}>();

const emit = defineEmits(['point-left-click', 'point-deleted']);

const isSwipeActive = ref(false);
const showPropDialog = ref(false);
const selectedPoint = ref<any>(null);
let selectedEntityId = '';

onMounted(async () => {
  const container = document.getElementById('cesiumContainer');
  if (!container) {
    ElMessage.error('地图容器加载失败');
    return;
  }
  await initCesium();
  setupLeftClickEvent();
  setupSwipeEvents();
  
  // 暴露 viewer 给全局以便其他组件(如DetectionPanel/RiskScreening)添加实体
  (window as any).cesiumViewer = viewer;
});

onUnmounted(() => {
  if (viewer) {
    viewer.destroy();
    viewer = null;
  }
  if (sliderHandler) {
    document.removeEventListener('mousemove', sliderHandler);
    document.removeEventListener('mouseup', sliderHandler);
  }
});

const initCesium = async () => {
  try {
    if (typeof Cesium === 'undefined') throw new Error('Cesium 库未加载');
    // 为了避免缺少 Token 报 401 错误，显式指定开源/免费的底图与地形
    const opticalProvider = await Cesium.ArcGisMapServerImageryProvider.fromUrl(
      'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer'
    );
    
    viewer = new Cesium.Viewer('cesiumContainer', {
      baseLayer: new Cesium.ImageryLayer(opticalProvider),
      terrainProvider: new Cesium.EllipsoidTerrainProvider(), // 禁用默认的 Ion 3D 地形以避免 401
      animation: false,
      timeline: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      baseLayerPicker: false, // 禁用底图选择器，避免向 Ion 请求
      navigationHelpButton: false,
      fullscreenButton: false,
      infoBox: false,
      selectionIndicator: false
    });

    // 暴露全局方法给图层管理器用于“缩放至图层”
    (window as any).zoomToLayer = (layerId: string) => {
      if (!viewer) return;
      const customLayer = (window as any).customLayers?.[layerId];
      if (customLayer && customLayer.bbox) {
        const [minX, minY, maxX, maxY] = customLayer.bbox;
        viewer.camera.flyTo({
          destination: Cesium.Rectangle.fromDegrees(minX, minY, maxX, maxY),
          duration: 1.5
        });
      } else {
        // 这里模拟飞向图层所在的区域 (雅安市雨城区)
        viewer.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(102.95 + Math.random()*0.1, 29.95 + Math.random()*0.1, 15000),
          duration: 1.5
        });
      }
      ElMessage.success('已缩放至图层范围');
    };

    (window as any).addTifLayer = (canvas: HTMLCanvasElement, bbox: number[], layerId: string) => {
      if (!viewer) return;
      const [minX, minY, maxX, maxY] = bbox;
      const url = canvas.toDataURL("image/png");
      const imageryProvider = new Cesium.SingleTileImageryProvider({
        url: url,
        rectangle: Cesium.Rectangle.fromDegrees(minX, minY, maxX, maxY)
      });
      const layer = viewer.imageryLayers.addImageryProvider(imageryProvider);
      
      // 存储以供缩放和删除使用
      (window as any).customLayers = (window as any).customLayers || {};
      (window as any).customLayers[layerId] = { layer, bbox };
      
      // 动态添加新图层时，如果卷帘处于开启状态，强制重新应用卷帘规则，防止新图层破坏左侧纯净状态
      if (isSwipeActive.value && typeof (window as any).toggleSwipeMode === 'function') {
        (window as any).toggleSwipeMode(true, (window as any).currentSwipeLayerId);
      }
    };

    viewer.scene.globe.show = true;
    viewer.scene.skyAtmosphere.show = true;
    viewer.scene.globe.enableLighting = true;

    // 添加模拟的 SAR 图层 (使用另一层影像模拟并去色)
    const sarProvider = await Cesium.ArcGisMapServerImageryProvider.fromUrl(
      'https://services.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer'
    );
    sarLayer = viewer.imageryLayers.addImageryProvider(sarProvider);
    sarLayer.alpha = 0.0; // 默认隐藏
    
    // 默认视角
    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(103.0, 30.0, 50000)
    });
  } catch (e) {
    console.error('Cesium初始化失败:', e);
    ElMessage.error('地图初始化失败，请刷新页面');
    viewer = null;
  }
};

const setupLeftClickEvent = () => {
  if (!viewer) return;
  const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
  
  handler.setInputAction((click: any) => {
    const pickedObject = viewer.scene.pick(click.position);
    if (Cesium.defined(pickedObject) && pickedObject.id && pickedObject.id.properties) {
      // 获取属性
      const props = pickedObject.id.properties;
      selectedPoint.value = {
        id: props.customId?.getValue() || pickedObject.id.id,
        name: props.name?.getValue() || '未知',
        address: props.address?.getValue() || '未知位置',
        lon: props.lon?.getValue(),
        lat: props.lat?.getValue(),
        class: props.className?.getValue() || '未分类',
        value: props.probability?.getValue() || 0
      };
      selectedEntityId = pickedObject.id.id;
      showPropDialog.value = true;
      emit('point-left-click', selectedPoint.value);
    }
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
};

const deleteSelectedPoint = () => {
  if (!viewer || !selectedEntityId) return;
  ElMessageBox.confirm('确定要剔除该点吗？剔除后将从地图中删除。', '警告', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning'
  }).then(() => {
    viewer.entities.removeById(selectedEntityId);
    showPropDialog.value = false;
    ElMessage.success('剔除成功');
    emit('point-deleted', selectedEntityId);
  }).catch(() => {});
};

// 设置图层可见性
(window as any).setLayerVisibility = (layerId: string, visible: boolean, filterConfig?: any) => {
  if (!viewer) return;
  const customLayers = (window as any).customLayers || {};
  if (layerId === 'mock_sar' && sarLayer) {
    sarLayer.show = visible;
  } else if (customLayers[layerId] && customLayers[layerId].layer) {
    customLayers[layerId].layer.show = visible;
  }

  // 同时也控制游离在 viewer.entities 里的点要素
  const entities = viewer.entities.values;
  for (let i = 0; i < entities.length; i++) {
    const entity = entities[i];
    if (entity.properties && entity.properties.layerId && entity.properties.layerId.getValue() === layerId) {
      let isVisible = visible;
      
      // Apply advanced filters if available and layer is set to visible
      if (isVisible && filterConfig) {
        const className = entity.properties.className?.getValue();
        const probability = entity.properties.probability?.getValue() || 0;
        
        // Filter by class
        if (filterConfig.classes && !filterConfig.classes.includes(className)) {
          isVisible = false;
        }
        
        // Filter by probability range
        if (filterConfig.probRange) {
          const [minProb, maxProb] = filterConfig.probRange;
          if (probability < minProb || probability > maxProb) {
            isVisible = false;
          }
        }
      }
      
      entity.show = isVisible;
    }
  }
};

// 暴露切换卷帘的方法给全局
(window as any).toggleSwipeMode = (active: boolean, layerId?: string) => {
  isSwipeActive.value = active;
  if (!viewer) return;
  
  const customLayers = (window as any).customLayers || {};
  
  if (active && layerId) {
    (window as any).currentSwipeLayerId = layerId;
    
    // 卷帘开启时：所有其他叠加图层全部隐藏，目标图层仅在右侧显示
    if (sarLayer) {
      sarLayer.show = (layerId === 'mock_sar');
      sarLayer.splitDirection = Cesium.SplitDirection.RIGHT;
    }
    Object.keys(customLayers).forEach((key) => {
      const cl = customLayers[key];
      if (cl.layer) {
        cl.layer.show = (key === layerId);
        cl.layer.splitDirection = Cesium.SplitDirection.RIGHT;
      }
    });
    
    const slider = document.getElementById('slider');
    if (slider) {
      // 强制复位滑动条到中间，防止 v-show 导致的 offsetLeft 读取为 0，从而导致全屏都是右侧画面
      slider.style.left = '50%';
    }
    viewer.scene.splitPosition = 0.5;
  } else {
    // 卷帘关闭时：取消分割，并通知外部还原图层可见性状态
    if (sarLayer) sarLayer.splitDirection = Cesium.SplitDirection.NONE;
    Object.values(customLayers).forEach((cl: any) => {
      if (cl.layer) cl.layer.splitDirection = Cesium.SplitDirection.NONE;
    });
    
    if (typeof (window as any).syncAllLayersVisibility === 'function') {
      (window as any).syncAllLayersVisibility();
    }
  }
};

const setupSwipeEvents = () => {
  const slider = document.getElementById('slider');
  if (!slider) return;

  let moveActive = false;

  slider.addEventListener('mousedown', (e) => {
    moveActive = true;
  });

  sliderHandler = (e: MouseEvent) => {
    if (!moveActive || !isSwipeActive.value || !viewer) return;
    const parent = slider?.parentElement;
    if (!parent) return;
    
    let x = e.clientX - parent.getBoundingClientRect().left;
    x = Math.max(0, Math.min(x, parent.offsetWidth));
    slider.style.left = x + 'px';
    viewer.scene.splitPosition = x / parent.offsetWidth;
  };

  document.addEventListener('mousemove', sliderHandler);
  document.addEventListener('mouseup', () => {
    moveActive = false;
  });
};

</script>

<style scoped>
.map-wrapper {
  width: 100%;
  height: 100%;
  position: relative;
  overflow: hidden;
}

.cesium-container {
  width: 100%;
  height: 100%;
  position: absolute;
  top: 0;
  left: 0;
  background: #07111F;
}

.swipe-slider {
  position: absolute;
  left: 50%;
  top: 0;
  background-color: #00e5ff;
  width: 4px;
  height: 100%;
  z-index: 500;
  cursor: ew-resize;
  box-shadow: 0 0 10px #00e5ff;
}
.swipe-slider:before {
  content: "◀ ▶";
  position: absolute;
  top: 50%;
  left: -20px;
  width: 44px;
  height: 24px;
  background: #00e5ff;
  color: #000;
  line-height: 24px;
  text-align: center;
  border-radius: 12px;
  font-size: 12px;
  font-weight: bold;
  transform: translateY(-50%);
}

.gis-prop-dialog {
  .prop-form {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .prop-item {
    display: flex;
    border-bottom: 1px solid rgba(0, 0, 0, 0.1);
    padding-bottom: 6px;
  }
  .label {
    width: 140px;
    font-weight: 600;
    color: #606266;
  }
  .value {
    flex: 1;
    color: #303133;
  }
}
</style>