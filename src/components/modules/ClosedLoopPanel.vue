<template>
  <div class="closed-loop-panel">
    <div class="problem-banner">
      <div class="banner-icon">✅</div>
      <div class="banner-content">
        <div class="banner-title">闭环核查入库</div>
        <div class="banner-desc">发现即入库，入库即责任，告别盲目摸排</div>
      </div>
    </div>

    <div class="workflow-steps">
      <div class="step-card active">
        <div class="step-header">
          <div class="step-num">1</div>
          <span>发现：筛出隐形居民</span>
        </div>
        <div class="step-content">
          <div class="stat-row">
            <span>新增隐患台账:</span>
            <span class="highlight">143 处</span>
          </div>
          <div class="stat-row">
            <span>自动生成坐标:</span>
            <span class="highlight">完成</span>
          </div>
        </div>
      </div>

      <div class="step-arrow">
        <el-icon><Bottom /></el-icon>
      </div>

      <div class="step-card">
        <div class="step-header">
          <div class="step-num">2</div>
          <span>核查：直达网格应急</span>
        </div>
        <div class="step-content">
          <div class="action-row">
            <el-button size="small" type="primary" plain>派发核查清单</el-button>
            <span class="status">待执行 (143)</span>
          </div>
          <div class="desc-text">自适应权重调度算法生成任务</div>
        </div>
      </div>

      <div class="step-arrow">
        <el-icon><Bottom /></el-icon>
      </div>

      <div class="step-card">
        <div class="step-header">
          <div class="step-num">3</div>
          <span>入库：人口责任建档</span>
        </div>
        <div class="step-content">
          <div class="bind-tags">
            <el-tag size="small" effect="dark">房屋坐标</el-tag>
            <el-icon><Link /></el-icon>
            <el-tag size="small" effect="dark" type="success">居住人口</el-tag>
            <el-icon><Link /></el-icon>
            <el-tag size="small" effect="dark" type="warning">责任网格员</el-tag>
          </div>
          <div class="desc-text">建立多维绑定与灾前预警联动</div>
        </div>
      </div>
    </div>

    <el-button type="success" class="action-btn">
      <el-icon><Check /></el-icon>
      完成本区域台账闭环更新
    </el-button>
  </div>
</template>

<script setup lang="ts">
import { Bottom, Link, Check } from '@element-plus/icons-vue';
</script>

<style lang="scss" scoped>
.closed-loop-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;

  .problem-banner {
    display: flex;
    gap: 12px;
    padding: 14px;
    background: linear-gradient(135deg, rgba(0, 255, 136, 0.1), rgba(0, 150, 255, 0.1));
    border: 1px solid rgba(0, 255, 136, 0.3);
    border-radius: 10px;

    .banner-icon {
      font-size: 28px;
    }

    .banner-content {
      .banner-title {
        font-size: 14px;
        font-weight: 600;
        color: #00ff88;
        margin-bottom: 4px;
      }

      .banner-desc {
        font-size: 12px;
        color: rgba(255, 255, 255, 0.7);
      }
    }
  }

  .workflow-steps {
    display: flex;
    flex-direction: column;
    gap: 8px;

    .step-arrow {
      text-align: center;
      color: rgba(0, 200, 255, 0.5);
      font-size: 20px;
      line-height: 1;
    }

    .step-card {
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 8px;
      padding: 12px;
      transition: all 0.3s;

      &.active {
        background: rgba(0, 150, 255, 0.08);
        border-color: rgba(0, 150, 255, 0.3);
      }

      .step-header {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 12px;
        font-size: 13px;
        font-weight: 600;
        color: #fff;

        .step-num {
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: linear-gradient(135deg, #00c6ff, #0072ff);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 12px;
        }
      }

      .step-content {
        padding-left: 28px;

        .stat-row {
          display: flex;
          justify-content: space-between;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.7);
          margin-bottom: 4px;

          .highlight {
            color: #00e5ff;
            font-weight: 600;
          }
        }

        .action-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 8px;

          .status {
            font-size: 11px;
            color: #ffaa44;
          }
        }

        .desc-text {
          font-size: 10px;
          color: rgba(255, 255, 255, 0.5);
        }

        .bind-tags {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-bottom: 8px;
          
          .el-icon {
            color: rgba(255, 255, 255, 0.3);
          }
        }
      }
    }
  }

  .action-btn {
    width: 100%;
    margin-top: auto;
    background: linear-gradient(135deg, #00ff88, #00a0ff);
    border: none;
    height: 40px;
    font-weight: 600;
    color: #000;
    
    &:hover {
      box-shadow: 0 0 15px rgba(0, 255, 136, 0.4);
    }
  }
}
</style>
