<template>
  <header class="new-header">
    <div class="header-left">
      <div class="logo-area">
        <div class="logo-icon">
          <el-icon :size="24"><Monitor /></el-icon>
        </div>
        <div class="title-group">
          <h1 class="main-title">飒影寻微——林下隐蔽承灾体识别平台</h1>
        </div>
      </div>
    </div>

    <!-- 移除了冗余的中心状态栏和导航菜单 -->
    <div class="header-center"></div>

    <div class="header-right">
      <div class="swipe-toggle">
        <span class="swipe-label">影像卷帘</span>
        <el-switch
          v-model="isSwipeMode"
          @change="onSwipeModeChange"
          active-color="#00e5ff"
          inactive-color="#333"
        />
        <el-select 
          v-if="isSwipeMode"
          v-model="swipeLayerId"
          placeholder="选择右侧影像"
          size="small"
          class="swipe-layer-select"
          @change="onSwipeLayerChange"
        >
          <el-option label="默认模拟 SAR 图层" value="mock_sar" />
          <el-option 
            v-for="layer in availableLayers" 
            :key="layer.id" 
            :label="layer.name" 
            :value="layer.id" 
          />
        </el-select>
      </div>
      <div class="time-display">
        <el-icon><Clock /></el-icon>
        <span>{{ currentTime }}</span>
      </div>
      <div class="user-avatar">
        <el-avatar :size="32" icon="UserFilled" />
      </div>
      <div class="status-dot active"></div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { ElMessage } from 'element-plus';
import { Monitor, Clock } from '@element-plus/icons-vue';
import { platformLayers } from '../../utils/layerStore';

const isSwipeMode = ref(false);
const swipeLayerId = ref('mock_sar');

const availableLayers = computed(() => {
  return platformLayers.value.filter(l => l.type === 'custom' || l.type === 'sar' || l.type === 'result');
});

const onSwipeModeChange = (val: boolean) => {
  if (typeof (window as any).toggleSwipeMode === 'function') {
    (window as any).toggleSwipeMode(val, swipeLayerId.value);
  } else {
    ElMessage.warning('地图组件尚未准备好');
    isSwipeMode.value = false;
  }
};

const onSwipeLayerChange = (val: string) => {
  if (isSwipeMode.value && typeof (window as any).toggleSwipeMode === 'function') {
    (window as any).toggleSwipeMode(true, val);
  }
};

const currentTime = ref('');

const updateTime = () => {
  const now = new Date();
  currentTime.value = now.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
};

onMounted(() => {
  updateTime();
  const timer = setInterval(updateTime, 1000);
  onUnmounted(() => clearInterval(timer));
});
</script>

<style lang="scss" scoped>
.new-header {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 70px;
  background: linear-gradient(180deg, rgba(5, 15, 35, 0.98) 0%, rgba(10, 25, 50, 0.9) 100%);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid rgba(0, 200, 255, 0.2);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  z-index: 1000;
}

.header-left {
  flex: 0 0 380px;
}

.logo-area {
  display: flex;
  align-items: center;
  gap: 12px;
}

.logo-icon {
  width: 44px;
  height: 44px;
  background: linear-gradient(135deg, #00c6ff, #0072ff);
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  box-shadow: 0 0 20px rgba(0, 198, 255, 0.3);
}

.main-title {
  font-size: 18px;
  font-weight: 600;
  background: linear-gradient(90deg, #00e5ff, #00a0ff, #8060ff);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  margin: 0;
  line-height: 1.2;
}

.header-center {
  flex: 1;
  display: flex;
  justify-content: center;
}

.status-badges {
  display: flex;
  gap: 16px;
}

.status-badge {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  background: rgba(0, 150, 255, 0.08);
  border: 1px solid rgba(0, 150, 255, 0.2);
  border-radius: 6px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.8);
}

.status-text {
  color: #00ff88;
}

.header-nav {
  display: flex;
  gap: 4px;
  margin: 0 32px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: 8px;
  cursor: pointer;
  color: rgba(255, 255, 255, 0.6);
  font-size: 13px;
  transition: all 0.3s;
  position: relative;

  &:hover {
    background: rgba(0, 150, 255, 0.1);
    color: #00c6ff;
  }

  &.active {
    background: linear-gradient(135deg, rgba(0, 198, 255, 0.25), rgba(0, 114, 255, 0.15));
    color: #00e5ff;
    border: 1px solid rgba(0, 200, 255, 0.4);
  }

  .nav-number {
    font-size: 11px;
    font-weight: 600;
    color: rgba(0, 200, 255, 0.6);
    border: 1px solid rgba(0, 200, 255, 0.3);
    padding: 0 4px;
    border-radius: 3px;
  }
}

.header-right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.swipe-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-right: 20px;
}
.swipe-label {
  font-size: 14px;
  font-weight: 500;
  color: #00e5ff;
}

.time-display {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 6px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.7);
}

.user-avatar {
  cursor: pointer;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.2);

  &.active {
    background: #00ff88;
    box-shadow: 0 0 8px #00ff88;
    animation: pulse 2s infinite;
  }
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}
</style>
