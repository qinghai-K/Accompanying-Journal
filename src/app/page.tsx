import Link from 'next/link'
import GLSLHills from '@/components/home/GLSLHills'

const entries = [
  {
    href: '/studio',
    eyebrow: '创作',
    title: '情感主页面',
    description: '上传照片、语音对话，并保存当下的情绪记忆。',
  },
  {
    href: '/gallery',
    eyebrow: '回廊',
    title: '记忆回廊',
    description: '让照片在星云中漂浮，重新遇见那些重要瞬间。',
  },
  {
    href: '/demo',
    eyebrow: '数字人',
    title: '情感数字人',
    description: '用语音和表情回应，让陪伴更自然。',
  },
  {
    href: '/garden',
    eyebrow: '花园',
    title: '记忆花园',
    description: '在温暖的 3D 场景里定制专属陪伴角色。',
  },
  {
    href: '/mood',
    eyebrow: '情绪',
    title: '情绪追踪',
    description: '记录情绪变化，并生成温和的陪伴建议。',
  },
  {
    href: '/capsule',
    eyebrow: '胶囊',
    title: '时间胶囊',
    description: '把照片、声音和文字封存到未来某一天。',
  },
]

export default function PortalPage() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-black text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_18%,rgba(193,163,98,0.20),transparent_30%),radial-gradient(circle_at_50%_72%,rgba(255,255,255,0.08),transparent_38%),linear-gradient(to_bottom,#050505_0%,#000_60%,#050403_100%)]" />
      <GLSLHills />
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(0,0,0,0.28),rgba(0,0,0,0.04)_42%,rgba(0,0,0,0.70)_100%)]" />

      <header className="absolute left-6 right-6 top-6 z-10 flex items-center justify-between text-[11px] tracking-[0.24em] text-white/45">
        <span>情感记忆</span>
        <span className="hidden sm:inline">记忆 / 语音 / 音乐 / 数字人</span>
      </header>

      <section className="relative z-10 flex min-h-screen flex-col items-center justify-start px-5 pb-8 pt-28 text-center sm:justify-center sm:pb-48 sm:pt-24">
        <p className="mb-5 text-xs tracking-[0.42em] text-[rgb(193,163,98)]/80">星尘记忆系统</p>
        <h1 className="w-full max-w-[min(1160px,calc(100vw-2rem))] text-[clamp(2.55rem,11vw,4.9rem)] font-semibold leading-[1.02] tracking-[0.025em] text-white sm:whitespace-nowrap sm:text-[clamp(3.5rem,7vw,6.6rem)] sm:leading-[0.98] sm:tracking-[0.045em]">
          让记忆回应你
        </h1>
        <p className="mt-7 max-w-2xl text-sm leading-7 tracking-[0.16em] text-white/54 sm:text-base">
          上传一张照片，留下一段声音，让重要的人、音乐和情绪在星尘中继续回应你。
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
          <Link href="/studio" className="button">
            进入主页面
          </Link>
          <Link href="/gallery" className="button">
            打开记忆回廊
          </Link>
        </div>
      </section>

      <nav className="relative z-20 -mt-2 grid w-full grid-cols-1 gap-3 px-4 pb-7 sm:absolute sm:bottom-7 sm:left-1/2 sm:mt-0 sm:w-[min(1180px,calc(100vw-32px))] sm:-translate-x-1/2 sm:grid-cols-2 sm:px-0 sm:pb-0 lg:grid-cols-6">
        {entries.map((entry) => (
          <Link
            key={entry.href}
            href={entry.href}
            className="group min-h-28 border border-white/10 bg-black/22 px-5 py-4 text-left backdrop-blur-md transition duration-300 hover:-translate-y-1 hover:border-[rgb(193,163,98)]/70 hover:bg-[rgb(193,163,98)]/10 sm:min-h-32"
          >
            <p className="text-[10px] tracking-[0.28em] text-[rgb(193,163,98)]/65">{entry.eyebrow}</p>
            <h2 className="mt-4 text-xl font-medium tracking-[0.08em] text-white">{entry.title}</h2>
            <p className="mt-3 text-xs leading-5 tracking-[0.08em] text-white/42 transition group-hover:text-white/65">
              {entry.description}
            </p>
          </Link>
        ))}
      </nav>
    </main>
  )
}
