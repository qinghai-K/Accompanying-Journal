'use client'

import { useParticleStore } from '@/stores/particleStore'

interface SliderProps {
  label: string
  storeKey: Parameters<ReturnType<typeof useParticleStore.getState>['setParam']>[0]
  min: number
  max: number
  step: number
}

function Slider({ label, storeKey, min, max, step }: SliderProps) {
  const value = useParticleStore((s) => s[storeKey] as number)
  const setParam = useParticleStore((s) => s.setParam)

  return (
    <div className="flex items-center gap-2">
      <span className="w-24 shrink-0 text-[11px] text-white/55">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => setParam(storeKey, parseFloat(e.target.value))}
        className="h-1 flex-1 accent-cyan-300"
      />
      <span className="w-9 text-right text-[11px] tabular-nums text-white/45">
        {value.toFixed(2)}
      </span>
    </div>
  )
}

export default function ControlPanel() {
  const particleData = useParticleStore((s) => s.particleData)
  const imageSize = useParticleStore((s) => s.imageSize)

  return (
    <div className="flex max-h-[76vh] w-72 flex-col gap-3 overflow-y-auto rounded-lg border border-white/10 bg-black/55 p-4 shadow-2xl backdrop-blur-md">
      <div className="space-y-0.5 font-mono text-[11px] text-white/35">
        <div>粒子数：{particleData?.count.toLocaleString() ?? '-'}</div>
        {imageSize && <div>图像：{imageSize.w} x {imageSize.h}</div>}
      </div>

      <div className="h-px w-full bg-white/10" />

      <div className="flex flex-col gap-2.5">
        <Slider label="主体范围" storeKey="maskRadius" min={0.24} max={0.62} step={0.01} />
        <Slider label="边缘柔化" storeKey="maskSoftness" min={0.04} max={0.32} step={0.01} />
        <Slider label="边缘散射" storeKey="gridScatter" min={0} max={1} step={0.01} />
        <Slider label="图像辉光" storeKey="imageGlow" min={0} max={2} step={0.05} />
        <Slider label="光晕强度" storeKey="bloomStrength" min={0} max={3} step={0.05} />
        <Slider label="光晕半径" storeKey="bloomRadius" min={0} max={1.5} step={0.05} />
        <Slider label="粒子大小" storeKey="particleSize" min={0.1} max={3} step={0.05} />
        <Slider label="粒子发光" storeKey="glowIntensity" min={0.5} max={4} step={0.1} />
        <Slider label="流动速度" storeKey="flowSpeed" min={0.01} max={0.5} step={0.01} />
        <Slider label="流动幅度" storeKey="flowAmplitude" min={0} max={0.5} step={0.01} />
        <Slider label="鼠标范围" storeKey="mouseRadius" min={0.05} max={2} step={0.05} />
        <Slider label="横向排斥" storeKey="forceX" min={0} max={1} step={0.01} />
        <Slider label="纵向排斥" storeKey="forceY" min={0} max={1} step={0.01} />
        <Slider label="深度排斥" storeKey="forceZ" min={0} max={1} step={0.01} />
        <Slider label="对比度" storeKey="contrast" min={0.5} max={2} step={0.05} />
        <Slider label="色彩漂移" storeKey="colorShiftSpeed" min={0} max={0.5} step={0.01} />
      </div>
    </div>
  )
}
