<template>
  <aside class="new-right-panel">
    <div class="panel-header">
      <div class="panel-tabs">
        <div 
          v-for="tab in tabs"
          :key="tab.id"
          class="panel-tab"
          :class="{ active: activeTab === tab.id }"
          @click="activeTab = tab.id"
        >
          <span class="tab-icon">{{ tab.icon }}</span>
          <span class="tab-text">{{ tab.text }}</span>
        </div>
      </div>
    </div>

    <div class="panel-content">
      <div v-show="activeTab === 'detection'" class="tab-content">
        <DetectionPanel />
      </div>

      <div v-show="activeTab === 'screening'" class="tab-content">
        <RiskScreeningPanel />
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import DetectionPanel from '../modules/DetectionPanel.vue';
import RiskScreeningPanel from '../modules/RiskScreeningPanel.vue';

const activeTab = ref('detection');

const tabs = [
  { id: 'detection', icon: '⚡', text: '林下房屋识别' },
  { id: 'screening', icon: '🏠', text: '房屋预测输出' }
];
</script>

<style lang="scss" scoped>
.new-right-panel {
  position: absolute;
  top: 80px;
  right: 16px;
  bottom: 24px;
  width: 360px;
  background: rgba(8, 20, 45, 0.95);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(0, 180, 255, 0.25);
  border-radius: 12px;
  z-index: 900;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.panel-header {
  padding: 10px 12px;
  border-bottom: 1px solid rgba(0, 180, 255, 0.15);
}

.panel-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.panel-tab {
  flex: 1 1 100px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 12px 6px;
  border-radius: 8px;
  cursor: pointer;
  color: rgba(255, 255, 255, 0.6);
  font-size: 14px;
  transition: all 0.3s;
  text-align: center;

  &:hover {
    background: rgba(0, 150, 255, 0.1);
    color: #00e5ff;
  }

  &.active {
    background: linear-gradient(135deg, rgba(0, 198, 255, 0.2), rgba(0, 114, 255, 0.1));
    color: #00e5ff;
    border: 1px solid rgba(0, 180, 255, 0.3);
  }

  .tab-icon {
    font-size: 18px;
  }
}

.panel-content {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
}

.tab-content {
  height: 100%;
}
</style>
